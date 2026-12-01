import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import StatusBadge from '../../components/StatusBadge';
import { KotakError, Spinner } from '../../components/Umum';
import { PRICING } from '../../config/pricing';
import { useAuth } from '../../context/AuthContext';
import { unduhCsv } from '../../lib/csv';
import { formatRupiah } from '../../lib/harga';
import { pesanError, supabase } from '../../lib/supabase';
import { DAFTAR_STATUS, LABEL_STATUS, type Pesanan, type StatusPesanan } from '../../lib/types';
import { formatTanggal } from '../../lib/util';

/** Status yang barangnya masih harus dibawa (untuk hitung kapasitas bagasi). */
const STATUS_AKTIF: StatusPesanan[] = ['menunggu_pembayaran', 'dibayar', 'dibelikan'];

/** Bandingkan pengaturan harga di DB dengan src/config/pricing.ts. */
function usePeringatanHarga() {
  const [beda, setBeda] = useState<string[]>([]);
  useEffect(() => {
    supabase
      .from('pengaturan')
      .select('kunci, nilai')
      .then(({ data }) => {
        if (!data) return;
        const db = Object.fromEntries(data.map((r) => [r.kunci, Number(r.nilai)]));
        const cek: [string, number][] = [
          ['kurs_aed_idr', PRICING.KURS_AED_KE_IDR],
          ['fee_persen', PRICING.FEE_JASTIP_PERSEN],
          ['fee_minimum', PRICING.FEE_JASTIP_MINIMUM],
          ['pembulatan', PRICING.PEMBULATAN],
          ['biaya_admin', PRICING.BIAYA_ADMIN_PESANAN],
        ];
        setBeda(cek.filter(([k, v]) => db[k] !== v).map(([k, v]) => `${k}: database=${db[k] ?? '—'}, pricing.ts=${v}`));
      });
  }, []);
  return beda;
}

export default function DaftarPesanan() {
  const { peran } = useAuth();
  const [pesanan, setPesanan] = useState<Pesanan[]>([]);
  const [memuat, setMemuat] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cari, setCari] = useState('');
  const [filter, setFilter] = useState<StatusPesanan | 'semua'>('semua');
  const [kunci, setKunci] = useState(0);
  const bedaHarga = usePeringatanHarga();

  useEffect(() => {
    setMemuat(true);
    supabase
      .from('pesanan')
      .select('*, pemesan(*), item_pesanan(nama_produk, qty)')
      .order('dibuat_pada', { ascending: false })
      .limit(2000)
      .then(({ data, error }) => {
        if (error) setError(pesanError(error));
        else {
          setError(null);
          setPesanan(
            (data as Pesanan[]).map((p) => ({
              ...p,
              total: Number(p.total),
              subtotal: Number(p.subtotal),
              biaya_admin: Number(p.biaya_admin),
              total_berat_kg: Number(p.total_berat_kg),
            })),
          );
        }
        setMemuat(false);
      });
  }, [kunci]);

  const ringkasan = useMemo(() => {
    const per = Object.fromEntries(DAFTAR_STATUS.map((s) => [s, { jumlah: 0, omzet: 0 }])) as Record<
      StatusPesanan,
      { jumlah: number; omzet: number }
    >;
    let berat = 0;
    for (const p of pesanan) {
      per[p.status].jumlah++;
      per[p.status].omzet += p.total;
      if (STATUS_AKTIF.includes(p.status)) berat += p.total_berat_kg;
    }
    return { per, berat: Math.round(berat * 100) / 100 };
  }, [pesanan]);

  const hasil = useMemo(() => {
    const q = cari.trim().toLowerCase();
    return pesanan.filter(
      (p) =>
        (filter === 'semua' || p.status === filter) &&
        (!q ||
          p.kode.toLowerCase().includes(q) ||
          p.pemesan.nama.toLowerCase().includes(q) ||
          p.pemesan.no_wa.includes(q.replace(/\s/g, ''))),
    );
  }, [pesanan, cari, filter]);

  function exportCsv() {
    unduhCsv(
      `pesanan-starjastip-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Kode', 'Tanggal', 'Status', 'Nama', 'No WA', 'Email', 'Alamat', 'Kota', 'Provinsi', 'Kode Pos',
        'Metode Bayar', 'Item', 'Subtotal', 'Biaya Admin', 'Total', 'Berat (kg)', 'Catatan', 'Catatan Admin'],
      hasil.map((p) => [
        p.kode,
        formatTanggal(p.dibuat_pada),
        LABEL_STATUS[p.status],
        p.pemesan.nama,
        p.pemesan.no_wa,
        p.pemesan.email,
        p.pemesan.alamat,
        p.pemesan.kota,
        p.pemesan.provinsi,
        p.pemesan.kode_pos,
        p.metode_bayar,
        (p.item_pesanan ?? []).map((i) => `${i.nama_produk} x${i.qty}`).join('; '),
        p.subtotal,
        p.biaya_admin,
        p.total,
        p.total_berat_kg,
        p.catatan,
        p.catatan_admin,
      ]),
    );
  }

  return (
    <div>
      {bedaHarga.length > 0 && (
        <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">⚠️ Pengaturan harga di database berbeda dengan src/config/pricing.ts</p>
          <p className="mt-1">Harga yang tampil ke pembeli bisa berbeda dengan harga yang tersimpan. Samakan nilainya:</p>
          <ul className="mt-1 list-disc pl-5 font-mono text-xs">
            {bedaHarga.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Pesanan</h1>
        <div className="flex gap-2">
          <button className="btn-halus" onClick={() => setKunci((k) => k + 1)}>
            ↻ Muat ulang
          </button>
          {peran === 'admin' && (
            <button className="btn-garis" onClick={exportCsv} disabled={hasil.length === 0}>
              ⬇ Export CSV
            </button>
          )}
        </div>
      </div>

      {/* Ringkasan per status */}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {DAFTAR_STATUS.map((s) => (
          <button
            key={s}
            onClick={() => setFilter(filter === s ? 'semua' : s)}
            className={`kartu p-3 text-left transition ${filter === s ? 'ring-2 ring-navy' : ''}`}
          >
            <p className="text-xs text-gray-500">{LABEL_STATUS[s]}</p>
            <p className="text-2xl font-bold">{ringkasan.per[s].jumlah}</p>
            <p className="truncate text-xs text-gray-600">{formatRupiah(ringkasan.per[s].omzet)}</p>
          </button>
        ))}
        <div className="kartu bg-emas-light p-3">
          <p className="text-xs text-gray-600">Berat aktif (bagasi)</p>
          <p className="text-2xl font-bold">{ringkasan.berat} kg</p>
          <p className="text-xs text-gray-600">belum bayar + dibayar + dibelikan</p>
        </div>
      </div>

      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <input
          className="input sm:max-w-sm"
          type="search"
          placeholder="Cari nama, kode, atau no WA..."
          value={cari}
          onChange={(e) => setCari(e.target.value)}
        />
        <select className="input sm:max-w-xs" value={filter} onChange={(e) => setFilter(e.target.value as StatusPesanan | 'semua')}>
          <option value="semua">Semua status</option>
          {DAFTAR_STATUS.map((s) => (
            <option key={s} value={s}>
              {LABEL_STATUS[s]}
            </option>
          ))}
        </select>
      </div>

      {memuat ? (
        <Spinner />
      ) : error ? (
        <KotakError pesan={error} onUlang={() => setKunci((k) => k + 1)} />
      ) : hasil.length === 0 ? (
        <p className="py-12 text-center text-gray-500">Belum ada pesanan.</p>
      ) : (
        <div className="kartu overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
              <tr>
                <th className="px-3 py-2">Kode</th>
                <th className="px-3 py-2">Tanggal</th>
                <th className="px-3 py-2">Nama</th>
                <th className="px-3 py-2">WA</th>
                <th className="px-3 py-2">Kota</th>
                <th className="px-3 py-2 text-right">Total</th>
                <th className="px-3 py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {hasil.map((p) => (
                <tr key={p.id} className="hover:bg-navy-light/40">
                  <td className="px-3 py-2">
                    <Link to={`/admin/pesanan/${p.id}`} className="font-mono font-semibold text-navy hover:underline">
                      {p.kode}
                    </Link>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-gray-600">{formatTanggal(p.dibuat_pada)}</td>
                  <td className="px-3 py-2">{p.pemesan.nama}</td>
                  <td className="px-3 py-2 font-mono text-xs">{p.pemesan.no_wa}</td>
                  <td className="px-3 py-2">{p.pemesan.kota}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right font-semibold">{formatRupiah(p.total)}</td>
                  <td className="px-3 py-2">
                    <StatusBadge status={p.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="border-t px-3 py-2 text-xs text-gray-500">{hasil.length} pesanan ditampilkan</p>
        </div>
      )}
    </div>
  );
}
