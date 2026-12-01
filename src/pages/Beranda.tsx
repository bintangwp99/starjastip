import { Link } from 'react-router-dom';
import { EMOJI_KATEGORI, KATEGORI, PO_TUTUP_TEKS } from '../config/toko';
import { usePoStatus } from '../hooks/usePoStatus';
import { linkWaAdmin } from '../lib/util';
import { BenderaUAE } from '../components/Umum';

function KotakWaktu({ angka, label }: { angka: number; label: string }) {
  return (
    <div className="w-[68px] rounded-2xl border border-white/15 bg-white/10 py-2.5 text-center backdrop-blur-md sm:w-20">
      <p className="font-judul text-3xl font-bold tabular-nums text-emas-terang sm:text-4xl">
        {String(angka).padStart(2, '0')}
      </p>
      <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-widest text-white/60">{label}</p>
    </div>
  );
}

/** Siluet kota generik (dekorasi) di bawah hero. */
function Siluet() {
  return (
    <svg viewBox="0 0 1440 120" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-16 w-full sm:h-24" aria-hidden>
      <path
        fill="#F5F7FB"
        d="M0 120V92h60v-14h30v14h40V70h24v22h36V58h18v-8h10v8h18v34h50V40h14V18h6V0h4v18h6v22h14v52h44V64h40v28h30V78h50v14h60V52l20-14 20 14v40h40V72h30v20h50V84h70v8h40V60h28v32h60V76h34v16h50V66h44v26h40V82h60v10h50V70h30v22h40v28z"
      />
    </svg>
  );
}

const KEUNGGULAN = [
  {
    ikon: '✈️',
    judul: 'Tanpa Ongkir',
    teks: 'Dibawa langsung di bagasi pemilik jastip — tidak ada biaya kirim internasional.',
  },
  {
    ikon: '🛍️',
    judul: 'Asli dari Toko di UAE',
    teks: 'Dibeli langsung di toko resmi, mall, dan pasar tradisional Dubai & Abu Dhabi.',
  },
  {
    ikon: '💎',
    judul: 'Harga Transparan',
    teks: 'Harga sudah termasuk jasa titip. Harga asli dalam AED selalu ditampilkan.',
  },
];

const LANGKAH = [
  { no: '01', judul: 'Pilih Produk', teks: 'Pilih oleh-oleh favorit di katalog & masukkan ke keranjang.' },
  { no: '02', judul: 'Isi Data', teks: 'Isi nama, nomor WhatsApp, dan alamat pengiriman.' },
  { no: '03', judul: 'Konfirmasi WA', teks: 'Kirim kode pesanan via WhatsApp & lakukan pembayaran.' },
];

const SOROTAN = [
  { emoji: '🍫', teks: 'Coklat Kunafa Dubai', posisi: 'left-0 top-10', anim: 'animate-melayang' },
  { emoji: '🌴', teks: 'Kurma Ajwa', posisi: 'right-0 top-28', anim: 'animate-melayang-lambat' },
  { emoji: '🧴', teks: 'Parfum Arab', posisi: 'left-6 bottom-10', anim: 'animate-melayang-lambat' },
];

export default function Beranda() {
  const { tutup, hari, jam, menit, detik } = usePoStatus(1000);

  return (
    <>
      {/* ================= HERO ================= */}
      <section className="relative overflow-hidden bg-gradient-to-br from-navy-deeper via-navy-dark to-navy text-white">
        <div className="pola-arab pointer-events-none absolute inset-0 opacity-[0.07]" />
        <div className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-emas/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-40 -left-20 h-96 w-96 rounded-full bg-sky-400/10 blur-3xl" />

        <div className="wadah relative grid items-center gap-10 pb-28 pt-12 sm:pb-36 sm:pt-16 lg:grid-cols-[1.15fr_1fr]">
          <div className="animate-muncul">
            <span className="inline-flex items-center gap-2 rounded-full border border-emas/40 bg-emas/10 px-3.5 py-1.5 text-xs font-semibold text-emas-terang">
              <span className="relative flex h-2 w-2">
                {!tutup && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emas opacity-75" />}
                <span className={`relative inline-flex h-2 w-2 rounded-full ${tutup ? 'bg-red-400' : 'bg-emas'}`} />
              </span>
              {tutup ? 'PO batch ini sudah ditutup' : `PO dibuka sekarang · ditutup ${PO_TUTUP_TEKS}`}
            </span>

            <h1 className="mt-5 text-4xl font-bold leading-[1.1] sm:text-5xl lg:text-6xl">
              Oleh-Oleh Asli dari <span className="teks-emas">Uni Emirat Arab</span>{' '}
              <BenderaUAE className="ml-1 h-7 w-12 align-middle sm:h-9 sm:w-[60px]" />
            </h1>
            <p className="mt-5 max-w-lg text-base leading-relaxed text-white/70 sm:text-lg">
              <b className="text-white">STARJASTIP</b> membawakan kurma premium, coklat kunafa Dubai, parfum Arab, dan
              suvenir khas UAE langsung ke rumahmu — <span className="text-emas-terang">tanpa ongkir internasional.</span>
            </p>

            {!tutup && (
              <div className="mt-8">
                <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-white/50">PO ditutup dalam</p>
                <div className="flex gap-2 sm:gap-3">
                  <KotakWaktu angka={hari} label="Hari" />
                  <KotakWaktu angka={jam} label="Jam" />
                  <KotakWaktu angka={menit} label="Menit" />
                  <KotakWaktu angka={detik} label="Detik" />
                </div>
              </div>
            )}

            <div className="mt-9 flex flex-wrap gap-3">
              <Link to="/katalog" className="btn-emas px-7 text-base">
                Lihat Katalog
                <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor" aria-hidden>
                  <path d="M10.3 3.3a1 1 0 011.4 0l6 6a1 1 0 010 1.4l-6 6a1 1 0 01-1.4-1.4L14.6 11H3a1 1 0 110-2h11.6l-4.3-4.3a1 1 0 010-1.4z" />
                </svg>
              </Link>
              <a href="#cara-pesan" className="btn-kaca px-6 text-base">
                Cara Pesan
              </a>
            </div>
          </div>

          {/* Ilustrasi: lengkungan khas Timur Tengah */}
          <div className="relative mx-auto hidden h-[420px] w-[340px] lg:block">
            <div className="absolute inset-x-8 bottom-0 top-0 rounded-t-full border-2 border-emas/50 bg-gradient-to-b from-white/10 to-white/[0.02] p-3 backdrop-blur-sm">
              <div className="flex h-full w-full items-center justify-center rounded-t-full border border-emas/25 bg-gradient-to-b from-navy/40 to-navy-deeper/60">
                <div className="text-center">
                  <p className="text-8xl drop-shadow-xl">🕌</p>
                  <p className="mt-4 font-judul text-2xl font-bold text-emas-terang">Dubai · Abu Dhabi</p>
                  <p className="mt-1 text-xs uppercase tracking-[0.3em] text-white/50">Langsung ke Indonesia</p>
                </div>
              </div>
            </div>
            {SOROTAN.map((s) => (
              <div
                key={s.teks}
                className={`absolute ${s.posisi} ${s.anim} flex items-center gap-2 rounded-2xl bg-white px-3.5 py-2.5 text-sm font-semibold text-navy shadow-angkat`}
              >
                <span className="text-2xl">{s.emoji}</span>
                {s.teks}
              </div>
            ))}
          </div>
        </div>
        <Siluet />
      </section>

      {/* ================= KEUNGGULAN ================= */}
      <section className="wadah relative z-10 -mt-10 sm:-mt-14">
        <div className="grid gap-4 sm:grid-cols-3">
          {KEUNGGULAN.map((k) => (
            <div key={k.judul} className="kartu group p-6 transition hover:-translate-y-1 hover:shadow-angkat">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-navy to-navy-deeper text-2xl shadow-lg ring-2 ring-emas/30 transition group-hover:rotate-6">
                {k.ikon}
              </div>
              <h3 className="mt-4 font-sans text-lg font-bold text-navy">{k.judul}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-gray-600">{k.teks}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ================= KATEGORI ================= */}
      <section className="wadah py-16">
        <div className="text-center">
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-emas-dark">Jelajahi</p>
          <h2 className="mt-2 text-3xl font-bold text-navy sm:text-4xl">Kategori Oleh-Oleh</h2>
          <div className="garis-emas mx-auto mt-4" />
        </div>
        <div className="mt-10 grid grid-cols-3 gap-3 sm:grid-cols-6 sm:gap-4">
          {KATEGORI.map((k) => (
            <Link
              key={k}
              to={`/katalog?kategori=${encodeURIComponent(k)}`}
              className="kartu group flex flex-col items-center gap-3 px-2 py-5 transition hover:-translate-y-1 hover:shadow-angkat hover:ring-emas/40"
            >
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-navy-soft text-3xl ring-1 ring-navy/10 transition group-hover:scale-110 group-hover:bg-emas-light">
                {EMOJI_KATEGORI[k]}
              </span>
              <span className="text-sm font-semibold text-navy">{k}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* ================= CARA PESAN ================= */}
      <section id="cara-pesan" className="relative scroll-mt-28 overflow-hidden bg-white py-16">
        <div className="pola-arab-gelap pointer-events-none absolute inset-0 opacity-[0.04]" />
        <div className="wadah relative">
          <div className="text-center">
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-emas-dark">Mudah & Cepat</p>
            <h2 className="mt-2 text-3xl font-bold text-navy sm:text-4xl">Cara Pesan</h2>
            <div className="garis-emas mx-auto mt-4" />
          </div>
          <div className="relative mt-12 grid gap-8 sm:grid-cols-3">
            <div className="absolute left-[16%] right-[16%] top-8 hidden border-t-2 border-dashed border-emas/50 sm:block" />
            {LANGKAH.map((l) => (
              <div key={l.no} className="relative flex gap-4 sm:flex-col sm:items-center sm:text-center">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-navy to-navy-deeper font-judul text-xl font-bold text-emas-terang shadow-lg ring-4 ring-white">
                  {l.no}
                </div>
                <div>
                  <h3 className="font-sans text-lg font-bold text-navy">{l.judul}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-gray-600">{l.teks}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ================= CTA ================= */}
      <section className="wadah pt-16">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-navy via-navy-dark to-navy-deeper px-6 py-12 text-center text-white shadow-angkat sm:px-12">
          <div className="pola-arab pointer-events-none absolute inset-0 opacity-[0.08]" />
          <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-emas/25 blur-3xl" />
          <div className="relative">
            <h2 className="text-3xl font-bold sm:text-4xl">
              Jangan sampai <span className="teks-emas">kehabisan!</span>
            </h2>
            <p className="mx-auto mt-3 max-w-md text-white/70">
              Kuota bagasi terbatas. Amankan oleh-oleh favoritmu sebelum PO ditutup {PO_TUTUP_TEKS}.
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Link to="/katalog" className="btn-emas px-7 text-base">
                Belanja Sekarang
              </Link>
              <a href={linkWaAdmin()} target="_blank" rel="noreferrer" className="btn-kaca px-6 text-base">
                💬 Tanya via WA
              </a>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
