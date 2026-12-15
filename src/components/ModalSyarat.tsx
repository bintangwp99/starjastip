import { useEffect } from 'react';
import { NAMA_TOKO, PO_TUTUP_TEKS } from '../config/toko';

// TEKS CONTOH — silakan pemilik mengedit sesuai kebijakan sendiri.
const POIN: { judul: string; isi: string[] }[] = [
  {
    judul: 'Sistem Pre-Order (PO)',
    isi: [
      `${NAMA_TOKO} menggunakan sistem Pre-Order per batch. PO batch saat ini ditutup ${PO_TUTUP_TEKS} pukul 23:59 WIB.`,
      'Pesanan yang masuk setelah PO ditutup tidak dapat diproses dan akan masuk ke batch berikutnya (jika ada).',
    ],
  },
  {
    judul: 'Harga & Ongkos Kirim',
    isi: [
      'Harga yang tertera sudah termasuk biaya jasa titip. Harga asli dalam AED ditampilkan sebagai referensi.',
      'Tidak ada ongkir internasional: barang dibawa langsung oleh pemilik jastip di bagasi.',
      'Ongkos kirim domestik dari kota kedatangan ke alamat pembeli (jika ada) akan diinformasikan oleh admin via WhatsApp.',
    ],
  },
  {
    judul: 'Pembayaran',
    isi: [
      'Pembayaran dapat dilakukan secara lunas atau DP sesuai kesepakatan dengan admin.',
      'Pesanan baru diproses setelah pembayaran dikonfirmasi oleh admin.',
      'Pesanan yang belum dibayar dalam 2×24 jam dapat dibatalkan otomatis oleh admin.',
    ],
  },
  {
    judul: 'Estimasi Tiba',
    isi: [
      'Barang diperkirakan tiba di Indonesia 1–2 minggu setelah PO ditutup, lalu dikirim ke alamat pembeli.',
      'Estimasi dapat berubah karena jadwal penerbangan atau kondisi di luar kendali kami.',
    ],
  },
  {
    judul: 'Pembatalan & Ketersediaan',
    isi: [
      'Barang titipan TIDAK dapat dibatalkan setelah dibelikan di UAE.',
      'Jika barang tidak tersedia di toko, dana akan dikembalikan penuh untuk item tersebut atau ditawarkan pengganti.',
    ],
  },
  {
    judul: 'Bea Cukai & Risiko',
    isi: [
      'Barang dibawa sesuai batas bawaan penumpang yang berlaku. Risiko pemeriksaan / bea cukai di luar kendali kami akan dikomunikasikan secara terbuka.',
      'Kerusakan karena kemasan asli toko di luar tanggung jawab kami, namun kami akan membungkus barang dengan aman.',
    ],
  },
];

/** Isi syarat & ketentuan (dipakai di pop-up dan halaman /syarat). */
export function IsiSyarat() {
  return (
    <div className="space-y-5">
      {POIN.map((p, i) => (
        <section key={p.judul}>
          <h3 className="font-bold text-navy">
            {i + 1}. {p.judul}
          </h3>
          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm text-gray-700">
            {p.isi.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </section>
      ))}
      <p className="border-t pt-3 text-xs text-gray-500">
        Dengan mengirim pesanan, pembeli dianggap telah membaca dan menyetujui seluruh syarat &amp; ketentuan di atas.
      </p>
    </div>
  );
}

/**
 * Pop-up Syarat & Ketentuan.
 * Jika `onSetuju` diisi (di Checkout), muncul tombol "Saya Setuju".
 */
export default function ModalSyarat({
  buka,
  onTutup,
  onSetuju,
}: {
  buka: boolean;
  onTutup: () => void;
  onSetuju?: () => void;
}) {
  useEffect(() => {
    if (!buka) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onTutup();
    window.addEventListener('keydown', esc);
    const lama = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', esc);
      document.body.style.overflow = lama;
    };
  }, [buka, onTutup]);

  if (!buka) return null;
  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/50 p-3 sm:items-center" onClick={onTutup}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="judul-syarat"
        className="flex max-h-[88vh] w-full max-w-lg flex-col rounded-2xl bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b p-5">
          <div>
            <h2 id="judul-syarat" className="text-xl font-bold">
              Syarat &amp; Ketentuan
            </h2>
            <p className="text-xs text-gray-500">Harap dibaca sebelum memesan di {NAMA_TOKO}.</p>
          </div>
          <button onClick={onTutup} aria-label="Tutup" className="rounded-full px-2 text-2xl leading-none text-gray-400 hover:text-gray-700">
            ×
          </button>
        </div>
        <div className="overflow-y-auto p-5">
          <IsiSyarat />
        </div>
        <div className="flex flex-col-reverse gap-2 border-t p-4 sm:flex-row sm:justify-end">
          {onSetuju ? (
            <>
              <button className="btn-halus" onClick={onTutup}>
                Tutup
              </button>
              <button
                className="btn-utama"
                onClick={() => {
                  onSetuju();
                  onTutup();
                }}
              >
                ✓ Saya Setuju
              </button>
            </>
          ) : (
            <button className="btn-utama" onClick={onTutup}>
              Mengerti
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
