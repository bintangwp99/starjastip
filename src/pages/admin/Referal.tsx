import { SITUS } from '../../config/toko';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Modal from '../../components/Modal';
import { KotakError, Spinner } from '../../components/Umum';
import { MAKS_DISKON_PLUS_KOMISI } from '../../config/pricing';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { formatRupiah } from '../../lib/harga';
import { pesanError, supabase } from '../../lib/supabase';
import type { KodeReferal, RekapReferal, Staf } from '../../lib/types';

type Periode = 'semua' | 'bulan_ini' | 'bulan_lalu';

/** Rentang tanggal [dari, sampai) untuk filter rekap. */
function rentang(p: Periode): { p_dari: string | null; p_sampai: string | null } {
  if (p === 'semua') return { p_dari: null, p_sampai: null };
  const now = new Date();
  const awalIni = new Date(now.getFullYear(), now.getMonth(), 1);
  if (p === 'bulan_ini') return { p_dari: awalIni.toISOString(), p_sampai: null };
  const awalLalu = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return { p_dari: awalLalu.toISOString(), p_sampai: awalIni.toISOString() };
}

const linkReferal = (kode: string) => `${SITUS}/?ref=${kode}`;

const FORM_AWAL = { kode: '', nama_pemilik: '', staf_id: '', diskon_persen: '5', komisi_persen: '7', aktif: true };
type FormKode = typeof FORM_AWAL;

function Kartu({ label, nilai, warna = 'text-navy' }: { label: string; nilai: string; warna?: string }) {
  return (
    <div className="kartu p-4">
      <p className="text-xs text-gray-500">{label}</p>
      <p className={`mt-1 text-xl font-bold ${warna}`}>{nilai}</p>
    </div>
  );
}

export default function Referal() {
  const { peran } = useAuth();
  const adalahAdmin = peran === 'admin';
  const toast = useToast();
  const [periode, setPeriode] = useState<Periode>('bulan_ini');
  const [rekap, setRekap] = useState<RekapReferal[]>([]);
  const [kodeList, setKodeList] = useState<KodeReferal[]>([]);
  const [stafList, setStafList] = useState<Staf[]>([]);
  const [memuat, setMemuat] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // null = modal tertutup; mode 'baru' atau kode yang sedang diubah
  const [edit, setEdit] = useState<{ mode: 'baru' | string; form: FormKode } | null>(null);
  const [menyimpan, setMenyimpan] = useState(false);
  const [errorForm, setErrorForm] = useState<string | null>(null);

  const muat = useCallback(async () => {
    setMemuat(true);
    setError(null);
    const [r, k, s] = await Promise.all([
      supabase.rpc('rekap_referal', rentang(periode)),
      supabase.from('kode_referal').select('*').order('kode'),
      adalahAdmin ? supabase.from('staf').select('*').order('nama') : Promise.resolve({ data: [], error: null }),
    ]);
    const err = r.error ?? k.error ?? s.error;
    if (err) setError(pesanError(err));
    else {
      setRekap((r.data as RekapReferal[]).map((x) => ({ ...x, laba_toko: x.laba_toko === null ? null : Number(x.laba_toko) })));
      setKodeList(k.data as KodeReferal[]);
      setStafList((s.data ?? []) as Staf[]);
    }
    setMemuat(false);
  }, [periode, adalahAdmin]);

  useEffect(() => {
    muat();
  }, [muat]);

  const salin = async (teks: string) => {
    try {
      await navigator.clipboard.writeText(teks);
      toast('Link referal disalin');
    } catch {
      toast('Gagal menyalin', 'error');
    }
  };

  function bukaUbah(k: KodeReferal) {
    setErrorForm(null);
    setEdit({
      mode: k.kode,
      form: {
        kode: k.kode,
        nama_pemilik: k.nama_pemilik,
        staf_id: k.staf_id ?? '',
        diskon_persen: String(k.diskon_persen),
        komisi_persen: String(k.komisi_persen),
        aktif: k.aktif,
      },
    });
  }

  async function simpan(e: FormEvent) {
    e.preventDefault();
    if (!edit) return;
    const f = edit.form;
    const kode = f.kode.trim().toUpperCase();
    const diskon = Number(f.diskon_persen);
    const komisi = Number(f.komisi_persen);
    if (!/^[A-Z0-9]{3,20}$/.test(kode)) return setErrorForm('Kode 3–20 huruf/angka tanpa spasi');
    if (!f.nama_pemilik.trim()) return setErrorForm('Nama pemilik wajib diisi');
    if (!(diskon >= 0 && diskon <= 50) || !(komisi >= 0 && komisi <= 50)) return setErrorForm('Persen diskon & komisi harus 0–50');
    if (diskon + komisi > MAKS_DISKON_PLUS_KOMISI)
      return setErrorForm(`Diskon + komisi maksimal ${MAKS_DISKON_PLUS_KOMISI}% agar toko tidak rugi (sekarang ${diskon + komisi}%)`);
    setMenyimpan(true);
    const data = {
      kode,
      nama_pemilik: f.nama_pemilik.trim(),
      staf_id: f.staf_id || null,
      diskon_persen: diskon,
      komisi_persen: komisi,
      aktif: f.aktif,
    };
    const { error } =
      edit.mode === 'baru'
        ? await supabase.from('kode_referal').insert(data)
        : await supabase.from('kode_referal').update(data).eq('kode', edit.mode);
    setMenyimpan(false);
    if (error) return setErrorForm(error.code === '23505' ? 'Kode sudah dipakai' : pesanError(error));
    toast(`Kode ${kode} disimpan`);
    setEdit(null);
    muat();
  }

  const setF = <K extends keyof FormKode>(k: K, v: FormKode[K]) => edit && setEdit({ ...edit, form: { ...edit.form, [k]: v } });

  const total = rekap.reduce(
    (t, r) => ({
      omzet: t.omzet + Number(r.omzet),
      diskon: t.diskon + Number(r.total_diskon),
      komisi: t.komisi + Number(r.total_komisi),
      laba: t.laba + (r.laba_toko ?? 0),
    }),
    { omzet: 0, diskon: 0, komisi: 0, laba: 0 },
  );

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Referal & Komisi</h1>
          <p className="mt-1 text-sm text-gray-600">
            Dihitung dari pesanan yang <b>sudah dibayar</b> (status Dibayar s/d Selesai). Komisi = komisi % × (subtotal − diskon).
          </p>
        </div>
        <select className="input w-auto" value={periode} onChange={(e) => setPeriode(e.target.value as Periode)}>
          <option value="bulan_ini">Bulan ini</option>
          <option value="bulan_lalu">Bulan lalu</option>
          <option value="semua">Semua waktu</option>
        </select>
      </div>

      {memuat ? (
        <Spinner />
      ) : error ? (
        <KotakError pesan={error} onUlang={muat} />
      ) : (
        <>
          <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kartu label="Omzet (sudah dibayar)" nilai={formatRupiah(total.omzet)} />
            <Kartu label="Diskon diberikan" nilai={formatRupiah(total.diskon)} warna="text-amber-700" />
            <Kartu label="Komisi untuk referal" nilai={formatRupiah(total.komisi)} warna="text-green-700" />
            {adalahAdmin && <Kartu label="Laba bersih toko" nilai={formatRupiah(total.laba)} warna="text-emas-dark" />}
          </div>

          <section className="kartu mt-6 overflow-x-auto p-5">
            <h2 className="mb-3 text-lg font-bold">Rekap per Kode</h2>
            {rekap.length === 0 ? (
              <p className="text-sm text-gray-500">
                Belum ada kode referal.
              </p>
            ) : (
              <table className="w-full min-w-[640px] text-sm">
                <thead className="text-left text-xs uppercase text-gray-500">
                  <tr>
                    <th className="py-2">Kode</th>
                    <th className="py-2">Pemilik</th>
                    <th className="py-2 text-right">Pesanan</th>
                    <th className="py-2 text-right">Omzet</th>
                    <th className="py-2 text-right">Diskon</th>
                    <th className="py-2 text-right">Komisi</th>
                    {adalahAdmin && <th className="py-2 text-right">Laba toko</th>}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rekap.map((r) => (
                    <tr key={r.kode ?? '-'} className={r.kode ? '' : 'text-gray-500'}>
                      <td className="py-2.5 font-mono font-semibold">{r.kode ?? '—'}</td>
                      <td className="py-2.5">
                        {r.nama_pemilik}
                        {r.kode && (
                          <span className="block text-xs text-gray-400">
                            diskon {Number(r.diskon_persen)}% · komisi {Number(r.komisi_persen)}%{!r.aktif && ' · nonaktif'}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 text-right">{r.jumlah_pesanan}</td>
                      <td className="py-2.5 text-right">{formatRupiah(Number(r.omzet))}</td>
                      <td className="py-2.5 text-right">{formatRupiah(Number(r.total_diskon))}</td>
                      <td className="py-2.5 text-right font-semibold text-green-700">{formatRupiah(Number(r.total_komisi))}</td>
                      {adalahAdmin && <td className="py-2.5 text-right font-semibold">{formatRupiah(r.laba_toko ?? 0)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {adalahAdmin && (
              <p className="mt-3 text-xs text-gray-500">
                Laba toko = (harga jual − modal AED × kurs) + biaya admin − diskon − komisi. Belum dikurangi biaya lain (tiket, bagasi, dll).
              </p>
            )}
          </section>

          <section className="kartu mt-6 p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold">Daftar Kode Referal</h2>
              {adalahAdmin && (
                <button
                  className="btn-utama"
                  onClick={() => {
                    setErrorForm(null);
                    setEdit({ mode: 'baru', form: FORM_AWAL });
                  }}
                >
                  + Kode Baru
                </button>
              )}
            </div>
            <ul className="divide-y">
              {kodeList.map((k) => (
                <li key={k.kode} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                  <div className="min-w-[180px] flex-1">
                    <p className="font-mono font-bold">
                      {k.kode}{' '}
                      {!k.aktif && <span className="ml-1 rounded bg-gray-200 px-1.5 text-xs font-normal text-gray-600">nonaktif</span>}
                    </p>
                    <p className="text-xs text-gray-500">
                      {k.nama_pemilik} · diskon {Number(k.diskon_persen)}% · komisi {Number(k.komisi_persen)}%
                      {adalahAdmin && (k.staf_id ? ' · terhubung ke akun staf' : ' · belum terhubung ke akun')}
                    </p>
                  </div>
                  <button className="btn-halus" onClick={() => salin(linkReferal(k.kode))}>
                    🔗 Salin link
                  </button>
                  {adalahAdmin && (
                    <button className="btn-garis" onClick={() => bukaUbah(k)}>
                      Ubah
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-gray-500">
              Bagikan link referal ke calon pembeli — kode terpasang otomatis saat checkout. Pembeli juga bisa mengetik kodenya manual.
            </p>
          </section>
        </>
      )}

      <Modal
        buka={!!edit}
        judul={edit?.mode === 'baru' ? 'Kode referal baru' : `Ubah ${edit?.mode}`}
        onTutup={() => setEdit(null)}
        aksi={
          <button className="btn-utama" form="form-referal" disabled={menyimpan}>
            {menyimpan ? 'Menyimpan...' : 'Simpan'}
          </button>
        }
      >
        {edit && (
          <form id="form-referal" onSubmit={simpan} noValidate className="space-y-3 text-left">
            <div>
              <label className="label">Kode</label>
              <input
                className="input font-mono uppercase"
                value={edit.form.kode}
                maxLength={20}
                placeholder="DISKONNAMA"
                onChange={(e) => setF('kode', e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
              />
            </div>
            <div>
              <label className="label">Nama pemilik kode</label>
              <input className="input" value={edit.form.nama_pemilik} maxLength={60} onChange={(e) => setF('nama_pemilik', e.target.value)} />
            </div>
            <div>
              <label className="label">Akun staf (agar bisa lihat komisinya)</label>
              <select className="input" value={edit.form.staf_id} onChange={(e) => setF('staf_id', e.target.value)}>
                <option value="">— Tidak terhubung —</option>
                {stafList.map((s) => (
                  <option key={s.user_id} value={s.user_id}>
                    {s.nama} ({s.peran})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Diskon pembeli (%)</label>
                <input className="input" inputMode="decimal" value={edit.form.diskon_persen} onChange={(e) => setF('diskon_persen', e.target.value)} />
              </div>
              <div>
                <label className="label">Komisi (%)</label>
                <input className="input" inputMode="decimal" value={edit.form.komisi_persen} onChange={(e) => setF('komisi_persen', e.target.value)} />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="h-5 w-5 accent-navy" checked={edit.form.aktif} onChange={(e) => setF('aktif', e.target.checked)} />
              Aktif (bisa dipakai pembeli)
            </label>
            <p className="text-xs text-gray-500">Perubahan persen hanya berlaku untuk pesanan baru.</p>
            {errorForm && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{errorForm}</p>}
          </form>
        )}
      </Modal>
    </div>
  );
}
