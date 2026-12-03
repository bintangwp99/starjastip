import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { KotakError, Spinner } from '../../components/Umum';
import { KARYAWAN_AI, LABEL_STATUS_KONTEN, PENGERJA } from '../../config/kantorAi';
import { useToast } from '../../context/ToastContext';
import { panggilFungsi } from '../../lib/fungsi';
import { pesanError, supabase } from '../../lib/supabase';
import type { LogKantorAi, Produk, TugasKonten } from '../../lib/types';
import { formatTanggal } from '../../lib/util';
import DetailKonten, { tglTayang } from './kantor/DetailKonten';
import PanelAnalis from './kantor/PanelAnalis';
import PanelCs from './kantor/PanelCs';
import PanelInbox from './kantor/PanelInbox';
import PanelModel from './kantor/PanelModel';
import PanelPesanan from './kantor/PanelPesanan';
import PanelRiset from './kantor/PanelRiset';
import KantorHidup from './kantor/KantorHidup';

const besok = () => new Date(Date.now() + 7 * 3600_000 + 864e5).toISOString().slice(0, 10);

const WARNA_STATUS: Record<string, string> = {
  menunggu_persetujuan: 'bg-emas-light text-navy',
  disetujui: 'bg-green-100 text-green-800',
  diposting: 'bg-gray-200 text-gray-600',
};

export default function KantorAi() {
  const toast = useToast();
  const [tugas, setTugas] = useState<TugasKonten[]>([]);
  const [log, setLog] = useState<LogKantorAi[]>([]);
  const [produkMap, setProdukMap] = useState<Map<number, Produk>>(new Map());
  const [memuat, setMemuat] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dipilih, setDipilih] = useState<string | null>(null);
  const [form, setForm] = useState({ jumlah: 3, mulai: besok(), arahan: '' });
  const [rapat, setRapat] = useState(false);
  const [kodeAktif, setKodeAktif] = useState<string[]>([]);
  useEffect(() => {
    supabase
      .from('kode_referal')
      .select('kode')
      .eq('aktif', true)
      .order('kode')
      .then(({ data }) => setKodeAktif((data ?? []).map((r: { kode: string }) => r.kode)));
  }, []);
  /** Isi arahan siap pakai: 1 poster lengkap untuk setiap kode referal. */
  const posterReferal = () =>
    setForm((f) => ({
      ...f,
      jumlah: Math.min(7, Math.max(1, kodeAktif.length)),
      arahan: `Buat 1 POSTER IG Story (1 slide saja) yang berisi semua informasi penting: PO & tanggal tutup, 3-4 produk unggulan beserta harga, tanpa ongkir, barang asli UAE, bayar QRIS, cara pesan, dan link. Buat satu poster untuk SETIAP kode referal: ${kodeAktif.join(', ')}. Semua poster tayang di hari yang sama, produk boleh sama, tapi kode referalnya berbeda di tiap poster dan harus menonjol.`,
    }));
  // Karyawan yang sedang bekerja + tugasnya (proses berjalan di browser, satu per satu).
  const [kerja, setKerja] = useState<{
    karyawan: string;
    tugasId: string;
  } | null>(null);
  const berhenti = useRef(false);
  const [segarkanModel, setSegarkanModel] = useState(0);
  const [tab, setTab] = useState<'konten' | 'riset' | 'inbox' | 'cs' | 'pesanan' | 'analis'>('konten');
  // Nadia/Dimas sedang bekerja (di luar alur konten).
  const [sibukLain, setSibukLain] = useState<string | null>(null);
  // Sinyal ke ruang kantor: setiap perintah → semua karyawan berkumpul di ruang meeting.
  const [sinyalRapat, setSinyalRapat] = useState({ ke: 0, aktif: false });
  const panggilRapat = useCallback((tahan = false) => setSinyalRapat((r) => ({ ke: r.ke + 1, aktif: tahan })), []);
  const selesaiRapat = useCallback(() => setSinyalRapat((r) => ({ ...r, aktif: false })), []);

  const sibukNadia = useCallback((b: boolean) => {
    setSibukLain(b ? 'Nadia' : null);
    if (b) panggilRapat();
    if (!b) setSegarkanModel((n) => n + 1);
  }, [panggilRapat]);
  // Draf WA dibuat otomatis saat chat dibuka — tidak memanggil rapat agar tim tidak bolak-balik.
  const sibukNadiaWa = useCallback((b: boolean) => setSibukLain(b ? 'Nadia' : null), []);
  const sibukPutri = useCallback((b: boolean) => {
    setSibukLain(b ? 'Putri' : null);
    if (b) panggilRapat();
    if (!b) setSegarkanModel((n) => n + 1);
  }, [panggilRapat]);
  const sibukDimas = useCallback((b: boolean) => {
    setSibukLain(b ? 'Dimas' : null);
    if (b) panggilRapat();
    if (!b) setSegarkanModel((n) => n + 1);
  }, [panggilRapat]);
  const pilihKaryawan = useCallback((nama: string) => {
    const ruang: Record<string, typeof tab> = { Putri: 'riset', Nadia: 'cs', Rani: 'pesanan', Dimas: 'analis' };
    setTab(ruang[nama] ?? 'konten');
  }, []);
  const kirimArahan = useCallback((teks: string) => {
    setForm((f) => ({ ...f, arahan: teks.slice(0, 1500) }));
    setTab('konten');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const muat = useCallback(async () => {
    const [t, l, p] = await Promise.all([
      supabase.from('tugas_konten').select('*').order('tanggal_tayang', { ascending: false }).limit(60),
      supabase.from('log_kantor_ai').select('*').order('dibuat_pada', { ascending: false }).limit(25),
      supabase.from('produk').select('*'),
    ]);
    const err = t.error ?? l.error ?? p.error;
    if (err) setError(pesanError(err));
    else {
      setTugas(t.data as TugasKonten[]);
      setLog(l.data as LogKantorAi[]);
      setProdukMap(new Map((p.data as Produk[]).map((x) => [x.id, { ...x, harga_aed: Number(x.harga_aed) }])));
      setError(null);
    }
    setMemuat(false);
  }, []);

  useEffect(() => {
    muat();
  }, [muat]);

  /** Jalankan tim AI untuk tugas-tugas ini sampai semuanya menunggu persetujuan. */
  async function jalankan(ids: string[]) {
    berhenti.current = false;
    panggilRapat();
    for (const id of ids) {
      // Ambil status terbaru dari database (state halaman bisa tertinggal, mis. setelah minta revisi).
      const { data: awal } = await supabase.from('tugas_konten').select('status').eq('id', id).single();
      let status = (awal?.status as string) ?? '';
      let ulang = 0;
      while (PENGERJA[status] && !berhenti.current) {
        setKerja({ karyawan: PENGERJA[status], tugasId: id });
        const { data, error } = await panggilFungsi<{ tugas: TugasKonten }>('kantor-ai', { aksi: 'kerjakan', tugas_id: id });
        if (error || !data) {
          // Model sibuk → server sudah pindah model; tunggu sebentar lalu lanjut otomatis (maks. 3x).
          if (error && /sibuk|istirahat/i.test(error) && !/Kuota harian/i.test(error) && ulang < 3) {
            ulang++;
            toast(`${PENGERJA[status]}: model sibuk, mencoba model lain (${ulang}/3)...`);
            await new Promise((r) => setTimeout(r, 20_000));
            continue;
          }
          toast(`${PENGERJA[status]}: ${error}`, 'error');
          setKerja(null);
          setSegarkanModel((n) => n + 1);
          await muat();
          return;
        }
        ulang = 0;
        status = data.tugas.status;
        setTugas((lama) => lama.map((x) => (x.id === id ? data.tugas : x)));
      }
    }
    setKerja(null);
    setSegarkanModel((n) => n + 1);
    await muat();
    if (!berhenti.current) toast('Tim AI selesai — konten menunggu persetujuan Anda ✅');
  }

  async function mintaRencana(e: FormEvent) {
    e.preventDefault();
    setRapat(true);
    panggilRapat(true); // rapat berlangsung sampai Bima selesai menyusun rencana
    setKerja({ karyawan: 'Bima', tugasId: '' });
    const { data, error } = await panggilFungsi<{
      jumlah: number;
      ringkasan: string;
    }>('kantor-ai', { aksi: 'rencana', ...form });
    setRapat(false);
    selesaiRapat();
    setKerja(null);
    if (error || !data) return toast(error ?? 'Gagal membuat rencana', 'error');
    toast(`Bima menyusun ${data.jumlah} rencana konten`);
    await muat();
  }

  async function ubah(id: string, perubahan: Partial<TugasKonten>) {
    const { data, error } = await supabase.from('tugas_konten').update(perubahan).eq('id', id).select('*').single();
    if (error) {
      toast(pesanError(error), 'error');
      return false;
    }
    setTugas((lama) => lama.map((x) => (x.id === id ? (data as TugasKonten) : x)));
    if (perubahan.status === 'revisi') jalankan([id]);
    return true;
  }

  async function hapus(id: string) {
    const { error } = await supabase.from('tugas_konten').delete().eq('id', id);
    if (error) return toast(pesanError(error), 'error');
    setDipilih(null);
    toast('Konten dihapus');
    muat();
  }

  if (memuat) return <Spinner teks="Membuka kantor..." />;
  if (error)
    return (
      <KotakError
        pesan={
          /tugas_konten|log_kantor_ai/.test(error) ? 'Tabel Kantor AI belum ada. Jalankan supabase/kantor-ai.sql di SQL Editor.' : error
        }
        onUlang={muat}
      />
    );

  const belumSelesai = tugas.filter((t) => PENGERJA[t.status]).map((t) => t.id);
  const terpilih = tugas.find((t) => t.id === dipilih) ?? null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Kantor AI</h1>
        <p className="mt-1 text-sm text-gray-600">
          Tim AI untuk konten IG Story, riset tren, balasan chat, pengingat pesanan, dan laporan penjualan. Mereka menyiapkan,{' '}
          <b>Anda yang memeriksa & mengirim</b>.
        </p>
      </div>

      {/* Ruang kantor animasi — klik karyawan untuk membuka ruang kerjanya */}
      <KantorHidup aktif={kerja?.karyawan ?? sibukLain} onPilih={pilihKaryawan} rapat={sinyalRapat} />
      <div className="flex flex-wrap gap-2">
        {KARYAWAN_AI.map((k) => {
          const aktif = kerja?.karyawan === k.nama || sibukLain === k.nama;
          return (
            <button
              key={k.nama}
              type="button"
              onClick={() => pilihKaryawan(k.nama)}
              title={k.tugas}
              className={`rounded-full border px-3 py-1 text-xs transition hover:border-navy ${aktif ? 'border-emas bg-emas-light font-semibold' : 'bg-white'}`}
            >
              {k.ikon} <b>{k.nama}</b> · {aktif ? 'sedang bekerja...' : k.peran}
            </button>
          );
        })}
      </div>

      {/* Tab ruangan */}
      <div className="flex gap-1 overflow-x-auto border-b">
        {(
          [
            ['konten', '🎬 Konten IG Story'],
            ['riset', '🔎 Riset Tren (Putri)'],
            ['inbox', '📥 Kotak Masuk WA'],
            ['cs', '💬 CS Chat (Nadia)'],
            ['pesanan', '📦 Admin Pesanan (Rani)'],
            ['analis', '📊 Laporan (Dimas)'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`whitespace-nowrap border-b-2 px-4 py-2 text-sm font-semibold ${tab === id ? 'border-emas text-navy' : 'border-transparent text-gray-500 hover:text-navy'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'riset' && <PanelRiset produkMap={produkMap} onSibuk={sibukPutri} onArahan={kirimArahan} />}
      {tab === 'cs' && <PanelCs onSibuk={sibukNadia} />}
      {tab === 'inbox' && <PanelInbox onSibuk={sibukNadiaWa} />}
      {tab === 'pesanan' && <PanelPesanan />}
      {tab === 'analis' && <PanelAnalis onSibuk={sibukDimas} onArahan={kirimArahan} />}

      {tab === 'konten' && (
        <>
          <div className="grid gap-6 lg:grid-cols-3">
            {/* Rapat mingguan */}
            <form onSubmit={mintaRencana} className="kartu space-y-3 p-5">
              <h2 className="text-lg font-bold">🗓️ Rapat dengan Bima</h2>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Jumlah konten</label>
                  <select className="input" value={form.jumlah} onChange={(e) => setForm({ ...form, jumlah: Number(e.target.value) })}>
                    {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                      <option key={n} value={n}>
                        {n} konten
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">Mulai tanggal</label>
                  <input className="input" type="date" value={form.mulai} onChange={(e) => setForm({ ...form, mulai: e.target.value })} />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label className="label">Arahan (opsional)</label>
                  {kodeAktif.length > 0 && (
                    <button type="button" className="text-xs font-semibold text-navy underline" onClick={posterReferal}>
                      🎟️ Isi: poster per kode referal
                    </button>
                  )}
                </div>
                <textarea
                  className="input"
                  rows={3}
                  maxLength={1500}
                  placeholder="Mis. fokus coklat Dubai, minggu ini gajian, tonjolkan PO mau tutup..."
                  value={form.arahan}
                  onChange={(e) => setForm({ ...form, arahan: e.target.value })}
                />
              </div>
              <button className="btn-utama w-full" disabled={rapat || !!kerja}>
                {rapat ? 'Bima sedang menyusun rencana...' : 'Minta Bima susun rencana'}
              </button>
              {belumSelesai.length > 0 &&
                (kerja ? (
                  <button type="button" className="btn-halus w-full" onClick={() => (berhenti.current = true)}>
                    ⏸ Hentikan setelah langkah ini
                  </button>
                ) : (
                  <button type="button" className="btn-emas w-full" onClick={() => jalankan(belumSelesai)}>
                    ▶ Kerjakan semua ({belumSelesai.length} konten)
                  </button>
                ))}
              <p className="text-xs text-gray-500">
                Setiap konten melewati Sekar → Arka → Laras → Bima (±1–2 menit). Setelah didesain, buka kontennya untuk meminta Raka membuat video. Biarkan halaman ini terbuka selama tim bekerja.
              </p>
            </form>

            {/* Daftar konten */}
            <section className="kartu p-5 lg:col-span-2">
              <h2 className="mb-3 text-lg font-bold">📋 Papan Konten</h2>
              {tugas.length === 0 ? (
                <p className="text-sm text-gray-500">Belum ada konten. Mulai dengan rapat bersama Bima.</p>
              ) : (
                <ul className="divide-y">
                  {tugas.map((t) => (
                    <li key={t.id}>
                      <button
                        className={`flex w-full flex-wrap items-center gap-3 py-3 text-left text-sm hover:bg-navy-soft ${dipilih === t.id ? 'bg-navy-soft' : ''}`}
                        onClick={() => setDipilih(dipilih === t.id ? null : t.id)}
                      >
                        <span className="w-36 shrink-0 text-xs text-gray-500">
                          {tglTayang(t.tanggal_tayang)}
                          <br />
                          {t.jam_tayang} WIB
                        </span>
                        <span className="min-w-[160px] flex-1 font-medium">{t.tema}</span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${WARNA_STATUS[t.status] ?? 'bg-navy-light text-navy'}`}
                        >
                          {kerja?.tugasId === t.id
                            ? `⏳ ${kerja.karyawan} bekerja...`
                            : t.error
                              ? '⚠️ Gagal'
                              : (LABEL_STATUS_KONTEN[t.status] ?? t.status)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {terpilih && (
            <DetailKonten
              key={terpilih.id + terpilih.diperbarui_pada}
              tugas={terpilih}
              produkMap={produkMap}
              sibuk={!!kerja}
              onKerjakan={() => jalankan([terpilih.id])}
              onUbah={(p) => ubah(terpilih.id, p)}
              onHapus={() => hapus(terpilih.id)}
              onRaka={(b) => {
                setKerja(b ? { karyawan: 'Raka', tugasId: terpilih.id } : null);
                if (b) panggilRapat();
                else setSegarkanModel((n) => n + 1);
              }}
              onTugasBaru={(baru) => setTugas((lama) => lama.map((x) => (x.id === baru.id ? baru : x)))}
            />
          )}
        </>
      )}

      <PanelModel segarkanKe={segarkanModel} />

      {/* Aktivitas */}
      <section className="kartu p-5">
        <h2 className="mb-3 text-lg font-bold">💬 Aktivitas Tim</h2>
        {log.length === 0 ? (
          <p className="text-sm text-gray-500">Belum ada aktivitas.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {log.map((l) => (
              <li key={l.id} className="flex gap-3">
                <span className="w-28 shrink-0 text-xs text-gray-400">{formatTanggal(l.dibuat_pada)}</span>
                <span>
                  <b>{l.karyawan}</b>: {l.pesan}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
