import { forwardRef, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { EMOJI_KATEGORI, PO_TUTUP, PO_TUTUP_TEKS } from '../config/toko';
import { formatRupiah, hitungHargaJual } from '../lib/harga';
import { gambarMaskot, type PoseMaskot } from '../lib/maskot';
import type { GayaPoster, KuponStory, Produk, SlideDesain, TemaWarna } from '../lib/types';

// Ukuran asli IG Story. Pratinjau diperkecil dengan transform: scale().
export const LEBAR_STORY = 1080;
export const TINGGI_STORY = 1920;

type Hias = 'kota' | 'gurun' | 'pola' | 'bintang';
interface Tema {
  latar: string;
  teks: string;
  aksen: string;
  redup: string;
  kartu: string;
  gelap: boolean; // latar gelap → aksen emas, tombol terang
  logo2: string; // warna "JASTIP" di logo
  takik: string; // warna lubang tiket kupon (≈ warna latar)
  hias: Hias;
}

export const TEMA: Record<TemaWarna, Tema> = {
  navy: {
    latar: 'linear-gradient(160deg,#081530 0%,#0E2147 45%,#16305C 100%)',
    teks: '#FFFFFF',
    aksen: '#F1D27A',
    redup: 'rgba(255,255,255,0.72)',
    kartu: 'rgba(255,255,255,0.08)',
    gelap: true,
    logo2: '#D4A93A',
    takik: '#102449',
    hias: 'kota',
  },
  malam: {
    latar: 'radial-gradient(circle at 72% 18%,#2B3F86 0%,#0C1436 52%,#050818 100%)',
    teks: '#FFFFFF',
    aksen: '#F1D27A',
    redup: 'rgba(255,255,255,0.75)',
    kartu: 'rgba(255,255,255,0.09)',
    gelap: true,
    logo2: '#F1D27A',
    takik: '#0C1436',
    hias: 'bintang',
  },
  emas: {
    latar: 'linear-gradient(160deg,#F1D27A 0%,#D4A93A 55%,#A9831F 100%)',
    teks: '#081530',
    aksen: '#081530',
    redup: 'rgba(8,21,48,0.75)',
    kartu: 'rgba(255,255,255,0.35)',
    gelap: false,
    logo2: '#FFFFFF',
    takik: '#D4A93A',
    hias: 'pola',
  },
  krem: {
    latar: 'linear-gradient(160deg,#FFFFFF 0%,#FBF3DC 60%,#F4E4B5 100%)',
    teks: '#081530',
    aksen: '#A9831F',
    redup: 'rgba(8,21,48,0.7)',
    kartu: 'rgba(22,48,92,0.06)',
    gelap: false,
    logo2: '#D4A93A',
    takik: '#F8EDCD',
    hias: 'pola',
  },
  gurun: {
    latar: 'linear-gradient(175deg,#FFF1D6 0%,#F8C98A 45%,#E58F4F 80%,#B5562B 100%)',
    teks: '#3B1A0A',
    aksen: '#8A2E0B',
    redup: 'rgba(59,26,10,0.75)',
    kartu: 'rgba(255,255,255,0.42)',
    gelap: false,
    logo2: '#8A2E0B',
    takik: '#F3B474',
    hias: 'gurun',
  },
  pistachio: {
    latar: 'linear-gradient(160deg,#F4F8EA 0%,#CFE3A8 50%,#86AE4C 100%)',
    teks: '#17301A',
    aksen: '#3E6A12',
    redup: 'rgba(23,48,26,0.75)',
    kartu: 'rgba(255,255,255,0.5)',
    gelap: false,
    logo2: '#3E6A12',
    takik: '#C2DB98',
    hias: 'pola',
  },
};

const judulStyle = (warna: string, ukuran = 96): CSSProperties => ({
  fontFamily: '"Playfair Display", serif',
  fontWeight: 700,
  fontSize: ukuran,
  lineHeight: 1.12,
  color: warna,
  margin: 0,
});

function FotoProduk({ p, ukuran, radius = 48 }: { p: Produk; ukuran: number; radius?: number }) {
  const gaya: CSSProperties = { width: ukuran, height: ukuran, borderRadius: radius, objectFit: 'cover', display: 'block', background: '#FFFFFF' };
  if (p.gambar_url) return <img src={p.gambar_url} crossOrigin="anonymous" alt={p.nama} style={gaya} />;
  return (
    <div
      style={{
        ...gaya,
        background: 'linear-gradient(135deg,#FBF3DC,#F1D27A)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: ukuran * 0.42,
      }}
    >
      {EMOJI_KATEGORI[p.kategori] ?? '🎁'}
    </div>
  );
}

const hargaRp = (p: Produk) => formatRupiah(hitungHargaJual(p.harga_aed));

function Harga({ p, t }: { p: Produk; t: Tema }) {
  return (
    <span
      style={{
        display: 'inline-block',
        background: t.gelap ? '#F1D27A' : '#081530',
        color: t.gelap ? '#081530' : '#FFFFFF',
        borderRadius: 999,
        padding: '14px 36px',
        fontSize: 52,
        fontWeight: 800,
      }}
    >
      {hargaRp(p)}
    </span>
  );
}

/** Kotak kupon kode referal (bentuk tiket). Kode & persen dari database. */
function Kupon({ k, t, kecil = false }: { k: KuponStory; t: Tema; kecil?: boolean }) {
  const latar = t.gelap ? 'linear-gradient(135deg,#F1D27A,#D4A93A)' : 'linear-gradient(135deg,#0E2147,#16305C)';
  const teks = t.gelap ? '#081530' : '#FFFFFF';
  const aksen = t.gelap ? '#081530' : '#F1D27A';
  return (
    <div
      style={{
        position: 'relative',
        boxSizing: 'border-box',
        width: '100%',
        background: latar,
        borderRadius: 40,
        padding: kecil ? '26px 40px' : '36px 48px',
        boxShadow: '0 18px 40px rgba(0,0,0,0.25)',
        textAlign: 'center',
      }}
    >
      {/* takik tiket di kiri & kanan */}
      <span style={{ position: 'absolute', left: -28, top: '50%', marginTop: -28, width: 56, height: 56, borderRadius: '50%', background: t.takik }} />
      <span style={{ position: 'absolute', right: -28, top: '50%', marginTop: -28, width: 56, height: 56, borderRadius: '50%', background: t.takik }} />
      <div style={{ border: `4px dashed ${aksen}`, borderRadius: 28, padding: kecil ? '16px 20px' : '22px 24px', opacity: 0.95 }}>
        <p style={{ fontSize: kecil ? 30 : 34, fontWeight: 800, letterSpacing: 8, color: teks, margin: 0 }}>🎟️ PAKAI KODE</p>
        <p
          style={{
            fontFamily: '"Playfair Display", serif',
            fontSize: k.kode.length > 10 ? (kecil ? 84 : 96) : kecil ? 96 : 112,
            fontWeight: 800,
            letterSpacing: 4,
            color: teks,
            margin: '6px 0',
            lineHeight: 1.1,
          }}
        >
          {k.kode}
        </p>
        <p style={{ fontSize: kecil ? 36 : 42, fontWeight: 800, color: teks, margin: 0 }}>
          HEMAT {k.diskon_persen}% <span style={{ fontWeight: 600, fontSize: kecil ? 28 : 32 }}>saat checkout</span>
        </p>
      </div>
    </div>
  );
}

// ---------- hiasan latar (SVG, tidak menutupi isi) ----------
function Hiasan({ t }: { t: Tema }) {
  const warna = t.gelap ? 'rgba(241,210,122,0.16)' : 'rgba(8,21,48,0.08)';
  if (t.hias === 'kota' || t.hias === 'bintang') {
    // Siluet kota Dubai (Burj Khalifa di tengah) di bagian bawah + bintang kecil.
    return (
      <svg width={1080} height={1920} style={{ position: 'absolute', inset: 0 }} aria-hidden>
        {t.hias === 'bintang' &&
          Array.from({ length: 46 }, (_, i) => (
            <circle key={i} cx={(i * 263) % 1080} cy={(i * 457) % 1300} r={1.5 + (i % 3)} fill="rgba(255,255,255,0.55)" />
          ))}
        <g fill={warna} transform="translate(0,1500)">
          <rect x={40} y={210} width={90} height={210} />
          <rect x={150} y={150} width={70} height={270} />
          <rect x={240} y={240} width={110} height={180} />
          <path d="M520 420 L520 120 L532 120 L532 40 L540 -60 L548 40 L548 120 L560 120 L560 420 Z" />
          <rect x={470} y={250} width={40} height={170} />
          <rect x={570} y={230} width={46} height={190} />
          <path d="M700 420 L700 170 Q735 120 770 170 L770 420 Z" />
          <rect x={800} y={200} width={80} height={220} />
          <rect x={900} y={260} width={130} height={160} />
          <path d="M360 420 L360 210 L420 160 L420 420 Z" />
        </g>
      </svg>
    );
  }
  if (t.hias === 'gurun') {
    return (
      <svg width={1080} height={1920} style={{ position: 'absolute', inset: 0 }} aria-hidden>
        <circle cx={820} cy={420} r={150} fill="rgba(255,255,255,0.35)" />
        <path d="M0 1640 Q270 1540 540 1620 T1080 1600 L1080 1920 L0 1920 Z" fill="rgba(138,46,11,0.16)" />
        <path d="M0 1730 Q300 1650 620 1720 T1080 1700 L1080 1920 L0 1920 Z" fill="rgba(138,46,11,0.22)" />
      </svg>
    );
  }
  // pola: bintang segi-8 khas Arab di pojok kanan atas & kiri bawah
  const bintang8 = (cx: number, cy: number, r: number, k: string | number) => (
    <g key={k} transform={`translate(${cx},${cy})`} fill="none" stroke={warna} strokeWidth={4}>
      <rect x={-r} y={-r} width={r * 2} height={r * 2} />
      <rect x={-r} y={-r} width={r * 2} height={r * 2} transform="rotate(45)" />
      <circle r={r * 0.45} />
    </g>
  );
  return (
    <svg width={1080} height={1920} style={{ position: 'absolute', inset: 0 }} aria-hidden>
      {[0, 1, 2].flatMap((i) => [bintang8(930 - i * 170, 120 + i * 60, 70, `a${i}`), bintang8(150 + i * 170, 1800 - i * 60, 70, `b${i}`)])}
    </svg>
  );
}

// ---------- maskot "Kak Star" (digambar di canvas, ikut terunduh sebagai PNG) ----------
function MaskotKanvas({ tinggi, pose, cermin = false }: { tinggi: number; pose: PoseMaskot; cermin?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const w = Math.round(tinggi * 0.95);
  const h = Math.round(tinggi * 1.2);
  useEffect(() => {
    const c = ref.current?.getContext('2d');
    if (!c) return;
    c.clearRect(0, 0, w, h);
    gambarMaskot(c, { x: w / 2, y: h - 10, tinggi: tinggi * 0.92, pose, t: 0.35, cermin, bicara: false });
  }, [w, h, tinggi, pose, cermin]);
  return <canvas ref={ref} width={w} height={h} style={{ width: w, height: h, display: 'block' }} />;
}

/** Isi slide diperkecil otomatis bila terlalu tinggi, agar tidak pernah terpotong. */
function PasMuat({ children }: { children: ReactNode }) {
  const luar = useRef<HTMLDivElement>(null);
  const dalam = useRef<HTMLDivElement>(null);
  const [skala, setSkala] = useState(1);
  useLayoutEffect(() => {
    const ukur = () => {
      if (!luar.current || !dalam.current) return;
      const tersedia = luar.current.clientHeight - 20;
      const perlu = dalam.current.scrollHeight;
      setSkala(perlu > tersedia ? Math.max(0.6, tersedia / perlu) : 1);
    };
    ukur();
    document.fonts?.ready.then(ukur).catch(() => undefined);
    const imgs = dalam.current?.querySelectorAll('img') ?? [];
    imgs.forEach((i) => i.addEventListener('load', ukur));
    return () => imgs.forEach((i) => i.removeEventListener('load', ukur));
  });
  return (
    <div ref={luar} style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
      <div
        ref={dalam}
        style={{
          position: 'absolute',
          left: 90,
          right: 90,
          top: '50%',
          transform: `translateY(-50%) scale(${skala})`,
          transformOrigin: 'center center',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
        }}
      >
        {children}
      </div>
    </div>
  );
}

/** Sisa hari sampai PO ditutup, dihitung dari tanggal tayang. */
function sisaHari(tanggal: string) {
  const tayang = new Date(`${tanggal}T12:00:00+07:00`).getTime();
  return Math.max(0, Math.ceil((PO_TUTUP.getTime() - tayang) / 864e5));
}

const KEUNGGULAN = ['✈️ Tanpa ongkir', '✅ Asli dari UAE', '📱 Bayar QRIS'];

function Pita({ t, teks }: { t: Tema; teks: string }) {
  return (
    <span
      style={{
        background: t.aksen,
        color: t.gelap ? '#081530' : '#FFFFFF',
        borderRadius: 999,
        padding: '12px 36px',
        fontSize: 32,
        fontWeight: 800,
        letterSpacing: 2,
      }}
    >
      {teks}
    </span>
  );
}

function TombolLink({ t, teksLink, domain }: { t: Tema; teksLink: string; domain: string }) {
  return (
    <>
      <div style={{ marginTop: 18, border: `5px dashed ${t.aksen}`, borderRadius: 999, padding: '16px 44px', fontSize: 36, fontWeight: 800, color: t.aksen }}>
        🔗 {teksLink || 'PESAN DI SINI'}
      </div>
      <p style={{ fontSize: 28, color: t.redup, marginTop: 12 }}>{domain}</p>
    </>
  );
}

// ---------- 3 gaya poster ----------
function Poster({ gaya, slide, produk, t, kupon, teksLink, domain }: { gaya: GayaPoster; slide: SlideDesain; produk: Produk[]; t: Tema; kupon?: KuponStory | null; teksLink: string; domain: string }) {
  const pita = <Pita t={t} teks={`PRE-ORDER DIBUKA · tutup ${PO_TUTUP_TEKS}`} />;
  const langkah = (
    <p style={{ fontSize: 30, fontWeight: 600, color: t.redup, marginTop: 24 }}>
      Pilih produk → Checkout{kupon ? ' + kode' : ''} → Bayar QRIS
    </p>
  );
  const kotakKupon = kupon && (
    <div style={{ marginTop: 30, width: '92%' }}>
      <Kupon k={kupon} t={t} kecil />
    </div>
  );

  if (gaya === 'sorotan') {
    // Satu produk jadi bintang utama (foto besar + stiker harga miring), sisanya baris kecil.
    const [utama, ...lain] = produk;
    return (
      <>
        {pita}
        <h2 style={{ ...judulStyle(t.teks, slide.judul.length > 26 ? 66 : 80), marginTop: 24 }}>{slide.judul}</h2>
        {utama && (
          <div style={{ position: 'relative', marginTop: 30 }}>
            <div style={{ transform: 'rotate(-3deg)', borderRadius: 56, boxShadow: '0 30px 60px rgba(0,0,0,0.3)', border: '10px solid #FFFFFF', overflow: 'hidden' }}>
              <FotoProduk p={utama} ukuran={460} radius={44} />
            </div>
            <div
              style={{
                position: 'absolute',
                right: -90,
                top: -24,
                transform: 'rotate(8deg)',
                background: t.gelap ? '#F1D27A' : '#081530',
                color: t.gelap ? '#081530' : '#FFFFFF',
                borderRadius: 28,
                padding: '14px 26px',
                fontWeight: 800,
                fontSize: 44,
                boxShadow: '0 12px 24px rgba(0,0,0,0.25)',
              }}
            >
              {hargaRp(utama)}
            </div>
            <p style={{ fontSize: 30, fontWeight: 700, color: t.teks, marginTop: 30, maxWidth: 620 }}>{utama.nama}</p>
          </div>
        )}
        {lain.length > 0 && (
          <div style={{ marginTop: 22, display: 'flex', gap: 20, justifyContent: 'center' }}>
            {lain.slice(0, 3).map((p) => (
              <div key={p.id} style={{ background: t.kartu, borderRadius: 28, padding: 12, width: 230 }}>
                <FotoProduk p={p} ukuran={110} radius={22} />
                <p style={{ fontSize: 30, fontWeight: 800, color: t.aksen, margin: '8px 0 0' }}>{hargaRp(p)}</p>
              </div>
            ))}
          </div>
        )}
        <p style={{ fontSize: 30, fontWeight: 700, color: t.teks, marginTop: 22 }}>{KEUNGGULAN.join('  ·  ')}</p>
        {kotakKupon}
        <TombolLink t={t} teksLink={teksLink} domain={domain} />
      </>
    );
  }

  if (gaya === 'majalah') {
    // Judul besar rata kiri + daftar produk bergaris seperti menu.
    return (
      <div style={{ width: '100%', textAlign: 'left', display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
        {pita}
        <h2 style={{ ...judulStyle(t.teks, slide.judul.length > 24 ? 76 : 92), marginTop: 26 }}>{slide.judul}</h2>
        <div style={{ width: 160, height: 10, background: t.aksen, borderRadius: 6, marginTop: 18 }} />
        {slide.isi && <p style={{ fontSize: 34, lineHeight: 1.3, color: t.redup, marginTop: 16 }}>{slide.isi}</p>}
        <div style={{ marginTop: 26, width: '100%', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {produk.slice(0, 4).map((p, i) => (
            <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 22, borderBottom: `3px dotted ${t.redup}`, paddingBottom: 14 }}>
              <span style={{ ...judulStyle(t.aksen, 54), width: 56 }}>{String(i + 1).padStart(2, '0')}</span>
              <FotoProduk p={p} ukuran={112} radius={26} />
              <p style={{ flex: 1, fontSize: 30, fontWeight: 700, color: t.teks, margin: 0, lineHeight: 1.2 }}>{p.nama}</p>
              <p style={{ fontSize: 36, fontWeight: 800, color: t.aksen, margin: 0, whiteSpace: 'nowrap' }}>{hargaRp(p)}</p>
            </div>
          ))}
        </div>
        <p style={{ fontSize: 30, fontWeight: 700, color: t.teks, marginTop: 20 }}>{KEUNGGULAN.join('  ·  ')}</p>
        <div style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          {kotakKupon}
          <TombolLink t={t} teksLink={teksLink} domain={domain} />
        </div>
      </div>
    );
  }

  // klasik: grid 2 kolom
  return (
    <>
      {pita}
      <h2 style={{ ...judulStyle(t.teks, slide.judul.length > 28 ? 64 : 76), marginTop: 26 }}>{slide.judul}</h2>
      {slide.isi && <p style={{ fontSize: 32, lineHeight: 1.3, color: t.redup, marginTop: 12 }}>{slide.isi}</p>}
      <div style={{ marginTop: 28, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 22, width: '100%' }}>
        {produk.slice(0, 4).map((p) => (
          <div
            key={p.id}
            style={{ boxSizing: 'border-box', width: 430, background: t.kartu, borderRadius: 36, padding: 16, display: 'flex', alignItems: 'center', gap: 18, textAlign: 'left' }}
          >
            <FotoProduk p={p} ukuran={130} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ fontSize: 27, fontWeight: 700, color: t.teks, lineHeight: 1.2, margin: 0, maxHeight: 98, overflow: 'hidden' }}>{p.nama}</p>
              <p style={{ fontSize: 34, fontWeight: 800, color: t.aksen, margin: '8px 0 0' }}>{hargaRp(p)}</p>
            </div>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 24, display: 'flex', justifyContent: 'center', gap: 16, flexWrap: 'wrap' }}>
        {KEUNGGULAN.map((x) => (
          <span key={x} style={{ background: t.kartu, color: t.teks, borderRadius: 999, padding: '12px 26px', fontSize: 29, fontWeight: 700 }}>
            {x}
          </span>
        ))}
      </div>
      {kotakKupon}
      {langkah}
      <TombolLink t={t} teksLink={teksLink} domain={domain} />
    </>
  );
}

interface Props {
  slide: SlideDesain;
  produk: Produk[]; // produk yang dirujuk slide ini
  tanggal: string;
  teksLink: string;
  domain: string;
  /** Kode referal yang dipromosikan (opsional). */
  kupon?: KuponStory | null;
  /** Tampilkan maskot "Kak Star" (default ya). */
  maskot?: boolean;
}

/** Satu slide IG Story (1080×1920). Harga & foto selalu dari data website, bukan dari AI. */
const StorySlide = forwardRef<HTMLDivElement, Props>(function StorySlide({ slide, produk, tanggal, teksLink, domain, kupon, maskot = true }, ref) {
  const t = TEMA[slide.tema_warna] ?? TEMA.navy;
  const p0 = produk[0];

  let isi: ReactNode;
  // Posisi maskot berbeda per tata letak agar tidak menutupi isi.
  let posMaskot: { pose: PoseMaskot; tinggi: number; kiri?: number; kanan?: number; bawah: number; cermin?: boolean } | null = null;
  switch (slide.tata_letak) {
    case 'produk':
      isi = (
        <>
          {p0 && <FotoProduk p={p0} ukuran={720} />}
          <h2 style={{ ...judulStyle(t.teks, 80), marginTop: 56 }}>{slide.judul}</h2>
          {slide.isi && <p style={{ fontSize: 44, lineHeight: 1.35, color: t.redup, marginTop: 24 }}>{slide.isi}</p>}
          {p0 && (
            <div style={{ marginTop: 40 }}>
              <Harga p={p0} t={t} />
              <p style={{ fontSize: 30, color: t.redup, marginTop: 16 }}>sudah termasuk jastip · {p0.nama}</p>
            </div>
          )}
        </>
      );
      posMaskot = { pose: 'tunjuk', tinggi: 260, kiri: 20, bawah: 285 };
      break;
    case 'daftar':
      isi = (
        <>
          <h2 style={judulStyle(t.teks, 84)}>{slide.judul}</h2>
          {slide.isi && <p style={{ fontSize: 42, lineHeight: 1.35, color: t.redup, marginTop: 20 }}>{slide.isi}</p>}
          <div style={{ marginTop: 56, display: 'flex', flexDirection: 'column', gap: 32, width: '100%' }}>
            {produk.map((p) => (
              <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 36, background: t.kartu, borderRadius: 48, padding: 28, textAlign: 'left' }}>
                <FotoProduk p={p} ukuran={260} />
                <div style={{ flex: 1 }}>
                  <p style={{ fontSize: 44, fontWeight: 700, color: t.teks, lineHeight: 1.2, margin: 0 }}>{p.nama}</p>
                  <p style={{ fontSize: 48, fontWeight: 800, color: t.aksen, marginTop: 14 }}>{hargaRp(p)}</p>
                </div>
              </div>
            ))}
          </div>
        </>
      );
      break;
    case 'hitung_mundur': {
      const n = sisaHari(tanggal);
      isi = (
        <>
          <p style={{ fontSize: 48, fontWeight: 700, letterSpacing: 6, color: t.aksen, textTransform: 'uppercase' }}>PO ditutup dalam</p>
          <p style={{ ...judulStyle(t.teks, 360), lineHeight: 1, marginTop: 24 }}>{n}</p>
          <p style={{ fontSize: 72, fontWeight: 800, color: t.teks }}>HARI LAGI</p>
          <h2 style={{ ...judulStyle(t.teks, 76), marginTop: 72 }}>{slide.judul}</h2>
          {slide.isi && <p style={{ fontSize: 44, lineHeight: 1.35, color: t.redup, marginTop: 24 }}>{slide.isi}</p>}
        </>
      );
      posMaskot = { pose: 'tunjuk', tinggi: 280, kanan: 20, bawah: 285, cermin: true };
      break;
    }
    case 'ajakan':
      isi = (
        <>
          <p style={{ fontSize: 200, margin: 0 }}>{slide.emoji || '🛍️'}</p>
          <h2 style={{ ...judulStyle(t.teks, 96), marginTop: 40 }}>{slide.judul}</h2>
          {slide.isi && <p style={{ fontSize: 46, lineHeight: 1.35, color: t.redup, marginTop: 28 }}>{slide.isi}</p>}
          {/* Posisi untuk stiker link IG */}
          <div style={{ marginTop: 80, border: `6px dashed ${t.aksen}`, borderRadius: 40, padding: '36px 56px', fontSize: 46, fontWeight: 800, color: t.aksen }}>
            🔗 {teksLink || 'PESAN DI SINI'}
          </div>
          <p style={{ fontSize: 34, color: t.redup, marginTop: 24 }}>{domain}</p>
          {kupon && (
            <div style={{ marginTop: 56, width: '100%' }}>
              <Kupon k={kupon} t={t} kecil />
            </div>
          )}
        </>
      );
      posMaskot = { pose: 'sorak', tinggi: 260, kiri: 20, bawah: 285 };
      break;
    case 'poster':
      // Satu poster berisi semua info penting. Teks AI hanya judul & isi; sisanya dari data website.
      isi = <Poster gaya={slide.gaya ?? 'klasik'} slide={slide} produk={produk} t={t} kupon={kupon} teksLink={teksLink} domain={domain} />;
      posMaskot = { pose: 'lambai', tinggi: 230, kiri: 10, bawah: 285 };
      break;
    default: // sampul
      isi = (
        <>
          {slide.badge && <Pita t={t} teks={slide.badge} />}
          <p style={{ fontSize: 220, margin: '48px 0 0' }}>{slide.emoji || '✨'}</p>
          <h2 style={{ ...judulStyle(t.teks, 112), marginTop: 40 }}>{slide.judul}</h2>
          {slide.isi && <p style={{ fontSize: 48, lineHeight: 1.35, color: t.redup, marginTop: 36 }}>{slide.isi}</p>}
        </>
      );
      posMaskot = { pose: 'lambai', tinggi: 330, kanan: 30, bawah: 285, cermin: true };
  }

  return (
    <div
      ref={ref}
      style={{
        width: LEBAR_STORY,
        height: TINGGI_STORY,
        background: t.latar,
        position: 'relative',
        overflow: 'hidden',
        fontFamily: 'Inter, system-ui, sans-serif',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Ornamen cahaya emas + hiasan sesuai tema */}
      <div
        style={{
          position: 'absolute',
          right: -220,
          top: -220,
          width: 640,
          height: 640,
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(241,210,122,0.35) 0%, rgba(241,210,122,0) 70%)',
        }}
      />
      <Hiasan t={t} />

      {/* Header logo — area atas aman dari UI Instagram */}
      <div style={{ padding: '170px 90px 0', display: 'flex', alignItems: 'center', gap: 18, position: 'relative' }}>
        <span style={{ fontSize: 52, color: '#D4A93A' }}>★</span>
        <span style={{ ...judulStyle(t.teks, 52), letterSpacing: 2 }}>
          STAR<span style={{ color: t.logo2 }}>JASTIP</span>
        </span>
      </div>

      <PasMuat>{isi}</PasMuat>

      {maskot && posMaskot && (
        <div style={{ position: 'absolute', left: posMaskot.kiri, right: posMaskot.kanan, bottom: posMaskot.bawah }}>
          <MaskotKanvas tinggi={posMaskot.tinggi} pose={posMaskot.pose} cermin={posMaskot.cermin} />
        </div>
      )}

      {/* Footer — area bawah dikosongkan untuk kolom balas Instagram */}
      <div style={{ padding: '0 90px 230px', textAlign: 'center', position: 'relative' }}>
        <p style={{ fontSize: 32, fontWeight: 600, color: t.redup, margin: 0 }}>Oleh-oleh asli UAE · Tanpa ongkir internasional ✈️</p>
      </div>
    </div>
  );
});

export default StorySlide;
