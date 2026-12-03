import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { KotakError, Spinner } from '../../components/Umum';
import { PRICING, type PengaturanHarga } from '../../config/pricing';
import { bulatkanKeAtas, formatRupiah, hitungDiskonReferal, hitungHarga } from '../../lib/harga';
import { pesanError, supabase } from '../../lib/supabase';
import type { KodeReferal } from '../../lib/types';

/**
 * RINCIAN HARGA — membuka "dapur" perhitungan supaya pemilik bisa memeriksa angka.
 * Semua angka di halaman ini memakai pengaturan dari DATABASE (yang benar-benar dipakai saat checkout).
 * Jika berbeda dengan src/config/pricing.ts (yang dipakai katalog untuk tampilan), muncul peringatan.
 */

interface ProdukHarga {
  id: number;
  nama: string;
  kategori: string;
  harga_aed: number;
  aktif: boolean;
}

const KUNCI: { kunci: string; label: string; ambil: (p: PengaturanHarga) => number; format: (n: number) => string }[] = [
  { kunci: 'kurs_aed_idr', label: 'Kurs 1 AED', ambil: (p) => p.KURS_AED_KE_IDR, format: (n) => formatRupiah2(n) },
  { kunci: 'fee_persen', label: 'Biaya jastip (%)', ambil: (p) => p.FEE_JASTIP_PERSEN, format: (n) => `${n}%` },
  { kunci: 'fee_minimum', label: 'Biaya jastip minimum / item', ambil: (p) => p.FEE_JASTIP_MINIMUM, format: (n) => formatRupiah(n) },
  { kunci: 'pembulatan', label: 'Pembulatan ke atas', ambil: (p) => p.PEMBULATAN, format: (n) => formatRupiah(n) },
  { kunci: 'biaya_admin', label: 'Biaya admin / pesanan', ambil: (p) => p.BIAYA_ADMIN_PESANAN, format: (n) => formatRupiah(n) },
];

function formatRupiah2(n: number) {
  return `Rp${n.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Rincian lengkap satu item, langkah demi langkah. */
function rinci(aed: number, p: PengaturanHarga) {
  const modal = Math.round(aed * p.KURS_AED_KE_IDR * 100) / 100;
  const feePersen = (modal * p.FEE_JASTIP_PERSEN) / 100;
  const pakaiMinimum = feePersen < p.FEE_JASTIP_MINIMUM;
  const fee = pakaiMinimum ? p.FEE_JASTIP_MINIMUM : feePersen;
  const sebelumBulat = modal + fee;
  const jual = bulatkanKeAtas(sebelumBulat, p.PEMBULATAN);
  return { modal, feePersen, pakaiMinimum, fee, sebelumBulat, tambahanBulat: jual - sebelumBulat, jual, untung: jual - modal };
}

export default function RincianHarga() {
  const [db, setDb] = useState<Record<string, number> | null>(null);
  const [produk, setProduk] = useState<ProdukHarga[]>([]);
  const [kodeList, setKodeList] = useState<KodeReferal[]>([]);
  const [memuat, setMemuat] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cari, setCari] = useState('');
  const [hanyaAktif, setHanyaAktif] = useState(true);
  // Kalkulator
  const [aedUji, setAedUji] = useState('18.5');
  const [qtyUji, setQtyUji] = useState('2');
  const [kodeUji, setKodeUji] = useState('');

  useEffect(() => {
    Promise.all([
      supabase.from('pengaturan').select('kunci, nilai'),
      supabase.from('produk').select('id, nama, kategori, harga_aed, aktif').order('kategori').order('nama'),
      supabase.from('kode_referal').select('*').order('kode'),
    ]).then(([a, b, c]) => {
      const err = a.error ?? b.error;
      if (err) setError(pesanError(err));
      else {
        setDb(Object.fromEntries((a.data ?? []).map((r) => [r.kunci as string, Number(r.nilai)])));
        setProduk((b.data ?? []).map((r) => ({ ...(r as ProdukHarga), harga_aed: Number(r.harga_aed) })));
        setKodeList((c.data as KodeReferal[] | null) ?? []);
      }
      setMemuat(false);
    });
  }, []);

  // Pengaturan yang dipakai CHECKOUT (database). Jika ada yang kosong, pakai nilai website.
  const pDb: PengaturanHarga = useMemo(
    () => ({
      KURS_AED_KE_IDR: db?.kurs_aed_idr ?? PRICING.KURS_AED_KE_IDR,
      FEE_JASTIP_PERSEN: db?.fee_persen ?? PRICING.FEE_JASTIP_PERSEN,
      FEE_JASTIP_MINIMUM: db?.fee_minimum ?? PRICING.FEE_JASTIP_MINIMUM,
      PEMBULATAN: db?.pembulatan ?? PRICING.PEMBULATAN,
      BIAYA_ADMIN_PESANAN: db?.biaya_admin ?? PRICING.BIAYA_ADMIN_PESANAN,
    }),
    [db],
  );
  const beda = KUNCI.filter((k) => db && db[k.kunci] !== k.ambil(PRICING));
  // Batas AED di mana biaya % mulai lebih besar dari biaya minimum
  const ambangAed = pDb.FEE_JASTIP_MINIMUM / ((pDb.FEE_JASTIP_PERSEN / 100) * pDb.KURS_AED_KE_IDR);

  // Kode referal paling "mahal" bagi toko (diskon + komisi terbesar) → untuk cek terburuk.
  const kodeTerberat = kodeList
    .filter((k) => k.aktif)
    .sort((a, b) => Number(b.diskon_persen) + Number(b.komisi_persen) - (Number(a.diskon_persen) + Number(a.komisi_persen)))[0];
  const untungDenganKode = (jual: number, modal: number) => {
    if (!kodeTerberat) return null;
    const dsk = hitungDiskonReferal(jual, Number(kodeTerberat.diskon_persen), pDb);
    const kms = Math.round(((jual - dsk) * Number(kodeTerberat.komisi_persen)) / 100);
    return jual - modal - dsk - kms;
  };
  const tampil = produk.filter((p) => (!hanyaAktif || p.aktif) && p.nama.toLowerCase().includes(cari.toLowerCase()));

  if (memuat) return <Spinner />;
  if (error) return <KotakError pesan={error} />;

  // ---- Kalkulator ----
  const aed = Number(aedUji.replace(',', '.'));
  const qty = Math.max(1, Math.floor(Number(qtyUji) || 1));
  const r = aed > 0 ? rinci(aed, pDb) : null;
  const ref = kodeList.find((k) => k.kode === kodeUji) ?? null;
  const subtotal = r ? r.jual * qty : 0;
  const biayaAdmin = r ? pDb.BIAYA_ADMIN_PESANAN : 0;
  const diskon = r && ref ? hitungDiskonReferal(subtotal, Number(ref.diskon_persen), pDb) : 0;
  const komisi = r && ref ? Math.round(((subtotal - diskon) * Number(ref.komisi_persen)) / 100) : 0;
  const total = subtotal + biayaAdmin - diskon;
  const laba = r ? r.untung * qty + biayaAdmin - diskon - komisi : 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">🧮 Rincian Harga</h1>
        <p className="mt-1 text-sm text-gray-600">
          Cara harga jual dihitung, langkah demi langkah. Angka di halaman ini memakai pengaturan <b>database</b> — sama persis
          dengan yang dipakai saat pembeli checkout.
        </p>
      </div>

      {/* 1. Pengaturan */}
      <section className="kartu p-5">
        <h2 className="text-lg font-bold">1. Pengaturan harga</h2>
        {beda.length > 0 ? (
          <div className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">
            ⚠️ <b>Ada yang tidak sama!</b> Katalog menampilkan harga dengan nilai &quot;Website&quot;, tetapi pembeli DIBAYAR dengan
            nilai &quot;Database&quot;. Samakan dulu (ubah tabel <code>pengaturan</code> di Supabase atau <code>src/config/pricing.ts</code>)
            sebelum menerima pesanan.
          </div>
        ) : (
          <p className="mt-3 rounded-lg bg-green-50 p-3 text-sm text-green-800">
            ✅ Pengaturan database dan website sama — harga di katalog = harga yang dibayar pembeli.
          </p>
        )}
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[480px] text-sm">
            <thead className="text-left text-xs uppercase text-gray-500">
              <tr>
                <th className="py-2">Pengaturan</th>
                <th className="py-2 text-right">Database (dipakai checkout)</th>
                <th className="py-2 text-right">Website (tampilan katalog)</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {KUNCI.map((k) => {
                const nDb = db?.[k.kunci];
                const nWeb = k.ambil(PRICING);
                const salah = nDb !== nWeb;
                return (
                  <tr key={k.kunci} className={salah ? 'bg-red-50' : ''}>
                    <td className="py-2">{k.label}</td>
                    <td className="py-2 text-right font-semibold">{nDb === undefined ? '— (belum ada)' : k.format(nDb)}</td>
                    <td className="py-2 text-right">
                      {k.format(nWeb)} {salah && '⚠️'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. Rumus */}
      <section className="kartu p-5">
        <h2 className="text-lg font-bold">2. Rumusnya</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-gray-700">
          <li>
            <b>Modal</b> = harga AED × kurs {formatRupiah2(pDb.KURS_AED_KE_IDR)}
          </li>
          <li>
            <b>Biaya jastip</b> = {pDb.FEE_JASTIP_PERSEN}% × modal, <b>tetapi minimal {formatRupiah(pDb.FEE_JASTIP_MINIMUM)}</b> per
            item. Artinya barang di bawah ±AED {ambangAed.toLocaleString('id-ID', { maximumFractionDigits: 2 })} selalu kena biaya
            minimum {formatRupiah(pDb.FEE_JASTIP_MINIMUM)}.
          </li>
          <li>
            <b>Harga jual</b> = modal + biaya jastip, lalu <b>dibulatkan ke atas</b> ke kelipatan {formatRupiah(pDb.PEMBULATAN)}.
          </li>
          <li>
            <b>Total pesanan</b> = Σ (harga jual × jumlah) + biaya admin {formatRupiah(pDb.BIAYA_ADMIN_PESANAN)} − diskon referal.
            Tidak ada ongkir.
          </li>
          <li>
            <b>Kode referal</b>: diskon = diskon% × subtotal (dibulatkan ke BAWAH ke {formatRupiah(pDb.PEMBULATAN)}); komisi untuk
            pemilik kode = komisi% × (subtotal − diskon).
          </li>
          <li>
            <b>Untung toko</b> = (harga jual − modal) × jumlah + biaya admin − diskon − komisi. Belum dikurangi tiket, bagasi, dll.
          </li>
        </ol>
      </section>

      {/* 3. Kalkulator */}
      <section className="kartu p-5">
        <h2 className="text-lg font-bold">3. Coba hitung</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <div>
            <label className="label">Harga di toko UAE (AED)</label>
            <input className="input" inputMode="decimal" value={aedUji} onChange={(e) => setAedUji(e.target.value)} />
          </div>
          <div>
            <label className="label">Jumlah</label>
            <input className="input" type="number" min="1" value={qtyUji} onChange={(e) => setQtyUji(e.target.value)} />
          </div>
          <div>
            <label className="label">Kode referal (opsional)</label>
            <select className="input" value={kodeUji} onChange={(e) => setKodeUji(e.target.value)}>
              <option value="">— tanpa kode —</option>
              {kodeList.map((k) => (
                <option key={k.kode} value={k.kode}>
                  {k.kode} (diskon {Number(k.diskon_persen)}%, komisi {Number(k.komisi_persen)}%)
                </option>
              ))}
            </select>
          </div>
        </div>

        {r ? (
          <table className="mt-4 w-full text-sm">
            <tbody className="divide-y">
              <Baris label={`Modal: AED ${aed} × ${formatRupiah2(pDb.KURS_AED_KE_IDR)}`} nilai={formatRupiah2(r.modal)} />
              <Baris
                label={
                  r.pakaiMinimum
                    ? `Biaya jastip: ${pDb.FEE_JASTIP_PERSEN}% = ${formatRupiah2(r.feePersen)} → di bawah minimum, dipakai minimum`
                    : `Biaya jastip: ${pDb.FEE_JASTIP_PERSEN}% × modal (di atas minimum ${formatRupiah(pDb.FEE_JASTIP_MINIMUM)})`
                }
                nilai={formatRupiah2(r.fee)}
              />
              <Baris label="Modal + biaya jastip" nilai={formatRupiah2(r.sebelumBulat)} />
              <Baris
                label={`Dibulatkan ke atas ke kelipatan ${formatRupiah(pDb.PEMBULATAN)} (+${formatRupiah2(r.tambahanBulat)})`}
                nilai={formatRupiah(r.jual)}
                tebal
              />
              <Baris label={`Subtotal: ${formatRupiah(r.jual)} × ${qty}`} nilai={formatRupiah(subtotal)} />
              {biayaAdmin > 0 && <Baris label="Biaya admin pesanan" nilai={formatRupiah(biayaAdmin)} />}
              {ref && (
                <Baris
                  label={`Diskon referal ${Number(ref.diskon_persen)}% (dibulatkan ke bawah)`}
                  nilai={`− ${formatRupiah(diskon)}`}
                />
              )}
              <Baris label="Total dibayar pembeli" nilai={formatRupiah(total)} tebal />
              {ref && (
                <Baris
                  label={`Komisi ${ref.nama_pemilik}: ${Number(ref.komisi_persen)}% × (subtotal − diskon)`}
                  nilai={formatRupiah(komisi)}
                />
              )}
              <Baris label="Perkiraan untung toko (sebelum tiket/bagasi)" nilai={formatRupiah(laba)} tebal warna="text-green-700" />
            </tbody>
          </table>
        ) : (
          <p className="mt-3 text-sm text-gray-500">Isi harga AED untuk melihat rinciannya.</p>
        )}
      </section>

      {/* 4. Semua produk */}
      <section className="kartu p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold">4. Rincian semua produk (per 1 item)</h2>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <input className="input w-56" placeholder="Cari produk" value={cari} onChange={(e) => setCari(e.target.value)} />
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={hanyaAktif} onChange={(e) => setHanyaAktif(e.target.checked)} /> Hanya yang aktif
            </label>
          </div>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="text-left text-xs uppercase text-gray-500">
              <tr>
                <th className="py-2">Produk</th>
                <th className="py-2 text-right">AED</th>
                <th className="py-2 text-right">Modal</th>
                <th className="py-2 text-right">Biaya jastip</th>
                <th className="py-2 text-right">Pembulatan</th>
                <th className="py-2 text-right">Harga jual</th>
                <th className="py-2 text-right">Untung / item</th>
                {kodeTerberat && <th className="py-2 text-right">Untung jika pakai kode {kodeTerberat.kode}</th>}
              </tr>
            </thead>
            <tbody className="divide-y">
              {tampil.map((p) => {
                const x = rinci(p.harga_aed, pDb);
                const katalog = hitungHarga(p.harga_aed).hargaJual;
                return (
                  <tr key={p.id} className={p.aktif ? '' : 'text-gray-400'}>
                    <td className="py-2">
                      <Link to={`/admin/produk/${p.id}`} className="hover:underline">
                        {p.nama}
                      </Link>
                      {!p.aktif && <span className="ml-1 text-xs">(nonaktif)</span>}
                    </td>
                    <td className="py-2 text-right">{p.harga_aed.toLocaleString('id-ID')}</td>
                    <td className="py-2 text-right">{formatRupiah(Math.round(x.modal))}</td>
                    <td className="py-2 text-right">
                      {formatRupiah(Math.round(x.fee))}
                      {x.pakaiMinimum && (
                        <span className="ml-1 rounded bg-amber-100 px-1 text-xs text-amber-800" title="Kena biaya minimum">
                          min
                        </span>
                      )}
                    </td>
                    <td className="py-2 text-right text-gray-500">+{formatRupiah(Math.round(x.tambahanBulat))}</td>
                    <td className="py-2 text-right font-bold">
                      {formatRupiah(x.jual)}
                      {katalog !== x.jual && (
                        <span className="block text-xs font-normal text-red-600">katalog: {formatRupiah(katalog)} ⚠️</span>
                      )}
                    </td>
                    <td className="py-2 text-right text-green-700">
                      {formatRupiah(Math.round(x.untung))}{' '}
                      <span className="text-xs text-gray-500">({Math.round((x.untung / x.modal) * 100)}%)</span>
                    </td>
                    {kodeTerberat && (() => {
                      const u = untungDenganKode(x.jual, x.modal) ?? 0;
                      return (
                        <td className={`py-2 text-right ${u > 0 ? 'text-green-700' : 'font-bold text-red-600'}`}>
                          {formatRupiah(Math.round(u))} {u <= 0 && '⚠️ RUGI'}
                        </td>
                      );
                    })()}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-gray-500">
          &quot;min&quot; = barang murah yang kena biaya jastip minimum, jadi persentase untungnya lebih besar. Kolom terakhir = untung per item jika pembeli memakai kode referal dengan diskon + komisi terbesar (kasus terburuk). Untung belum dikurangi
          diskon & komisi referal (lihat kalkulator di atas).
        </p>
      </section>
    </div>
  );
}

function Baris({ label, nilai, tebal, warna }: { label: string; nilai: string; tebal?: boolean; warna?: string }) {
  return (
    <tr className={tebal ? 'font-bold' : ''}>
      <td className="py-2 pr-3 text-gray-700">{label}</td>
      <td className={`py-2 text-right ${warna ?? ''}`}>{nilai}</td>
    </tr>
  );
}
