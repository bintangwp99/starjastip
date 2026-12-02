import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Spinner } from '../components/Umum';
import { NAMA_TOKO, QRIS, WA_ADMIN, WA_ADMIN_TAMPIL } from '../config/toko';
import { useToast } from '../context/ToastContext';
import { formatRupiah } from '../lib/harga';
import { supabase } from '../lib/supabase';
import type { RingkasanPesanan } from '../lib/types';
import { linkWa } from '../lib/util';

export default function PesananBerhasil() {
  const { kode = '' } = useParams();
  const toast = useToast();
  const [ringkasan, setRingkasan] = useState<RingkasanPesanan | null>(null);
  const [memuat, setMemuat] = useState(true);

  useEffect(() => {
    const wa4 = sessionStorage.getItem(`starjastip_wa4_${kode}`);
    supabase
      .rpc('ringkasan_pesanan', { p_kode: kode, p_4digit_wa: wa4 })
      .then(({ data }) => {
        setRingkasan((data as RingkasanPesanan | null) ?? null);
        setMemuat(false);
      });
  }, [kode]);

  if (memuat) return <Spinner teks="Memuat pesanan..." />;

  const pesanWa = [
    `Halo ${NAMA_TOKO} 👋`,
    'Saya sudah membuat pesanan jastip:',
    `Kode pesanan: *${kode}*`,
    ringkasan ? `Nama: ${ringkasan.nama}` : null,
    ringkasan ? `Total: ${formatRupiah(ringkasan.total)}` : null,
    'Saya sudah membayar via QRIS, bukti pembayaran saya lampirkan.',
    'Mohon konfirmasinya ya, terima kasih 🙏',
  ]
    .filter(Boolean)
    .join('\n');

  const salin = async (teks: string) => {
    try {
      await navigator.clipboard.writeText(teks);
      toast('Disalin ke clipboard');
    } catch {
      toast('Gagal menyalin', 'error');
    }
  };

  return (
    <div className="wadah max-w-2xl py-10">
      <div className="text-center">
        <p className="text-6xl">🎉</p>
        <h1 className="mt-4 text-3xl font-bold text-navy">Pesanan Berhasil Dikirim!</h1>
        <p className="mt-2 text-gray-600">Simpan kode pesanan di bawah untuk mengecek status.</p>
        <button
          onClick={() => salin(kode)}
          className="mt-4 inline-flex items-center gap-2 rounded-2xl border-2 border-dashed border-emas bg-emas-light px-6 py-3 font-mono text-2xl font-bold tracking-wider"
          title="Klik untuk menyalin"
        >
          {kode} <span className="text-base">📋</span>
        </button>
      </div>

      {ringkasan ? (
        <div className="kartu mt-8 p-5">
          <h2 className="text-xl font-bold">Ringkasan</h2>
          <p className="mt-1 text-sm text-gray-600">Atas nama: {ringkasan.nama}</p>
          <ul className="mt-3 divide-y text-sm">
            {ringkasan.items.map((i, idx) => (
              <li key={idx} className="flex justify-between gap-2 py-2">
                <span>
                  {i.nama_produk} <span className="text-gray-500">× {i.qty}</span>
                </span>
                <span>{formatRupiah(i.harga_jual * i.qty)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-2 space-y-1 border-t pt-3 text-sm">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>{formatRupiah(ringkasan.subtotal)}</span>
            </div>
            {ringkasan.biaya_admin > 0 && (
              <div className="flex justify-between">
                <span>Biaya admin</span>
                <span>{formatRupiah(ringkasan.biaya_admin)}</span>
              </div>
            )}
            {Number(ringkasan.diskon ?? 0) > 0 && (
              <div className="flex justify-between font-semibold text-green-700">
                <span>Diskon {ringkasan.kode_referal}</span>
                <span>−{formatRupiah(Number(ringkasan.diskon))}</span>
              </div>
            )}
            <div className="flex justify-between pt-1 text-lg font-bold">
              <span>Total</span>
              <span className="text-navy">{formatRupiah(ringkasan.total)}</span>
            </div>
          </div>
        </div>
      ) : (
        <p className="mt-8 rounded-xl bg-white p-4 text-center text-sm text-gray-600">
          Detail pesanan bisa dicek di halaman{' '}
          <Link to="/cek-pesanan" className="font-semibold text-navy underline">
            Cek Pesanan
          </Link>
          .
        </p>
      )}

      <div className="kartu mt-6 p-5">
        <h2 className="text-xl font-bold">Bayar via QRIS</h2>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-gray-700">
          <li>Scan QR di bawah dengan aplikasi m-banking atau e-wallet apa saja.</li>
          <li>
            Masukkan nominal <b className="text-navy">{ringkasan ? formatRupiah(ringkasan.total) : 'sesuai total pesanan'}</b> (pastikan sama persis).
          </li>
          <li>Screenshot bukti pembayaran, lalu kirim lewat tombol WhatsApp di bawah.</li>
        </ol>
        <div className="mt-5 flex flex-col items-center">
          <img
            src={QRIS.gambar}
            alt={`QRIS ${QRIS.namaMerchant}`}
            className="w-full max-w-xs rounded-2xl border border-gray-200 shadow-kartu"
          />
          <p className="mt-2 text-xs text-gray-500">
            a.n. <b>{QRIS.namaMerchant}</b> · NMID {QRIS.nmid}
          </p>
          <a href={QRIS.gambar} download="QRIS-STARJASTIP.png" className="btn-garis mt-3">
            ⬇️ Simpan Gambar QRIS
          </a>
          <p className="mt-2 max-w-xs text-center text-xs text-gray-500">
            Bayar dari HP yang sama? Simpan gambar QRIS, lalu pilih “Upload dari galeri” di aplikasi pembayaran.
          </p>
        </div>
      </div>

      <a
        href={linkWa(WA_ADMIN, pesanWa)}
        target="_blank"
        rel="noreferrer"
        className="btn mt-6 w-full bg-[#25D366] text-base text-white hover:brightness-95"
      >
        💬 Konfirmasi via WhatsApp
      </a>
      <p className="mt-2 text-center text-xs text-gray-500">Admin: {WA_ADMIN_TAMPIL}</p>
      <div className="mt-4 flex justify-center gap-4 text-sm">
        <Link to="/cek-pesanan" className="text-navy hover:underline">
          Cek status pesanan
        </Link>
        <Link to="/katalog" className="text-navy hover:underline">
          Kembali ke katalog
        </Link>
      </div>
    </div>
  );
}
