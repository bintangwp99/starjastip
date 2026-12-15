import { JudulHalaman } from '../components/Umum';
import { NAMA_TOKO, WA_ADMIN_TAMPIL } from '../config/toko';

// TEKS CONTOH — silakan pemilik menyesuaikan. Halaman ini juga dipakai
// sebagai "Privacy Policy URL" aplikasi Meta (WhatsApp Business Platform).
const POIN: { judul: string; isi: string[] }[] = [
  {
    judul: 'Data yang kami kumpulkan',
    isi: [
      'Saat memesan: nama, nomor WhatsApp, email (opsional), alamat pengiriman, dan isi pesanan.',
      'Saat menghubungi kami lewat WhatsApp: nomor WhatsApp, nama profil WhatsApp, dan isi percakapan.',
      'Saat membuka website: halaman yang dibuka, situs asal (mis. instagram.com), dan jenis perangkat (HP/laptop), dengan ID acak yang disimpan di browser Anda. Kami tidak mencatat alamat IP atau nama Anda. Data ini hanya untuk statistik jumlah pengunjung dan dihapus setelah 180 hari.',
    ],
  },
  {
    judul: 'Untuk apa data dipakai',
    isi: [
      'Memproses pesanan jastip, konfirmasi pembayaran, pengiriman, dan menjawab pertanyaan Anda.',
      'Mengirim pemberitahuan terkait pesanan (mis. pesanan diterima, pembayaran diterima, barang dikirim).',
      'Kami tidak menjual data Anda dan tidak memakainya untuk iklan pihak lain.',
    ],
  },
  {
    judul: 'Pihak yang membantu kami',
    isi: [
      'WhatsApp untuk mengirim & menerima pesan. Pesan diproses oleh sistem kami di server pribadi (VPS) yang terhubung ke WhatsApp toko.',
      'Supabase untuk penyimpanan database website.',
      'Layanan AI (OpenRouter, Google Gemini, atau Groq) untuk menyusun balasan chat. Yang dikirim ke layanan AI hanya isi percakapan; nomor telepon & email di dalam pesan disamarkan, dan nama/alamat Anda tidak dikirim.',
      'Sebagian pertanyaan umum (produk, harga, cara pesan) dapat DIBALAS OTOMATIS oleh asisten AI kami, "Nadia", berdasarkan data resmi di website. Admin memantau percakapan dan dapat mengambil alih kapan saja. Jika jawaban terasa keliru atau Anda ingin bicara dengan admin, cukup balas "ADMIN".',
      'Gambar yang Anda kirim lewat WhatsApp (mis. bukti pembayaran) disimpan di penyimpanan privat yang hanya bisa dibuka staf. Bukti pembayaran dibaca oleh layanan AI di atas untuk mencocokkan nominal dengan pesanan Anda, agar konfirmasi lebih cepat; admin tetap mencocokkannya dengan mutasi QRIS.',
    ],
  },
  {
    judul: 'Penyimpanan & keamanan',
    isi: [
      'Data hanya dapat diakses admin & staf toko yang login dengan verifikasi dua langkah (Google Authenticator).',
      'Saat ada pesanan baru, ringkasan pesanan (kode, nama, kota, total) dikirim sebagai notifikasi internal ke WhatsApp toko sendiri.',
      'Data pesanan disimpan selama diperlukan untuk keperluan transaksi dan pembukuan.',
    ],
  },
  {
    judul: 'Hak Anda',
    isi: [
      `Anda dapat meminta salinan, perbaikan, atau penghapusan data Anda dengan menghubungi kami di WhatsApp ${WA_ADMIN_TAMPIL}.`,
      'Jika tidak ingin menerima pesan WhatsApp dari kami, balas "STOP" dan kami akan berhenti mengirim pesan selain yang Anda minta.',
    ],
  },
];

export default function Privasi() {
  return (
    <div className="wadah max-w-3xl py-8">
      <JudulHalaman judul="Kebijakan Privasi" sub={`Bagaimana ${NAMA_TOKO} menjaga data Anda.`} />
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
      </div>
    </div>
  );
}
