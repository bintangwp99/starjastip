import { JudulHalaman } from '../components/Umum';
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

export default function Syarat() {
  return (
    <div className="wadah max-w-3xl py-8">
      <JudulHalaman judul="Syarat & Ketentuan" sub={`Harap dibaca sebelum memesan di ${NAMA_TOKO}.`} />
      <div className="kartu space-y-6 p-6">
        {POIN.map((p, i) => (
          <section key={p.judul}>
            <h2 className="text-lg font-bold text-navy">
              {i + 1}. {p.judul}
            </h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-gray-700">
              {p.isi.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </section>
        ))}
        <p className="border-t pt-4 text-sm text-gray-500">
          Dengan mengirim pesanan, pembeli dianggap telah membaca dan menyetujui seluruh syarat &amp; ketentuan di atas.
        </p>
      </div>
    </div>
  );
}
