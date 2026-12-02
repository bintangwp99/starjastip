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
      'WhatsApp Business Platform (Meta) untuk mengirim & menerima pesan WhatsApp.',
      'Supabase untuk penyimpanan database website.',
      'Layanan AI (melalui OpenRouter) untuk membantu menyusun draf balasan chat. Yang dikirim hanya isi percakapan; nomor telepon & email di dalam pesan disamarkan, dan nama/alamat Anda tidak dikirim. Setiap balasan diperiksa dan dikirim oleh admin, bukan otomatis oleh AI.',
    ],
  },
  {
    judul: 'Penyimpanan & keamanan',
    isi: [
      'Data hanya dapat diakses admin yang login dengan verifikasi dua langkah.',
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
