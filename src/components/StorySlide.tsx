import { forwardRef, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { EMOJI_KATEGORI, PO_TUTUP, PO_TUTUP_TEKS } from '../config/toko';
import { formatRupiah, hitungHargaJual } from '../lib/harga';
import { gambarMaskot, type PoseMaskot } from '../lib/maskot';
import type { GayaPoster, KuponStory, Produk, SlideDesain, TemaWarna } from '../lib/types';

// Ukuran asli IG Story. Pratinjau diperkecil dengan transform: scale().
export const LEBAR_STORY = 1080;
export const TINGGI_STORY = 1920;

type Hias = 'kota' | 'gurun' | 'pola' | 'bintang' | 'tetes' | 'bokeh' | 'konfeti';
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
  cokelat: {
    latar: 'linear-gradient(165deg,#5B3A1E 0%,#3B2212 55%,#1E0F07 100%)',
    teks: '#FFF4E0',
    aksen: '#F1D27A',
    redup: 'rgba(255,244,224,0.78)',
    kartu: 'rgba(255,255,255,0.10)',
    gelap: true,
    logo2: '#F1D27A',
    takik: '#3B2212',
    hias: 'tetes',
  },
  ungu: {
    latar: 'radial-gradient(circle at 30% 20%,#7B3FB0 0%,#2E1350 55%,#12061F 100%)',
    teks: '#FFFFFF',
    aksen: '#F9C74F',
    redup: 'rgba(255,255,255,0.78)',
    kartu: 'rgba(255,255,255,0.10)',
    gelap: true,
    logo2: '#F9C74F',
    takik: '#2E1350',
    hias: 'bokeh',
  },
  merah: {
    latar: 'linear-gradient(160deg,#F05454 0%,#C81D25 50%,#7A0C14 100%)',
    teks: '#FFFFFF',
    aksen: '#FFD166',
    redup: 'rgba(255,255,255,0.82)',
    kartu: 'rgba(255,255,255,0.14)',
    gelap: true,
    logo2: '#FFD166',
    takik: '#C81D25',
    hias: 'konfeti',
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
  if (t.hias === 'tetes') {
    // lelehan cokelat dari atas + garis emas + remah pistachio
    const tetes = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ x: 40 + i * 140, p: 70 + ((i * 53) % 90) }));
    return (
      <svg width={1080} height={1920} style={{ position: 'absolute', inset: 0 }} aria-hidden>
        <path
          d={`M0 0 L1080 0 L1080 40 ${tetes
            .slice()
            .reverse()
            .map((d) => `L${d.x + 40} 40 L${d.x + 40} ${d.p} Q${d.x} ${d.p + 50} ${d.x - 40} ${d.p} L${d.x - 40} 40`)
            .join(' ')} L0 40 Z`}
          fill="#24130A"
          opacity={0.85}
        />
        <rect x={0} y={1880} width={1080} height={6} fill="rgba(241,210,122,0.5)" />
        {Array.from({ length: 22 }, (_, i) => (
          <ellipse key={i} cx={(i * 337) % 1080} cy={300 + ((i * 521) % 1500)} rx={12} ry={7} transform={`rotate(${i * 37} ${(i * 337) % 1080} ${300 + ((i * 521) % 1500)})`} fill="rgba(157,187,94,0.35)" />
        ))}
      </svg>
    );
  }
  if (t.hias === 'bokeh') {
    return (
      <svg width={1080} height={1920} style={{ position: 'absolute', inset: 0 }} aria-hidden>
        <defs>
          <radialGradient id="bk1">
            <stop offset="0%" stopColor="rgba(244,114,182,0.45)" />
            <stop offset="100%" stopColor="rgba(244,114,182,0)" />
          </radialGradient>
          <radialGradient id="bk2">
            <stop offset="0%" stopColor="rgba(249,199,79,0.40)" />
            <stop offset="100%" stopColor="rgba(249,199,79,0)" />
          </radialGradient>
        </defs>
        {Array.from({ length: 16 }, (_, i) => (
          <circle key={i} cx={(i * 293) % 1080} cy={(i * 611) % 1920} r={50 + (i % 4) * 35} fill={`url(#bk${(i % 2) + 1})`} />
        ))}
      </svg>
    );
  }
  if (t.hias === 'konfeti') {
    const warnaK = ['#FFD166', '#FFFFFF', '#06D6A0', '#F4A261'];
    return (
      <svg width={1080} height={1920} style={{ position: 'absolute', inset: 0 }} aria-hidden>
        <g transform="translate(540,760)" fill="rgba(255,255,255,0.07)">
          {Array.from({ length: 12 }, (_, i) => (
            <path key={i} d="M0 0 L-110 -1700 L110 -1700 Z" transform={`rotate(${i * 30})`} />
          ))}
        </g>
        {Array.from({ length: 44 }, (_, i) => (
          <rect key={i} x={(i * 149) % 1080} y={(i * 233) % 1920} width={20} height={11} rx={2} fill={warnaK[i % 4]} opacity={0.8} transform={`rotate(${i * 41} ${(i * 149) % 1080} ${(i * 233) % 1920})`} />
        ))}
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

  const tombolTerang = { bg: t.gelap ? '#F1D27A' : '#081530', fg: t.gelap ? '#081530' : '#FFFFFF' };

  if (gaya === 'hero') {
    // 1 produk jagoan: foto raksasa, lencana harga bintang, judul di kartu kaca yang menumpuk foto.
    const [utama, ...lain] = produk;
    return (
      <>
        <div style={{ marginBottom: 30 }}>{pita}</div>
        {utama && (
          <div style={{ position: 'relative', width: 900 }}>
            <div style={{ borderRadius: 64, overflow: 'hidden', boxShadow: '0 40px 80px rgba(0,0,0,0.45)', border: `8px solid ${t.aksen}` }}>
              <FotoProduk p={utama} ukuran={884} radius={0} />
            </div>
            {/* lencana harga bentuk bintang */}
            <div style={{ position: 'absolute', right: -40, top: -50, width: 300, height: 300, transform: 'rotate(10deg)' }}>
              <svg width={300} height={300} style={{ position: 'absolute', inset: 0 }} aria-hidden>
                <polygon
                  points={Array.from({ length: 32 }, (_, i) => {
                    const r = i % 2 ? 128 : 150;
                    const a = (i * Math.PI) / 16;
                    return `${150 + r * Math.cos(a)},${150 + r * Math.sin(a)}`;
                  }).join(' ')}
                  fill={tombolTerang.bg}
                  stroke="#FFFFFF"
                  strokeWidth={6}
                />
              </svg>
              <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: tombolTerang.fg }}>
                <span style={{ fontSize: 26, fontWeight: 700 }}>cuma</span>
                <span style={{ fontSize: hargaRp(utama).length > 10 ? 40 : 46, fontWeight: 900, lineHeight: 1.05 }}>{hargaRp(utama)}</span>
                <span style={{ fontSize: 20, fontWeight: 600 }}>tanpa ongkir</span>
              </div>
            </div>
            {/* kartu kaca menumpuk bagian bawah foto */}
            <div
              style={{
                position: 'relative',
                margin: '-150px 40px 0',
                background: t.gelap ? 'rgba(8,21,48,0.72)' : 'rgba(255,255,255,0.82)',
                backdropFilter: 'blur(12px)',
                borderRadius: 44,
                padding: '30px 36px',
                boxShadow: '0 20px 40px rgba(0,0,0,0.25)',
                border: `2px solid ${t.gelap ? 'rgba(255,255,255,0.18)' : 'rgba(8,21,48,0.08)'}`,
              }}
            >
              <h2 style={{ ...judulStyle(t.gelap ? '#FFFFFF' : '#081530', slide.judul.length > 26 ? 62 : 76) }}>{slide.judul}</h2>
              <p style={{ fontSize: 30, fontWeight: 700, color: t.gelap ? t.aksen : '#A9831F', margin: '12px 0 0' }}>{utama.nama}</p>
            </div>
          </div>
        )}
        {lain.length > 0 && (
          <div style={{ marginTop: 26, display: 'flex', gap: 16, alignItems: 'center' }}>
            <span style={{ fontSize: 28, fontWeight: 700, color: t.redup }}>+ juga ada</span>
            {lain.slice(0, 3).map((p) => (
              <div key={p.id} style={{ borderRadius: 999, overflow: 'hidden', border: `4px solid ${t.aksen}` }}>
                <FotoProduk p={p} ukuran={96} radius={999} />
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

  if (gaya === 'promo') {
    // Flyer promo: pita miring, judul KAPITAL tebal, foto dikipas, harga "mulai dari".
    const termurah = produk.length ? produk.reduce((a, b) => (hitungHargaJual(b.harga_aed) < hitungHargaJual(a.harga_aed) ? b : a)) : null;
    const kipas = produk.slice(0, 3);
    return (
      <>
        <div style={{ transform: 'rotate(-4deg)', background: tombolTerang.bg, color: tombolTerang.fg, padding: '14px 60px', fontSize: 40, fontWeight: 900, letterSpacing: 6, boxShadow: '0 12px 24px rgba(0,0,0,0.25)' }}>
          ⚡ {(slide.badge || 'PRE-ORDER DIBUKA').toUpperCase()} ⚡
        </div>
        <h2
          style={{
            fontFamily: 'Inter, sans-serif',
            fontWeight: 900,
            fontSize: slide.judul.length > 22 ? 84 : 104,
            lineHeight: 1.02,
            letterSpacing: -2,
            color: t.teks,
            textTransform: 'uppercase',
            textShadow: `6px 6px 0 ${t.gelap ? 'rgba(0,0,0,0.35)' : 'rgba(255,255,255,0.6)'}`,
            margin: '34px 0 0',
          }}
        >
          {slide.judul}
        </h2>
        <div style={{ position: 'relative', height: 520, width: 900, marginTop: 30 }}>
          {kipas.map((p, i) => {
            const n = kipas.length;
            const sudut = n === 1 ? 0 : -12 + (24 / (n - 1)) * i;
            const geser = n === 1 ? 0 : -230 + (460 / (n - 1)) * i;
            return (
              <div
                key={p.id}
                style={{
                  position: 'absolute',
                  left: 450 - 210 + geser,
                  top: Math.abs(sudut) * 3,
                  transform: `rotate(${sudut}deg)`,
                  zIndex: i === Math.floor(n / 2) ? 3 : 1,
                  borderRadius: 40,
                  overflow: 'hidden',
                  border: '8px solid #FFFFFF',
                  boxShadow: '0 24px 48px rgba(0,0,0,0.35)',
                }}
              >
                <FotoProduk p={p} ukuran={420} radius={0} />
              </div>
            );
          })}
        </div>
        {termurah && (
          <div style={{ marginTop: 10, display: 'flex', alignItems: 'baseline', gap: 18, justifyContent: 'center' }}>
            <span style={{ fontSize: 40, fontWeight: 800, color: t.redup }}>{produk.length > 1 ? 'mulai' : 'cuma'}</span>
            <span style={{ fontSize: 96, fontWeight: 900, color: t.aksen, letterSpacing: -2 }}>{hargaRp(termurah)}</span>
          </div>
        )}
        <p style={{ fontSize: 30, fontWeight: 700, color: t.teks, marginTop: 6 }}>✈️ Tanpa ongkir · PO tutup {PO_TUTUP_TEKS}</p>
        {slide.isi && <p style={{ fontSize: 32, lineHeight: 1.3, color: t.redup, marginTop: 6 }}>{slide.isi}</p>}
        {kotakKupon}
        <TombolLink t={t} teksLink={teksLink} domain={domain} />
      </>
    );
  }

  if (gaya === 'kolase') {
    // Scrapbook: foto polaroid berselotip ditempel acak + judul di pita.
    const posisi = [
      { x: 20, y: 20, r: -7 },
      { x: 470, y: 0, r: 6 },
      { x: 60, y: 400, r: 5 },
      { x: 480, y: 380, r: -5 },
    ];
    const foto = produk.slice(0, 4);
    const tinggiKolase = foto.length > 2 ? 800 : 440;
    return (
      <>
        <div style={{ background: t.aksen, color: t.gelap ? '#081530' : '#FFFFFF', padding: '18px 48px', borderRadius: 18, transform: 'rotate(-2deg)', boxShadow: '0 12px 24px rgba(0,0,0,0.2)' }}>
          <h2 style={{ ...judulStyle(t.gelap ? '#081530' : '#FFFFFF', slide.judul.length > 24 ? 60 : 72) }}>{slide.judul}</h2>
        </div>
        <div style={{ position: 'relative', width: 900, height: tinggiKolase, marginTop: 34 }}>
          {foto.map((p, i) => {
            const k = posisi[i];
            return (
              <div
                key={p.id}
                style={{ position: 'absolute', left: k.x, top: k.y, transform: `rotate(${k.r}deg)`, background: '#FFFFFF', padding: '18px 18px 22px', boxShadow: '0 18px 36px rgba(0,0,0,0.3)' }}
              >
                {/* selotip */}
                <span style={{ position: 'absolute', top: -18, left: '50%', marginLeft: -60, width: 120, height: 36, background: 'rgba(241,210,122,0.75)', transform: `rotate(${-k.r * 1.5}deg)` }} />
                <FotoProduk p={p} ukuran={330} radius={6} />
                <p style={{ fontFamily: '"Playfair Display", serif', fontSize: 26, fontWeight: 700, color: '#081530', margin: '10px 0 0', width: 330, lineHeight: 1.15, maxHeight: 60, overflow: 'hidden' }}>{p.nama}</p>
                <p style={{ fontSize: 32, fontWeight: 900, color: '#00732F', margin: '4px 0 0' }}>{hargaRp(p)}</p>
              </div>
            );
          })}
        </div>
        {slide.isi && <p style={{ fontSize: 32, lineHeight: 1.3, color: t.redup, marginTop: 20 }}>{slide.isi}</p>}
        <p style={{ fontSize: 30, fontWeight: 700, color: t.teks, marginTop: 16 }}>{KEUNGGULAN.join('  ·  ')}</p>
        <div style={{ marginTop: 18 }}>{pita}</div>
        {kotakKupon}
        <TombolLink t={t} teksLink={teksLink} domain={domain} />
      </>
    );
  }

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

  const baru = PosterUnik({ gaya, slide, produk, t, kotakKupon, teksLink, domain, kupon });
  if (baru) return baru;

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

// ---------- poster "format unik" (bukan template iklan biasa) ----------
const MONO = '"Courier New", ui-monospace, monospace';
const tglPendek = () => new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });

/** Garis kode batang dekoratif. */
function KodeBatang({ lebar = 520, tinggi = 90, warna = '#111' }: { lebar?: number; tinggi?: number; warna?: string }) {
  const batang = Array.from({ length: 46 }, (_, i) => 2 + ((i * 7) % 5) * 2);
  return (
    <div style={{ display: 'flex', gap: 4, height: tinggi, width: lebar, justifyContent: 'center' }}>
      {batang.map((b, i) => (
        <span key={i} style={{ width: b, background: i % 3 === 2 ? 'transparent' : warna, display: 'block' }} />
      ))}
    </div>
  );
}

function PosterUnik({
  gaya,
  slide,
  produk,
  t,
  kotakKupon,
  teksLink,
  domain,
  kupon,
}: {
  gaya: GayaPoster;
  slide: SlideDesain;
  produk: Produk[];
  t: Tema;
  kotakKupon: ReactNode;
  teksLink: string;
  domain: string;
  kupon?: KuponStory | null;
}): ReactNode {
  const daftar = produk.slice(0, 4);
  const [utama, ...lain] = daftar;

  if (gaya === 'nota') {
    // Struk belanja Dubai: kertas putih bergerigi, huruf mesin kasir, total jujur dari data.
    const total = daftar.reduce((s, p) => s + hitungHargaJual(p.harga_aed), 0);
    const gerigi = (atas: boolean) => (
      <div
        style={{
          height: 26,
          width: '100%',
          background: `linear-gradient(${atas ? '-45deg' : '45deg'}, transparent 13px, #FFFDF7 0) 0 0/26px 26px repeat-x, linear-gradient(${atas ? '45deg' : '-45deg'}, transparent 13px, #FFFDF7 0) 0 0/26px 26px repeat-x`,
        }}
      />
    );
    const baris = (kiri: string, kanan: string, tebal = false) => (
      <div style={{ display: 'flex', gap: 12, fontFamily: MONO, fontSize: tebal ? 38 : 30, fontWeight: tebal ? 900 : 700, color: '#1A1A1A', lineHeight: 1.25 }}>
        <span style={{ flex: 1, textAlign: 'left' }}>{kiri}</span>
        <span style={{ whiteSpace: 'nowrap' }}>{kanan}</span>
      </div>
    );
    const garis = <p style={{ fontFamily: MONO, fontSize: 26, color: '#555', margin: '10px 0', letterSpacing: 2, overflow: 'hidden', whiteSpace: 'nowrap' }}>{'-'.repeat(60)}</p>;
    return (
      <>
        <h2 style={{ ...judulStyle(t.teks, slide.judul.length > 26 ? 60 : 74), marginBottom: 26 }}>{slide.judul}</h2>
        <div style={{ width: 820, transform: 'rotate(-1.5deg)', filter: 'drop-shadow(0 30px 40px rgba(0,0,0,0.35))' }}>
          {gerigi(true)}
          <div style={{ background: '#FFFDF7', padding: '20px 48px 30px' }}>
            <p style={{ fontFamily: MONO, fontSize: 44, fontWeight: 900, color: '#111', margin: 0, letterSpacing: 4 }}>★ STARJASTIP ★</p>
            <p style={{ fontFamily: MONO, fontSize: 24, color: '#444', margin: '6px 0 0' }}>DUBAI, UAE → RUMAHMU · {tglPendek()}</p>
            {garis}
            {daftar.map((p) => (
              <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 18, margin: '10px 0' }}>
                <div style={{ filter: 'grayscale(0.15)' }}>
                  <FotoProduk p={p} ukuran={92} radius={10} />
                </div>
                <div style={{ flex: 1 }}>{baris(`1x ${p.nama.slice(0, 34)}`, hargaRp(p))}</div>
              </div>
            ))}
            {garis}
            {baris('ONGKIR INTERNASIONAL', 'Rp0')}
            {baris('JASTIP', 'sudah termasuk')}
            {garis}
            {baris(`TOTAL (${daftar.length} item)`, formatRupiah(total), true)}
            {kupon && <div style={{ marginTop: 6 }}>{baris(`KODE ${kupon.kode}`, `-${kupon.diskon_persen}%`)}</div>}
            {garis}
            <p style={{ fontFamily: MONO, fontSize: 26, color: '#333', margin: '6px 0 14px' }}>PO DITUTUP {PO_TUTUP_TEKS.toUpperCase()}</p>
            <KodeBatang />
            <p style={{ fontFamily: MONO, fontSize: 24, color: '#333', margin: '12px 0 0' }}>*** TERIMA KASIH, SAMPAI JUMPA DI BAGASI ***</p>
          </div>
          {gerigi(false)}
        </div>
        {slide.isi && <p style={{ fontSize: 30, lineHeight: 1.3, color: t.redup, marginTop: 26 }}>{slide.isi}</p>}
        <TombolLink t={t} teksLink={teksLink} domain={domain} />
      </>
    );
  }

  if (gaya === 'tiket') {
    // Boarding pass DXB → rumahmu; produk = "bagasi".
    const label = (l: string, v: string, besar = false) => (
      <div style={{ textAlign: 'left' }}>
        <p style={{ fontSize: 20, fontWeight: 700, letterSpacing: 3, color: '#6B7280', margin: 0 }}>{l}</p>
        <p style={{ fontSize: besar ? 40 : 28, fontWeight: 900, color: '#0E2147', margin: '2px 0 0' }}>{v}</p>
      </div>
    );
    return (
      <>
        <h2 style={{ ...judulStyle(t.teks, slide.judul.length > 26 ? 62 : 76), marginBottom: 30 }}>{slide.judul}</h2>
        <div style={{ width: 900, background: '#FFFFFF', borderRadius: 40, overflow: 'hidden', boxShadow: '0 30px 60px rgba(0,0,0,0.35)', transform: 'rotate(2deg)' }}>
          <div style={{ background: 'linear-gradient(90deg,#0E2147,#16305C)', padding: '22px 40px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ ...judulStyle('#F1D27A', 40) }}>★ STARJASTIP AIR</span>
            <span style={{ fontSize: 26, fontWeight: 800, color: '#FFFFFF', letterSpacing: 4 }}>BOARDING PASS</span>
          </div>
          <div style={{ padding: '30px 40px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ textAlign: 'left' }}>
              <p style={{ fontSize: 110, fontWeight: 900, color: '#0E2147', margin: 0, lineHeight: 1 }}>DXB</p>
              <p style={{ fontSize: 24, fontWeight: 700, color: '#6B7280', margin: 0 }}>Dubai, UAE</p>
            </div>
            <span style={{ fontSize: 80 }}>✈️</span>
            <div style={{ textAlign: 'right' }}>
              <p style={{ fontSize: 110, fontWeight: 900, color: '#C9A227', margin: 0, lineHeight: 1 }}>RMH</p>
              <p style={{ fontSize: 24, fontWeight: 700, color: '#6B7280', margin: 0 }}>Rumahmu</p>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16, padding: '0 40px 24px' }}>
            {label('PENUMPANG', 'KAMU')}
            {label('GATE TUTUP', PO_TUTUP_TEKS)}
            {label('ONGKIR', 'Rp0')}
          </div>
          <div style={{ borderTop: '5px dashed #D1D5DB', margin: '0 30px', position: 'relative' }} />
          <div style={{ padding: '22px 40px 30px' }}>
            <p style={{ fontSize: 22, fontWeight: 800, letterSpacing: 4, color: '#6B7280', margin: '0 0 12px', textAlign: 'left' }}>ISI BAGASI</p>
            {daftar.map((p) => (
              <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 18, padding: '8px 0', borderBottom: '2px solid #F3F4F6' }}>
                <FotoProduk p={p} ukuran={86} radius={18} />
                <p style={{ flex: 1, fontSize: 28, fontWeight: 700, color: '#111827', margin: 0, textAlign: 'left', lineHeight: 1.2 }}>{p.nama}</p>
                <p style={{ fontSize: 32, fontWeight: 900, color: '#00732F', margin: 0, whiteSpace: 'nowrap' }}>{hargaRp(p)}</p>
              </div>
            ))}
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: 22 }}>
              <KodeBatang lebar={700} tinggi={70} warna="#0E2147" />
            </div>
          </div>
        </div>
        {kotakKupon}
        <TombolLink t={t} teksLink={teksLink} domain={domain} />
      </>
    );
  }

  if (gaya === 'koran') {
    // Halaman depan koran: kertas krem, headline raksasa, foto berita + kolom harga.
    const tinta = '#141414';
    return (
      <div style={{ width: 920, background: '#F3EEE2', padding: '34px 40px 30px', boxShadow: '0 30px 60px rgba(0,0,0,0.35)', transform: 'rotate(-1deg)', textAlign: 'left' }}>
        <div style={{ borderBottom: `6px double ${tinta}`, paddingBottom: 10, textAlign: 'center' }}>
          <p style={{ fontFamily: '"Playfair Display", serif', fontSize: 76, fontWeight: 900, color: tinta, margin: 0, letterSpacing: 2 }}>Harian Starjastip</p>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 20, fontWeight: 700, color: '#444', marginTop: 4 }}>
            <span>EDISI PO · {tglPendek()}</span>
            <span>DUBAI — INDONESIA</span>
            <span>HARGA: GRATIS DIBACA</span>
          </div>
        </div>
        <p style={{ fontSize: 26, fontWeight: 900, color: '#B91C1C', letterSpacing: 6, margin: '18px 0 4px' }}>{(slide.badge || 'BERITA UTAMA').toUpperCase()}</p>
        <h2 style={{ fontFamily: '"Playfair Display", serif', fontWeight: 900, fontSize: slide.judul.length > 28 ? 70 : 88, lineHeight: 1.02, color: tinta, margin: 0, textTransform: 'uppercase' }}>{slide.judul}</h2>
        <div style={{ display: 'flex', gap: 26, marginTop: 22 }}>
          <div style={{ flex: 1.25 }}>
            {utama && (
              <>
                <div style={{ border: `3px solid ${tinta}`, filter: 'sepia(0.15) contrast(1.05)' }}>
                  <FotoProduk p={utama} ukuran={470} radius={0} />
                </div>
                <p style={{ fontSize: 22, fontStyle: 'italic', color: '#444', margin: '8px 0 0' }}>Foto: {utama.nama} — tiba lewat bagasi, tanpa ongkir.</p>
              </>
            )}
          </div>
          <div style={{ flex: 1, borderLeft: `2px solid ${tinta}`, paddingLeft: 22 }}>
            {slide.isi && <p style={{ fontFamily: '"Playfair Display", serif', fontSize: 28, lineHeight: 1.35, color: tinta, margin: '0 0 14px' }}>{slide.isi}</p>}
            <p style={{ fontSize: 22, fontWeight: 900, letterSpacing: 3, color: tinta, margin: '0 0 6px', borderBottom: `2px solid ${tinta}` }}>KURS HARGA HARI INI</p>
            {daftar.map((p) => (
              <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 22, fontWeight: 700, color: tinta, padding: '6px 0', borderBottom: '1px dotted #777' }}>
                <span style={{ lineHeight: 1.15 }}>{p.nama.slice(0, 30)}</span>
                <span style={{ fontWeight: 900, whiteSpace: 'nowrap' }}>{hargaRp(p)}</span>
              </div>
            ))}
            <p style={{ fontSize: 22, fontWeight: 800, color: '#B91C1C', margin: '12px 0 0' }}>PO ditutup {PO_TUTUP_TEKS}.</p>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          {kotakKupon}
          <div style={{ marginTop: 18, border: `4px solid ${tinta}`, padding: '12px 36px', fontSize: 32, fontWeight: 900, color: tinta }}>🔗 {teksLink || 'BACA SELENGKAPNYA'} · {domain}</div>
        </div>
      </div>
    );
  }

  if (gaya === 'wanted') {
    // Poster "DICARI" ala koboi: kertas usang, foto berbingkai, "hadiah" = harga.
    const tinta = '#3B2412';
    return (
      <div style={{ width: 880, background: 'radial-gradient(circle at 50% 40%,#F6E7C1 0%,#E8D09A 70%,#D1B074 100%)', padding: '40px 50px 36px', boxShadow: '0 30px 60px rgba(0,0,0,0.4)', border: `6px solid ${tinta}`, transform: 'rotate(1.5deg)' }}>
        <p style={{ fontFamily: '"Playfair Display", serif', fontSize: 150, fontWeight: 900, color: tinta, margin: 0, lineHeight: 0.95, letterSpacing: 8 }}>DICARI</p>
        <p style={{ fontSize: 30, fontWeight: 900, color: tinta, letterSpacing: 10, margin: '6px 0 18px' }}>{(slide.badge || 'PALING DICARI SE-INDONESIA').toUpperCase()}</p>
        {utama && (
          <div style={{ display: 'inline-block', border: `10px solid ${tinta}`, background: '#FFF', filter: 'sepia(0.35)' }}>
            <FotoProduk p={utama} ukuran={520} radius={0} />
          </div>
        )}
        <h2 style={{ fontFamily: '"Playfair Display", serif', fontWeight: 900, fontSize: slide.judul.length > 26 ? 54 : 66, lineHeight: 1.08, color: tinta, margin: '20px 0 0' }}>{slide.judul}</h2>
        {utama && <p style={{ fontSize: 28, fontWeight: 700, color: tinta, margin: '8px 0 0' }}>a.k.a. {utama.nama}</p>}
        {utama && (
          <div style={{ marginTop: 18, borderTop: `4px solid ${tinta}`, borderBottom: `4px solid ${tinta}`, padding: '10px 0' }}>
            <p style={{ fontSize: 30, fontWeight: 900, letterSpacing: 8, color: tinta, margin: 0 }}>TEBUSAN</p>
            <p style={{ fontFamily: '"Playfair Display", serif', fontSize: 92, fontWeight: 900, color: '#7F1D1D', margin: 0, lineHeight: 1.05 }}>{hargaRp(utama)}</p>
          </div>
        )}
        {lain.length > 0 && (
          <div style={{ marginTop: 16, display: 'flex', gap: 14, justifyContent: 'center', alignItems: 'center' }}>
            <span style={{ fontSize: 24, fontWeight: 800, color: tinta }}>Komplotannya:</span>
            {lain.slice(0, 3).map((p) => (
              <div key={p.id} style={{ border: `4px solid ${tinta}`, filter: 'sepia(0.35)' }}>
                <FotoProduk p={p} ukuran={96} radius={0} />
              </div>
            ))}
          </div>
        )}
        <p style={{ fontSize: 26, fontWeight: 800, color: tinta, margin: '16px 0 0' }}>Terakhir terlihat di bagasi dari UAE · tanpa ongkir · PO s/d {PO_TUTUP_TEKS}</p>
        {kotakKupon}
        <div style={{ marginTop: 18, background: tinta, color: '#F6E7C1', padding: '14px 36px', fontSize: 32, fontWeight: 900, display: 'inline-block' }}>🔗 {teksLink || 'LAPOR & TANGKAP DI SINI'}</div>
        <p style={{ fontSize: 24, fontWeight: 700, color: tinta, margin: '10px 0 0' }}>{domain}</p>
      </div>
    );
  }

  if (gaya === 'chat') {
    // Tangkapan layar chat WhatsApp: tanya-jawab dengan admin (bukan testimoni palsu).
    const bubble = (isi: ReactNode, kanan: boolean, jam: string) => (
      <div style={{ display: 'flex', justifyContent: kanan ? 'flex-end' : 'flex-start', margin: '10px 0' }}>
        <div style={{ maxWidth: 640, background: kanan ? '#D9FDD3' : '#FFFFFF', borderRadius: kanan ? '28px 6px 28px 28px' : '6px 28px 28px 28px', padding: '16px 22px 10px', boxShadow: '0 2px 2px rgba(0,0,0,0.12)', textAlign: 'left' }}>
          <div style={{ fontSize: 32, color: '#111B21', lineHeight: 1.3 }}>{isi}</div>
          <p style={{ fontSize: 20, color: '#667781', margin: '4px 0 0', textAlign: 'right' }}>{jam}{kanan ? ' ✓✓' : ''}</p>
        </div>
      </div>
    );
    return (
      <div style={{ width: 860, borderRadius: 60, overflow: 'hidden', border: '14px solid #111', boxShadow: '0 30px 60px rgba(0,0,0,0.4)' }}>
        <div style={{ background: '#075E54', padding: '22px 30px', display: 'flex', alignItems: 'center', gap: 18 }}>
          <div style={{ width: 70, height: 70, borderRadius: '50%', background: '#F1D27A', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 40 }}>★</div>
          <div style={{ textAlign: 'left' }}>
            <p style={{ fontSize: 32, fontWeight: 800, color: '#FFF', margin: 0 }}>STARJASTIP</p>
            <p style={{ fontSize: 22, color: 'rgba(255,255,255,0.8)', margin: 0 }}>online · balas cepat</p>
          </div>
        </div>
        <div style={{ background: '#EFE7DD', padding: '20px 24px 26px' }}>
          {bubble(slide.judul, false, '20.01')}
          {bubble(<>{slide.isi || 'Ada kok Kak! Dibawa langsung dari UAE, tanpa ongkir internasional ✈️'}</>, true, '20.02')}
          {daftar.slice(0, 3).map((p) =>
            bubble(
              <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                <FotoProduk p={p} ukuran={120} radius={16} />
                <div>
                  <p style={{ fontSize: 26, fontWeight: 700, margin: 0, lineHeight: 1.2 }}>{p.nama}</p>
                  <p style={{ fontSize: 32, fontWeight: 900, color: '#00732F', margin: '4px 0 0' }}>{hargaRp(p)}</p>
                </div>
              </div>,
              true,
              '20.02',
            ),
          )}
          {bubble(<>PO ditutup {PO_TUTUP_TEKS} ya Kak{kupon ? <>. Pakai kode <b>{kupon.kode}</b> hemat {kupon.diskon_persen}% 🎟️</> : ' 🙏'}</>, true, '20.03')}
          <div style={{ marginTop: 14, background: '#FFF', borderRadius: 999, padding: '16px 26px', fontSize: 28, color: '#667781', textAlign: 'left' }}>🔗 {teksLink || 'Pesan di link'} · {domain}</div>
        </div>
      </div>
    );
  }

  if (gaya === 'kartu') {
    // Kartu koleksi (trading card) berkilau: produk jagoan dengan "statistik" jujur.
    const stat = (l: string, v: string) => (
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 28, fontWeight: 800, color: '#1F2937', padding: '8px 0', borderBottom: '2px solid rgba(0,0,0,0.08)' }}>
        <span>{l}</span>
        <span>{v}</span>
      </div>
    );
    return (
      <>
        <h2 style={{ ...judulStyle(t.teks, slide.judul.length > 26 ? 60 : 74), marginBottom: 26 }}>{slide.judul}</h2>
        {utama && (
          <div style={{ width: 700, padding: 18, borderRadius: 44, background: 'linear-gradient(135deg,#F1D27A,#FFF6D6 25%,#B9E3FF 45%,#F7C6FF 60%,#F1D27A 80%,#A9831F)', boxShadow: '0 40px 70px rgba(0,0,0,0.45)', transform: 'rotate(-3deg)' }}>
            <div style={{ background: '#FFFDF5', borderRadius: 30, padding: '20px 26px 24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 24, fontWeight: 900, letterSpacing: 3, color: '#A9831F' }}>{(slide.badge || 'EDISI UAE').toUpperCase()}</span>
                <span style={{ fontSize: 30 }}>★★★★★</span>
              </div>
              <p style={{ fontFamily: '"Playfair Display", serif', fontSize: 40, fontWeight: 900, color: '#0E2147', margin: '8px 0 12px', lineHeight: 1.1, textAlign: 'left' }}>{utama.nama}</p>
              <div style={{ borderRadius: 22, overflow: 'hidden', border: '6px solid #0E2147' }}>
                <FotoProduk p={utama} ukuran={628} radius={0} />
              </div>
              <div style={{ marginTop: 14 }}>
                {stat('🌍 Asal', 'UAE 🇦🇪')}
                {stat('✈️ Ongkir', 'Rp0')}
                {stat('⏳ Edisi', `PO s/d ${PO_TUTUP_TEKS}`)}
                {stat('💰 Harga', hargaRp(utama))}
              </div>
            </div>
          </div>
        )}
        {lain.length > 0 && (
          <div style={{ marginTop: 30, display: 'flex', gap: 16, alignItems: 'center' }}>
            <span style={{ fontSize: 28, fontWeight: 800, color: t.redup }}>Koleksi lain:</span>
            {lain.slice(0, 3).map((p) => (
              <div key={p.id} style={{ padding: 6, borderRadius: 18, background: 'linear-gradient(135deg,#F1D27A,#B9E3FF,#F7C6FF)', transform: 'rotate(4deg)' }}>
                <FotoProduk p={p} ukuran={100} radius={12} />
              </div>
            ))}
          </div>
        )}
        {kotakKupon}
        <TombolLink t={t} teksLink={teksLink} domain={domain} />
      </>
    );
  }

  return null;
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
      // Poster format unik (nota, tiket, koran, dst.) sudah penuh — tanpa maskot agar tidak menutupi.
      posMaskot = ['nota', 'tiket', 'koran', 'wanted', 'chat', 'kartu'].includes(slide.gaya ?? '') ? null : { pose: 'lambai', tinggi: 230, kiri: 10, bawah: 285 };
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
