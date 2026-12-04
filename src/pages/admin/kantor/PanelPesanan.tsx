import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { PO_TUTUP, PO_TUTUP_TEKS } from '../../../config/toko';
import { useToast } from '../../../context/ToastContext';
import { formatRupiah } from '../../../lib/harga';
import { susunTugasRani, type CatatanKirim, type PesananRani, type TugasRani } from '../../../lib/pengingat';
import { pesanError, supabase } from '../../../lib/supabase';
import { formatTanggal, linkWa } from '../../../lib/util';

const WARNA: Record<string, string> = {
  tinjau_batal: 'border-l-red-500',
  bayar_akhir: 'border-l-red-400',
  bayar_2: 'border-l-amber-400',
  bayar_1: 'border-l-amber-300',
  bayar_0: 'border-l-amber-200',
};

/** RANI — Admin Pesanan: daftar WA yang perlu dikirim hari ini (tanpa AI). */
export default function PanelPesanan() {
  const toast = useToast();
  const [pesanan, setPesanan] = useState<PesananRani[]>([]);
  const [catatan, setCatatan] = useState<CatatanKirim[]>([]);
  const [memuat, setMemuat] = useState(true);
  const [teksUbah, setTeksUbah] = useState<Record<string, string>>({});
  const [buka, setBuka] = useState<string | null>(null);

  const muat = useCallback(async () => {
    setMemuat(true);
    const sejak = new Date(Date.now() - 90 * 864e5).toISOString();
    const [p, c] = await Promise.all([
      supabase
        .from('pesanan')
        .select('id,kode,status,total,dibuat_pada,diperbarui_pada,pemesan(nama,no_wa)')
        .in('status', ['menunggu_pembayaran', 'dibelikan', 'dikirim', 'selesai'])
        .gte('dibuat_pada', sejak)
        .order('dibuat_pada')
        .limit(1000),
      supabase.from('pengingat_pesanan').select('pesanan_id,jenis,dikirim_pada').gte('dikirim_pada', sejak).limit(5000),
    ]);
    setMemuat(false);
    const err = p.error ?? c.error;
    if (err)
      return toast(
        /pengingat_pesanan/.test(err.message) ? 'Tabel pengingat belum ada — jalankan ulang supabase/kantor-ai.sql' : pesanError(err),
        'error',
      );
    setPesanan(p.data as unknown as PesananRani[]);
    setCatatan(c.data as CatatanKirim[]);
  }, [toast]);

  useEffect(() => {
    muat();
  }, [muat]);

  const tugas = useMemo(
    () => susunTugasRani(pesanan, catatan, new Date(), window.location.origin, PO_TUTUP, PO_TUTUP_TEKS, true),
    [pesanan, catatan],
  );
  const kunci = (t: TugasRani) => `${t.pesanan.id}|${t.jenis}`;

  async function catat(t: TugasRani) {
    const { error } = await supabase.from('pengingat_pesanan').insert({ pesanan_id: t.pesanan.id, jenis: t.jenis });
    if (error) return toast(pesanError(error), 'error');
    setCatatan((c) => [...c, { pesanan_id: t.pesanan.id, jenis: t.jenis, dikirim_pada: new Date().toISOString() }]);
  }

  function kirim(t: TugasRani) {
    const no = t.pesanan.pemesan?.no_wa;
    if (!no) return toast('Nomor WA pembeli tidak ada', 'error');
    // Buka WA dulu (sebelum await) supaya tidak diblokir browser.
    window.open(linkWa(no, teksUbah[kunci(t)] ?? t.pesan ?? ''), '_blank', 'noopener');
    catat(t);
  }

  if (memuat) return <p className="kartu p-5 text-sm text-gray-500">Rani sedang mengecek pesanan...</p>;

  return (
    <div className="space-y-4">
      <section className="kartu flex flex-wrap items-center gap-3 p-5">
        <div className="min-w-[200px] flex-1">
          <h2 className="text-lg font-bold">📦 Tugas Rani hari ini</h2>
          <p className="text-xs text-gray-500">
            <b>Pengingat bayar dikirim otomatis</b> oleh bot WA (5 menit → 3 jam → 24 jam → 48 jam) tanpa perlu persetujuan; di sini
            hanya muncul jika bot telat/mati. Kabar barang dibelikan/dikirim dan minta ulasan — Anda yang menekan kirim di WhatsApp.
          </p>
          <p className="mt-1 text-xs text-gray-500">
            <b>Wewenang Rani:</b> memeriksa bukti bayar dari WhatsApp, membalas pembeli, dan mengubah status <b>hanya</b> dari “Menunggu
            pembayaran” ke “Sudah dibayar”. Status selanjutnya (Dibelikan, Dikirim, Selesai, Dibatalkan) diubah oleh kasir/admin.
          </p>
        </div>
        <button className="btn-halus" onClick={muat}>
          🔄 Cek ulang
        </button>
      </section>

      {tugas.length === 0 ? (
        <p className="kartu p-5 text-sm text-gray-500">✅ Tidak ada pesanan yang perlu dikabari saat ini.</p>
      ) : (
        <ul className="space-y-3">
          {tugas.map((t) => {
            const k = kunci(t);
            return (
              <li key={k} className={`kartu border-l-4 p-4 ${WARNA[t.jenis] ?? 'border-l-navy'}`}>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                  <span className="font-semibold">{t.judul}</span>
                  <Link to={`/admin/pesanan/${t.pesanan.id}`} className="font-mono text-navy hover:underline">
                    {t.pesanan.kode}
                  </Link>
                  <span>{t.pesanan.pemesan?.nama ?? '-'}</span>
                  <span className="text-gray-500">{formatRupiah(t.pesanan.total)}</span>
                  <span className="text-xs text-gray-400">dipesan {formatTanggal(t.pesanan.dibuat_pada)}</span>
                </div>

                {t.pesan === null ? (
                  <p className="mt-2 text-sm text-gray-600">
                    Sudah diberi konfirmasi terakhir 12+ jam lalu dan belum bayar. Buka pesanan untuk memutuskan: batalkan, atau beri waktu
                    tambahan.
                  </p>
                ) : (
                  buka === k && (
                    <textarea
                      className="input mt-2 text-sm"
                      rows={7}
                      value={teksUbah[k] ?? t.pesan}
                      onChange={(e) => setTeksUbah({ ...teksUbah, [k]: e.target.value })}
                    />
                  )
                )}

                <div className="mt-3 flex flex-wrap gap-2">
                  {t.pesan === null ? (
                    <>
                      <Link to={`/admin/pesanan/${t.pesanan.id}`} className="btn-utama">
                        Buka pesanan
                      </Link>
                      <button className="btn-halus" onClick={() => catat(t)}>
                        Sudah ditinjau
                      </button>
                    </>
                  ) : (
                    <>
                      <button className="btn-emas" onClick={() => kirim(t)}>
                        📲 Kirim via WhatsApp
                      </button>
                      <button className="btn-halus" onClick={() => setBuka(buka === k ? null : k)}>
                        {buka === k ? 'Tutup pesan' : '✏️ Lihat / ubah pesan'}
                      </button>
                      <button className="btn-halus" onClick={() => catat(t)}>
                        Lewati
                      </button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
