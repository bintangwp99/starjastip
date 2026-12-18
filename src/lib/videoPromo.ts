// =========================================================
// Mesin video promosi (Raka). Menggambar adegan di <canvas> 1080×1920
// lalu merekamnya dengan MediaRecorder → MP4 (atau WebM jika browser
// belum mendukung MP4). Semua harga, foto & kode referal diambil dari
// data website — AI hanya menentukan urutan adegan, teks & gaya.
//
// Agar tidak monoton: 7 gaya warna (navy, malam, gurun, emas, pistachio,
// ungu, merah) dengan hiasan bergerak berbeda, 5 tata letak adegan produk
// (Raka boleh memilih per adegan), 6 animasi masuk, dan 6 jenis transisi yang
// berganti-ganti. Angka `acak` menentukan kombinasinya (tombol 🎲).
// =========================================================
import { PO_TUTUP } from '../config/toko';
import { formatRupiah, hitungHargaJual } from './harga';
import { balonKata, gambarMaskot, RUPA_TEMAN } from './maskot';
import type { AdeganVideo, GayaVideo, KuponStory, Produk, TataLetakVideo } from './types';
import type { Dunia3D, Proyeksi } from './video3d';

export const W = 1080;
export const H = 1920;
const FPS = 30;

export interface AsetVideo {
  produk: Map<number, Produk>;
  fotoProduk: Map<number, HTMLImageElement>;
  slide: (HTMLCanvasElement | HTMLImageElement)[]; // gambar slide desain Arka
  kupon: KuponStory | null;
  tanggal: string; // tanggal tayang (untuk hitung mundur)
  domain: string;
  /** Tampilkan maskot kartun "Kak Star". */
  maskot: boolean;
  /** Gaya warna video. */
  gaya: GayaVideo;
  /** Penentu variasi tata letak & transisi. */
  acak: number;
  /** Mode 3D: dunia Three.js yang dirender di belakang teks (null = 2D). */
  dunia?: Dunia3D | null;
  /** Video cerita: gambar adegan buatan AI, kunci = URL. */
  cerita?: Map<string, HTMLImageElement>;
}

// ---------- palet tiap gaya ----------
interface Palet {
  latar: [string, string, string];
  cahaya: string;
  teks: string;
  redup: string;
  aksen: string;
  logo2: string;
  tombol: string;
  tombolTeks: string;
  kupon: [string, string, string]; // gradasi 1, gradasi 2, teks
  takik: string;
  hias: 'kota' | 'bintang' | 'gurun' | 'pola' | 'gelombang' | 'bokeh' | 'konfeti';
  kilau: string;
}

export const PALET: Record<GayaVideo, Palet> = {
  navy: {
    latar: ['#081530', '#0E2147', '#16305C'],
    cahaya: 'rgba(241,210,122,0.30)',
    teks: '#FFFFFF',
    redup: 'rgba(255,255,255,0.8)',
    aksen: '#F1D27A',
    logo2: '#D4A93A',
    tombol: '#F1D27A',
    tombolTeks: '#081530',
    kupon: ['#F1D27A', '#D4A93A', '#081530'],
    takik: '#0E2147',
    hias: 'kota',
    kilau: '241,210,122',
  },
  malam: {
    latar: ['#2B3F86', '#0C1436', '#050818'],
    cahaya: 'rgba(147,197,253,0.25)',
    teks: '#FFFFFF',
    redup: 'rgba(255,255,255,0.8)',
    aksen: '#F1D27A',
    logo2: '#F1D27A',
    tombol: '#F1D27A',
    tombolTeks: '#081530',
    kupon: ['#F1D27A', '#D4A93A', '#081530'],
    takik: '#0C1436',
    hias: 'bintang',
    kilau: '255,255,255',
  },
  gurun: {
    latar: ['#FFF1D6', '#F8C98A', '#C2602F'],
    cahaya: 'rgba(255,255,255,0.45)',
    teks: '#3B1A0A',
    redup: 'rgba(59,26,10,0.8)',
    aksen: '#8A2E0B',
    logo2: '#8A2E0B',
    tombol: '#3B1A0A',
    tombolTeks: '#FFF1D6',
    kupon: ['#0E2147', '#16305C', '#FFFFFF'],
    takik: '#F3B474',
    hias: 'gurun',
    kilau: '255,255,255',
  },
  emas: {
    latar: ['#F6DE95', '#D4A93A', '#A9831F'],
    cahaya: 'rgba(255,255,255,0.40)',
    teks: '#081530',
    redup: 'rgba(8,21,48,0.8)',
    aksen: '#081530',
    logo2: '#FFFFFF',
    tombol: '#081530',
    tombolTeks: '#F1D27A',
    kupon: ['#0E2147', '#16305C', '#F1D27A'],
    takik: '#D4A93A',
    hias: 'pola',
    kilau: '255,255,255',
  },
  pistachio: {
    latar: ['#E4F0C8', '#9DBB5E', '#4A2C1A'],
    cahaya: 'rgba(255,255,255,0.40)',
    teks: '#2A1608',
    redup: 'rgba(42,22,8,0.85)',
    aksen: '#5B3A1E',
    logo2: '#4F6B1E',
    tombol: '#3B2212',
    tombolTeks: '#E4F0C8',
    kupon: ['#3B2212', '#5B3A1E', '#E4F0C8'],
    takik: '#9DBB5E',
    hias: 'gelombang',
    kilau: '255,255,255',
  },
  ungu: {
    latar: ['#5B2A86', '#2E1350', '#12061F'],
    cahaya: 'rgba(244,114,182,0.28)',
    teks: '#FFFFFF',
    redup: 'rgba(255,255,255,0.82)',
    aksen: '#F9C74F',
    logo2: '#F9C74F',
    tombol: '#F9C74F',
    tombolTeks: '#2E1350',
    kupon: ['#F9C74F', '#F4A261', '#2E1350'],
    takik: '#2E1350',
    hias: 'bokeh',
    kilau: '249,199,79',
  },
  merah: {
    latar: ['#E63946', '#B5172A', '#6A0D1A'],
    cahaya: 'rgba(255,214,102,0.35)',
    teks: '#FFFFFF',
    redup: 'rgba(255,255,255,0.85)',
    aksen: '#FFD166',
    logo2: '#FFD166',
    tombol: '#FFD166',
    tombolTeks: '#6A0D1A',
    kupon: ['#FFD166', '#F4A261', '#6A0D1A'],
    takik: '#B5172A',
    hias: 'konfeti',
    kilau: '255,214,102',
  },
};
export const DAFTAR_GAYA_VIDEO: GayaVideo[] = ['navy', 'malam', 'gurun', 'emas', 'pistachio', 'ungu', 'merah'];

let P: Palet = PALET.navy; // palet aktif (diisi tiap frame)
let ACAK = 0;

// ---------- easing & pembantu ----------
const jepit = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const keluar = (t: number) => 1 - Math.pow(1 - jepit(t), 3);
const pantul = (t: number) => {
  t = jepit(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

/** Angka acak stabil dari teks (mis. waktu skenario dibuat). */
export const acakDari = (teks: string) => [...teks].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);

function muatGambar(src: string): Promise<HTMLImageElement | null> {
  return new Promise((ok) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => ok(img);
    img.onerror = () => ok(null);
    img.src = src;
  });
}

/** Muat foto produk yang dipakai adegan + pastikan font sudah siap. */
export async function siapkanAset(adegan: AdeganVideo[], produk: Map<number, Produk>) {
  await Promise.all([
    document.fonts.load('800 100px "Playfair Display"'),
    document.fonts.load('800 60px Inter'),
    document.fonts.load('600 40px Inter'),
  ]).catch(() => undefined);
  const foto = new Map<number, HTMLImageElement>();
  const id = [...new Set(adegan.filter((a) => a.produk_id).map((a) => a.produk_id))];
  await Promise.all(
    id.map(async (i) => {
      const p = produk.get(i);
      const img = p?.gambar_url ? await muatGambar(p.gambar_url) : null;
      if (img) foto.set(i, img);
    }),
  );
  return foto;
}

/** Muat gambar adegan cerita (buatan AI) yang sudah ada URL-nya. */
export async function siapkanGambarCerita(adegan: AdeganVideo[]) {
  const peta = new Map<string, HTMLImageElement>();
  const url = [...new Set(adegan.map((a) => a.gambar_url).filter((u): u is string => !!u))];
  await Promise.all(
    url.map(async (u) => {
      const img = await muatGambar(u);
      if (img) peta.set(u, img);
    }),
  );
  return peta;
}

function bungkus(c: CanvasRenderingContext2D, teks: string, lebar: number) {
  const kata = teks.split(/\s+/);
  const baris: string[] = [];
  let kini = '';
  for (const k of kata) {
    const coba = kini ? `${kini} ${k}` : k;
    if (c.measureText(coba).width > lebar && kini) {
      baris.push(kini);
      kini = k;
    } else kini = coba;
  }
  if (kini) baris.push(kini);
  return baris;
}

/** Teks yang otomatis turun baris & mengecil bila terlalu panjang. */
function teksTengah(
  c: CanvasRenderingContext2D,
  teks: string,
  y: number,
  o: { ukuran: number; font?: 'judul' | 'isi'; tebal?: number; warna: string; lebar?: number; maksBaris?: number; kiri?: number },
) {
  if (!teks) return y;
  const lebar = o.lebar ?? W - 180;
  let ukuran = o.ukuran;
  let baris: string[] = [];
  for (; ukuran > 28; ukuran -= 4) {
    c.font = `${o.tebal ?? 800} ${ukuran}px ${o.font === 'isi' ? 'Inter, sans-serif' : '"Playfair Display", serif'}`;
    baris = bungkus(c, teks, lebar);
    if (baris.length <= (o.maksBaris ?? 3)) break;
  }
  c.fillStyle = o.warna;
  c.textAlign = o.kiri !== undefined ? 'left' : 'center';
  c.textBaseline = 'middle';
  const tinggi = ukuran * 1.15;
  baris.forEach((b, i) => c.fillText(b, o.kiri ?? W / 2, y + i * tinggi));
  return y + baris.length * tinggi;
}

function kotakBulat(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function pil(c: CanvasRenderingContext2D, teks: string, cx: number, cy: number, ukuran: number, latar = P.tombol, warna = P.tombolTeks) {
  c.font = `800 ${ukuran}px Inter, sans-serif`;
  const w = c.measureText(teks).width + ukuran * 1.4;
  const h = ukuran * 1.65;
  kotakBulat(c, cx - w / 2, cy - h / 2, w, h, h / 2);
  c.fillStyle = latar;
  c.fill();
  c.fillStyle = warna;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(teks, cx, cy + ukuran * 0.06);
}

// ---------- latar, hiasan, logo & footer ----------
function siluetKota(c: CanvasRenderingContext2D, geser: number, warna: string) {
  c.save();
  c.fillStyle = warna;
  c.translate(geser, 1500);
  const kotak: [number, number, number, number][] = [
    [40, 210, 90, 210],
    [150, 150, 70, 270],
    [240, 240, 110, 180],
    [470, 250, 40, 170],
    [570, 230, 46, 190],
    [800, 200, 80, 220],
    [900, 260, 130, 160],
  ];
  for (const [x, y, w, h] of kotak) c.fillRect(x, y, w, h);
  // Burj Khalifa
  c.beginPath();
  c.moveTo(520, 420);
  c.lineTo(520, 120);
  c.lineTo(532, 120);
  c.lineTo(532, 40);
  c.lineTo(540, -60);
  c.lineTo(548, 40);
  c.lineTo(548, 120);
  c.lineTo(560, 120);
  c.lineTo(560, 420);
  c.fill();
  // Burj Al Arab (layar)
  c.beginPath();
  c.moveTo(700, 420);
  c.lineTo(700, 170);
  c.quadraticCurveTo(735, 120, 770, 170);
  c.lineTo(770, 420);
  c.fill();
  c.restore();
}

function latar(c: CanvasRenderingContext2D, waktu: number) {
  const g = c.createLinearGradient(0, 0, W * 0.6, H);
  g.addColorStop(0, P.latar[0]);
  g.addColorStop(0.45, P.latar[1]);
  g.addColorStop(1, P.latar[2]);
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  // cahaya yang bergerak pelan
  const cx = W * 0.8 + Math.sin(waktu * 0.6) * 120;
  const cy = 260 + Math.cos(waktu * 0.5) * 80;
  const r = c.createRadialGradient(cx, cy, 0, cx, cy, 520);
  r.addColorStop(0, P.cahaya);
  r.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = r;
  c.fillRect(0, 0, W, H);

  // hiasan khas tiap gaya
  if (P.hias === 'kota' || P.hias === 'bintang') {
    if (P.hias === 'bintang')
      for (let i = 0; i < 60; i++) {
        const kelip = 0.3 + 0.7 * Math.abs(Math.sin(waktu * 1.5 + i * 1.7));
        c.fillStyle = `rgba(255,255,255,${0.55 * kelip})`;
        c.beginPath();
        c.arc((i * 263) % W, (i * 457) % 1300, 1.5 + (i % 3), 0, Math.PI * 2);
        c.fill();
      }
    siluetKota(c, Math.sin(waktu * 0.3) * 20, P.hias === 'bintang' ? 'rgba(5,8,24,0.65)' : 'rgba(241,210,122,0.13)');
  } else if (P.hias === 'gurun') {
    c.fillStyle = 'rgba(255,255,255,0.35)';
    c.beginPath();
    c.arc(820, 420 + Math.sin(waktu * 0.4) * 10, 150, 0, Math.PI * 2);
    c.fill();
    const bukit = (y: number, warna: string, geser: number) => {
      c.fillStyle = warna;
      c.beginPath();
      c.moveTo(0, y);
      c.quadraticCurveTo(270 + geser, y - 100, 540, y - 20);
      c.quadraticCurveTo(810 - geser, y + 60, 1080, y - 40);
      c.lineTo(W, H);
      c.lineTo(0, H);
      c.closePath();
      c.fill();
    };
    bukit(1640, 'rgba(138,46,11,0.16)', Math.sin(waktu * 0.5) * 30);
    bukit(1740, 'rgba(138,46,11,0.22)', Math.cos(waktu * 0.4) * 30);
  } else if (P.hias === 'gelombang') {
    // lelehan cokelat bergelombang di bawah + taburan kacang pistachio
    const ombak = (y: number, warna: string, fase: number, amp: number) => {
      c.fillStyle = warna;
      c.beginPath();
      c.moveTo(0, H);
      for (let x = 0; x <= W; x += 20) c.lineTo(x, y + Math.sin(x / 140 + waktu * 1.2 + fase) * amp);
      c.lineTo(W, H);
      c.closePath();
      c.fill();
    };
    ombak(1560, 'rgba(91,58,30,0.35)', 0, 26);
    ombak(1660, 'rgba(59,34,18,0.55)', 2, 20);
    // tetesan cokelat dari atas
    c.fillStyle = 'rgba(59,34,18,0.55)';
    for (let i = 0; i < 7; i++) {
      const x = 80 + i * 150;
      const p = 60 + 50 * (0.5 + 0.5 * Math.sin(waktu * 0.9 + i * 1.3)) + (i % 2) * 40;
      c.fillRect(x - 14, 0, 28, p);
      c.beginPath();
      c.arc(x, p, 14, 0, Math.PI * 2);
      c.fill();
    }
    for (let i = 0; i < 14; i++) {
      c.save();
      c.translate((i * 337) % W, 300 + ((i * 521 + waktu * 40) % 1200));
      c.rotate(waktu * 0.8 + i);
      c.fillStyle = 'rgba(122,160,60,0.45)';
      c.beginPath();
      c.ellipse(0, 0, 18, 11, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
  } else if (P.hias === 'bokeh') {
    // lingkaran cahaya buram melayang
    for (let i = 0; i < 16; i++) {
      const x = (i * 293 + Math.sin(waktu * 0.4 + i) * 60) % W;
      const y = (i * 611 - waktu * 30 * ((i % 3) + 1) + 4000) % H;
      const r = 40 + (i % 4) * 30;
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, i % 2 ? 'rgba(244,114,182,0.30)' : 'rgba(249,199,79,0.25)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    }
  } else if (P.hias === 'konfeti') {
    // konfeti berjatuhan + sinar berputar
    c.save();
    c.translate(W / 2, 700);
    c.rotate(waktu * 0.15);
    c.fillStyle = 'rgba(255,255,255,0.06)';
    for (let i = 0; i < 12; i++) {
      c.rotate((Math.PI * 2) / 12);
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(-90, -1600);
      c.lineTo(90, -1600);
      c.closePath();
      c.fill();
    }
    c.restore();
    const warna = ['#FFD166', '#FFFFFF', '#06D6A0', '#F4A261'];
    for (let i = 0; i < 40; i++) {
      c.save();
      c.translate((i * 149 + Math.sin(waktu + i) * 40) % W, (i * 233 + waktu * 160 * (1 + (i % 3) * 0.4)) % H);
      c.rotate(waktu * 3 + i);
      c.scale(1, Math.cos(waktu * 4 + i)); // efek kertas berputar 3D
      c.fillStyle = warna[i % warna.length];
      c.fillRect(-9, -5, 18, 10);
      c.restore();
    }
  } else {
    // pola bintang segi-8 berputar pelan di pojok
    c.save();
    c.strokeStyle = 'rgba(8,21,48,0.12)';
    c.lineWidth = 4;
    for (const [x, y, r] of [
      [940, 150, 90],
      [760, 90, 55],
      [140, 1780, 90],
      [320, 1840, 55],
    ] as const) {
      c.save();
      c.translate(x, y);
      c.rotate(waktu * 0.2);
      c.strokeRect(-r, -r, r * 2, r * 2);
      c.rotate(Math.PI / 4);
      c.strokeRect(-r, -r, r * 2, r * 2);
      c.restore();
    }
    c.restore();
  }
  // kilau kecil melayang
  for (let i = 0; i < 18; i++) {
    const x = (i * 211 + waktu * 22 * ((i % 3) + 1)) % W;
    const y = (i * 383 + waktu * 35 * ((i % 2) + 1)) % H;
    c.fillStyle = `rgba(${P.kilau},${0.15 + 0.25 * Math.abs(Math.sin(waktu * 2 + i))})`;
    c.beginPath();
    c.arc(x, y, 3 + (i % 3), 0, Math.PI * 2);
    c.fill();
  }
}

function logo(c: CanvasRenderingContext2D) {
  c.textBaseline = 'middle';
  c.textAlign = 'left';
  c.font = '700 54px "Playfair Display", serif';
  const star = '★ ';
  const wStar = c.measureText(star).width;
  const wStarT = c.measureText('STAR').width;
  const total = wStar + c.measureText('STARJASTIP').width;
  const x = (W - total) / 2;
  c.fillStyle = '#D4A93A';
  c.fillText(star, x, 200);
  c.fillStyle = P.teks;
  c.fillText('STAR', x + wStar, 200);
  c.fillStyle = P.logo2;
  c.fillText('JASTIP', x + wStar + wStarT, 200);
}

function footer(c: CanvasRenderingContext2D) {
  c.font = '600 32px Inter, sans-serif';
  c.fillStyle = P.redup;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('Oleh-oleh asli UAE · Tanpa ongkir internasional ✈️', W / 2, H - 250);
}

// ---------- tiap jenis adegan ----------
/** Posisi masuk sesuai animasi (dipakai untuk teks utama). */
function masuk(c: CanvasRenderingContext2D, animasi: string, p: number) {
  if (animasi === 'geser') c.translate((1 - keluar(p)) * W * 0.6, 0);
  else if (animasi === 'pop') {
    const s = 0.4 + 0.6 * pantul(p);
    c.translate(W / 2, H / 2);
    c.scale(s, s);
    c.translate(-W / 2, -H / 2);
  } else if (animasi === 'zoom') {
    const s = 0.85 + 0.15 * keluar(p);
    c.translate(W / 2, H / 2);
    c.scale(s, s);
    c.translate(-W / 2, -H / 2);
  } else if (animasi === 'putar') {
    // berputar masuk seperti kartu 3D (sumbu vertikal)
    const sx = Math.max(0.02, Math.abs(Math.cos((1 - keluar(p)) * Math.PI * 0.5 * 3)));
    c.translate(W / 2, H / 2);
    c.scale(sx * (0.8 + 0.2 * keluar(p)), 0.8 + 0.2 * keluar(p));
    c.translate(-W / 2, -H / 2);
  } else if (animasi === 'jatuh') {
    c.translate(0, -(1 - pantul(p)) * H * 0.5);
  }
  c.globalAlpha *= jepit(p * 2.5);
}

function adeganPembuka(c: CanvasRenderingContext2D, a: AdeganVideo, t: number, aset: AsetVideo) {
  const p = t / 0.7;
  const teks = a.animasi === 'ketik' ? a.teks.slice(0, Math.ceil(a.teks.length * jepit(t / Math.max(0.8, a.durasi * 0.5)))) : a.teks;
  c.save();
  if (a.animasi !== 'ketik') masuk(c, a.animasi, p);
  // Dengan maskot: judul naik ke atas, separuh bawah untuk maskot & balon kata.
  const akhir = teksTengah(c, teks, aset.maskot ? 470 : 820, { ukuran: aset.maskot ? 96 : 108, warna: P.teks, maksBaris: aset.maskot ? 3 : 4 });
  c.restore();
  c.save();
  c.globalAlpha *= jepit((t - 0.5) / 0.5);
  c.fillStyle = P.aksen;
  const lebar = 260 * keluar((t - 0.4) / 0.6);
  c.fillRect(W / 2 - lebar / 2, akhir + 20, lebar, 8);
  teksTengah(c, a.subteks, akhir + (aset.maskot ? 80 : 110), { ukuran: aset.maskot ? 40 : 46, font: 'isi', tebal: 600, warna: P.redup });
  c.restore();
}

function fotoDalam(c: CanvasRenderingContext2D, img: HTMLImageElement | undefined, x: number, y: number, w: number, h: number, zoom: number) {
  if (img) {
    const skala = Math.max(w / img.width, h / img.height) * zoom;
    const iw = img.width * skala;
    const ih = img.height * skala;
    c.fillStyle = '#FFFFFF';
    c.fillRect(x, y, w, h);
    c.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
  } else {
    const g = c.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, '#FBF3DC');
    g.addColorStop(1, '#F1D27A');
    c.fillStyle = g;
    c.fillRect(x, y, w, h);
    c.font = `${Math.round(w * 0.4)}px sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('🎁', x + w / 2, y + h / 2);
  }
}

export const TATA_LETAK_VIDEO: TataLetakVideo[] = ['kartu', 'penuh', 'polaroid', 'putar3d', 'split'];

/** Adegan produk — 5 tata letak: kartu, penuh, polaroid miring, putar 3D, split. */
function adeganProduk(c: CanvasRenderingContext2D, a: AdeganVideo, t: number, aset: AsetVideo, varian: number) {
  const p = aset.produk.get(a.produk_id);
  const img = aset.fotoProduk.get(a.produk_id);
  const harga = p ? formatRupiah(hitungHargaJual(p.harga_aed)) : '';
  const nama = a.teks || p?.nama || '';
  const zoom = 1.12 - 0.12 * jepit(t / a.durasi); // efek Ken Burns pelan
  const q = keluar((t - 0.35) / 0.5);

  if (varian === 3) {
    // PUTAR 3D: kartu foto berputar di sumbu vertikal (bagian belakang berwarna aksen), lalu bergoyang pelan
    const ukuran = 700;
    const sudut = (1 - keluar(t / 1.1)) * Math.PI * 2 + Math.sin(t * 1.6) * 0.18 * jepit((t - 1.1) / 0.4);
    const sx = Math.cos(sudut);
    c.save();
    c.globalAlpha *= jepit(t / 0.3);
    c.translate(W / 2, 760);
    c.scale(Math.max(0.02, Math.abs(sx)), 1);
    c.shadowColor = 'rgba(0,0,0,0.45)';
    c.shadowBlur = 50;
    c.shadowOffsetY = 24;
    kotakBulat(c, -ukuran / 2, -ukuran / 2, ukuran, ukuran, 48);
    c.fillStyle = sx >= 0 ? '#FFFFFF' : P.aksen;
    c.fill();
    c.shadowColor = 'transparent';
    if (sx >= 0) {
      c.save();
      kotakBulat(c, -ukuran / 2, -ukuran / 2, ukuran, ukuran, 48);
      c.clip();
      fotoDalam(c, img, -ukuran / 2, -ukuran / 2, ukuran, ukuran, zoom);
      // kilap menyapu permukaan kartu
      const kx = -ukuran + ((t * 600) % (ukuran * 2.5));
      const g = c.createLinearGradient(kx, 0, kx + 160, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.35)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.fillRect(-ukuran / 2, -ukuran / 2, ukuran, ukuran);
      c.restore();
    } else {
      c.font = '700 120px "Playfair Display", serif';
      c.fillStyle = P.tombolTeks;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('★', 0, 0);
    }
    c.restore();
    c.save();
    c.globalAlpha *= keluar((t - 0.9) / 0.5);
    const akhir = teksTengah(c, nama, 1200, { ukuran: 64, warna: P.teks, maksBaris: 2 });
    if (p) {
      pil(c, harga, W / 2, akhir + 80, 62);
      teksTengah(c, a.subteks || 'sudah termasuk jasa titip', akhir + 185, { ukuran: 36, font: 'isi', tebal: 600, warna: P.redup, maksBaris: 2 });
    }
    c.restore();
    return;
  }

  if (varian === 4) {
    // SPLIT: foto masuk dari kiri di separuh atas, panel info masuk dari kanan di bawah
    const fx = (1 - keluar(t / 0.6)) * -W;
    c.save();
    kotakBulat(c, 60 + fx, 300, W - 120, 820, 40);
    c.clip();
    fotoDalam(c, img, 60 + fx, 300, W - 120, 820, zoom);
    c.restore();
    const px = (1 - keluar((t - 0.3) / 0.6)) * W;
    c.save();
    c.translate(px, 0);
    kotakBulat(c, 60, 1150, W - 120, 380, 40);
    c.fillStyle = P.tombol;
    c.fill();
    const akhir = teksTengah(c, nama, 1240, { ukuran: 56, warna: P.tombolTeks, maksBaris: 2, lebar: W - 220 });
    if (p) {
      c.font = '800 76px Inter, sans-serif';
      c.fillStyle = P.tombolTeks;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      const s = pantul((t - 0.8) / 0.5);
      c.save();
      c.translate(W / 2, akhir + 70);
      c.scale(s, s);
      c.fillText(harga, 0, 0);
      c.restore();
    }
    c.restore();
    if (p) {
      c.save();
      c.globalAlpha *= keluar((t - 1) / 0.4);
      teksTengah(c, a.subteks || 'sudah termasuk jasa titip', 1590, { ukuran: 34, font: 'isi', tebal: 600, warna: P.redup, maksBaris: 1, lebar: aset.maskot ? W - 400 : undefined });
      c.restore();
    }
    return;
  }

  if (varian === 1) {
    // PENUH: foto lebar memenuhi layar, nama rata kiri, stiker harga miring
    const x = 60;
    const y = 300;
    const w = W - 120;
    const h = 960;
    c.save();
    c.globalAlpha *= jepit(t / 0.4);
    const geser = (1 - keluar(t / 0.6)) * 120;
    kotakBulat(c, x, y + geser, w, h, 44);
    c.save();
    c.clip();
    fotoDalam(c, img, x, y + geser, w, h, zoom);
    // gradasi gelap di bawah foto agar nama terbaca
    const g = c.createLinearGradient(0, y + h - 360, 0, y + h);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.65)');
    c.fillStyle = g;
    c.fillRect(x, y + h - 360 + geser, w, 360);
    c.restore();
    c.restore();
    c.save();
    c.globalAlpha *= q;
    teksTengah(c, nama, y + h - 150, { ukuran: 64, warna: '#FFFFFF', maksBaris: 2, kiri: x + 50, lebar: w - 100 });
    c.restore();
    if (p) {
      const s = pantul((t - 0.6) / 0.5);
      c.save();
      c.translate(W - 230, y + h + 40);
      c.rotate(-0.12);
      c.scale(s, s);
      pil(c, harga, 0, 0, 60);
      c.restore();
      c.save();
      c.globalAlpha *= q;
      teksTengah(c, a.subteks || 'sudah termasuk jasa titip', y + h + 170, { ukuran: 36, font: 'isi', tebal: 600, warna: P.redup, maksBaris: 2, lebar: W - 420, kiri: aset.maskot ? 340 : 90 });
      c.restore();
    }
    return;
  }

  if (varian === 2) {
    // POLAROID: bingkai putih berayun masuk, nama ditulis di bingkai, pita harga di samping
    const putar = -0.06 - 0.35 * (1 - keluar(t / 0.8));
    c.save();
    c.globalAlpha *= jepit(t / 0.3);
    c.translate(W / 2, 820);
    c.rotate(putar);
    c.shadowColor = 'rgba(0,0,0,0.4)';
    c.shadowBlur = 50;
    c.shadowOffsetY = 24;
    c.fillStyle = '#FFFFFF';
    c.fillRect(-360, -440, 720, 860);
    c.shadowColor = 'transparent';
    fotoDalam(c, img, -320, -400, 640, 640, zoom);
    c.fillStyle = '#081530';
    teksTengah(c, nama, 300, { ukuran: 46, warna: '#081530', maksBaris: 2, lebar: 600, kiri: -300 });
    c.restore();
    if (p) {
      const s = keluar((t - 0.7) / 0.4);
      c.save();
      c.globalAlpha *= s;
      c.translate((1 - s) * 300, 0);
      pil(c, harga, W / 2 + 120, 1370, 62);
      c.restore();
      c.save();
      c.globalAlpha *= q;
      teksTengah(c, a.subteks || 'sudah termasuk jasa titip', 1480, { ukuran: 36, font: 'isi', tebal: 600, warna: P.redup, maksBaris: 2, lebar: W - 420 });
      c.restore();
    }
    return;
  }

  // KARTU: foto persegi di tengah, nama & harga masuk dari bawah
  const ukuran = 720;
  const x = (W - ukuran) / 2;
  const y = 380;
  c.save();
  masuk(c, a.animasi === 'ketik' ? 'zoom' : a.animasi, t / 0.6);
  c.shadowColor = 'rgba(0,0,0,0.45)';
  c.shadowBlur = 50;
  c.shadowOffsetY = 20;
  kotakBulat(c, x, y, ukuran, ukuran, 56);
  c.fillStyle = '#FFFFFF';
  c.fill();
  c.shadowColor = 'transparent';
  c.save();
  kotakBulat(c, x, y, ukuran, ukuran, 56);
  c.clip();
  fotoDalam(c, img, x, y, ukuran, ukuran, zoom);
  c.restore();
  c.restore();
  c.save();
  c.globalAlpha *= q;
  c.translate(0, (1 - q) * 80);
  const akhir = teksTengah(c, nama, 1190, { ukuran: 66, warna: P.teks, maksBaris: 2 });
  if (p) {
    pil(c, harga, W / 2, akhir + 82, 64);
    teksTengah(c, a.subteks || 'sudah termasuk jasa titip', akhir + 190, { ukuran: 36, font: 'isi', tebal: 600, warna: P.redup, maksBaris: 2 });
  }
  c.restore();
}

/** Slide desain Arka: tampil sebagai kartu melayang (dengan maskot) atau penuh layar. */
function adeganSlide(c: CanvasRenderingContext2D, a: AdeganVideo, t: number, aset: AsetVideo) {
  const img = aset.slide[a.slide_ke - 1];
  if (!img) return;
  if (!aset.maskot) {
    const zoom = 1 + 0.06 * jepit(t / a.durasi);
    c.save();
    c.globalAlpha *= jepit(t / 0.4);
    c.translate(W / 2, H / 2);
    c.scale(zoom, zoom);
    c.drawImage(img, -W / 2, -H / 2, W, H);
    c.restore();
    return;
  }
  const s = 0.74 + 0.03 * jepit(t / a.durasi);
  const w = W * s;
  const h = H * s;
  const naik = (1 - keluar(t / 0.6)) * 200;
  c.save();
  c.globalAlpha *= jepit(t / 0.35);
  c.translate(W / 2 + 60, 120 + h / 2 + naik);
  c.rotate(0.025 * Math.sin(t * 1.2));
  c.shadowColor = 'rgba(0,0,0,0.45)';
  c.shadowBlur = 60;
  c.shadowOffsetY = 30;
  kotakBulat(c, -w / 2, -h / 2, w, h, 40);
  c.fillStyle = '#FFFFFF';
  c.fill();
  c.shadowColor = 'transparent';
  kotakBulat(c, -w / 2, -h / 2, w, h, 40);
  c.clip();
  c.drawImage(img, -w / 2, -h / 2, w, h);
  c.restore();
}

function adeganKupon(c: CanvasRenderingContext2D, a: AdeganVideo, t: number, aset: AsetVideo) {
  const k = aset.kupon;
  if (!k) return;
  c.save();
  teksTengah(c, a.teks || 'Mau lebih hemat?', 560, { ukuran: 80, warna: P.teks, maksBaris: 2 });
  c.restore();
  const s = 0.3 + 0.7 * pantul(t / 0.7);
  const denyut = 1 + 0.025 * Math.sin(t * 6);
  const w = 900;
  const h = 470;
  c.save();
  c.translate(W / 2, 1000);
  c.scale(s * denyut, s * denyut);
  c.rotate(-0.03 * (1 - keluar(t / 0.7)));
  c.shadowColor = 'rgba(0,0,0,0.4)';
  c.shadowBlur = 50;
  c.shadowOffsetY = 18;
  kotakBulat(c, -w / 2, -h / 2, w, h, 48);
  const g = c.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
  g.addColorStop(0, P.kupon[0]);
  g.addColorStop(1, P.kupon[1]);
  c.fillStyle = g;
  c.fill();
  c.shadowColor = 'transparent';
  c.fillStyle = P.takik;
  for (const sx of [-1, 1]) {
    c.beginPath();
    c.arc((sx * w) / 2, 0, 34, 0, Math.PI * 2);
    c.fill();
  }
  c.setLineDash([22, 14]);
  c.lineWidth = 5;
  c.strokeStyle = P.kupon[2];
  kotakBulat(c, -w / 2 + 40, -h / 2 + 34, w - 80, h - 68, 30);
  c.stroke();
  c.setLineDash([]);
  // kilau menyapu
  c.save();
  kotakBulat(c, -w / 2, -h / 2, w, h, 48);
  c.clip();
  const sx = -w + ((t * 700) % (w * 2.2));
  const kilau = c.createLinearGradient(sx, 0, sx + 180, 0);
  kilau.addColorStop(0, 'rgba(255,255,255,0)');
  kilau.addColorStop(0.5, 'rgba(255,255,255,0.45)');
  kilau.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = kilau;
  c.fillRect(-w / 2, -h / 2, w, h);
  c.restore();
  c.fillStyle = P.kupon[2];
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = '800 40px Inter, sans-serif';
  c.fillText('🎟️  P A K A I   K O D E', 0, -130);
  let ukuran = 128;
  do {
    c.font = `800 ${ukuran}px "Playfair Display", serif`;
    ukuran -= 4;
  } while (c.measureText(k.kode).width > w - 140 && ukuran > 50);
  c.fillText(k.kode, 0, 0);
  c.font = '800 54px Inter, sans-serif';
  c.fillText(`HEMAT ${k.diskon_persen}% saat checkout`, 0, 130);
  c.restore();
  c.save();
  c.globalAlpha *= jepit((t - 0.8) / 0.4);
  teksTengah(c, a.subteks || 'Masukkan kodenya di halaman checkout', 1340, {
    ukuran: 40,
    font: 'isi',
    tebal: 600,
    warna: P.redup,
    maksBaris: 2,
    lebar: aset.maskot ? W - 400 : undefined,
  });
  c.restore();
}

function adeganHitungMundur(c: CanvasRenderingContext2D, a: AdeganVideo, t: number, aset: AsetVideo) {
  const tayang = new Date(`${aset.tanggal}T12:00:00+07:00`).getTime();
  const n = Math.max(0, Math.ceil((PO_TUTUP.getTime() - tayang) / 864e5));
  const tampil = Math.round(n * keluar(t / 1.2));
  c.save();
  c.globalAlpha *= jepit(t / 0.3);
  c.font = '700 50px Inter, sans-serif';
  c.fillStyle = P.aksen;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('P O   D I T U T U P   D A L A M', W / 2, 560);
  const s = 1 + 0.05 * Math.sin(t * 8) * jepit((t - 1.2) / 0.2);
  c.translate(W / 2, 860);
  c.scale(s, s);
  c.font = '800 400px "Playfair Display", serif';
  c.fillStyle = P.teks;
  c.fillText(String(tampil), 0, 0);
  c.restore();
  c.save();
  c.font = '800 84px Inter, sans-serif';
  c.fillStyle = P.teks;
  c.textAlign = 'center';
  c.fillText('HARI LAGI', W / 2, 1140);
  c.restore();
  c.save();
  c.globalAlpha *= jepit((t - 0.6) / 0.4);
  teksTengah(c, a.teks, 1300, { ukuran: 64, warna: P.aksen, maksBaris: 2, lebar: aset.maskot ? W - 400 : undefined });
  c.restore();
}

function adeganPenutup(c: CanvasRenderingContext2D, a: AdeganVideo, t: number, aset: AsetVideo) {
  c.save();
  masuk(c, a.animasi === 'ketik' ? 'pop' : a.animasi, t / 0.6);
  c.font = '200px sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('🛍️', W / 2, 560 + Math.sin(t * 4) * 14);
  const akhir = teksTengah(c, a.teks || 'Pesan sekarang!', 800, { ukuran: 100, warna: P.teks, maksBaris: 3 });
  teksTengah(c, a.subteks, akhir + 40, { ukuran: 44, font: 'isi', tebal: 600, warna: P.redup, maksBaris: 2 });
  c.restore();
  const q = keluar((t - 0.4) / 0.5);
  const denyut = 1 + 0.04 * Math.sin(t * 7);
  c.save();
  c.globalAlpha *= q;
  c.translate(W / 2, 1270);
  c.scale(denyut, denyut);
  pil(c, '🔗 PESAN DI SINI', 0, 0, 54);
  c.restore();
  c.save();
  c.globalAlpha *= q;
  c.font = '600 36px Inter, sans-serif';
  c.fillStyle = P.redup;
  c.textAlign = 'center';
  c.fillText(aset.domain, W / 2, 1390);
  if (aset.kupon) {
    c.font = '800 46px Inter, sans-serif';
    c.fillStyle = P.aksen;
    c.fillText(`Kode ${aset.kupon.kode} · hemat ${aset.kupon.diskon_persen}%`, W / 2, 1480);
  }
  c.restore();
}

/**
 * DRAMA: Kak Star asyik makan cokelat, Teman bingung "beli di mana?".
 * Dialog tampil bergantian di balon kata; saat STARJASTIP disebut (atau baris
 * terakhir), kartu produk + harga asli muncul di atas.
 */
function adeganDrama(c: CanvasRenderingContext2D, a: AdeganVideo, t: number, aset: AsetVideo, proj?: Proyeksi | null) {
  const dialog = (a.dialog ?? []).filter((d) => d.teks);
  const n = Math.max(1, dialog.length);
  const per = Math.max(0.8, (a.durasi - 0.3) / n);
  // Jika ada suara, balon kata mengikuti waktu tiap baris suara.
  const wb = a.waktu_baris && a.waktu_baris.length === n ? a.waktu_baris : null;
  let ke = Math.min(n - 1, Math.floor(t / per));
  if (wb) {
    ke = 0;
    while (ke < n - 1 && t >= wb[ke + 1]) ke++;
  }
  const tBaris = wb ? t - wb[ke] : t - ke * per;
  const baris = dialog[ke];
  const sebut = dialog.findIndex((d) => /star\s*jastip/i.test(d.teks));
  const titikJawab = sebut >= 0 ? sebut : n - 1;
  const sudahJawab = ke >= titikJawab;

  const yKaki = 1560;
  const tinggi = 600;
  const bicaraStar = baris?.siapa === 'star' && tBaris > 0.15;
  const bicaraTeman = baris?.siapa === 'teman' && tBaris > 0.15;
  const star = proj
    ? { kepalaX: proj.star?.x ?? 300, kepalaY: (proj.star?.y ?? 1000) + 20 }
    : gambarMaskot(c, {
    x: 300, y: yKaki, tinggi, t,
    pose: sudahJawab && bicaraStar ? 'tunjuk' : 'makan',
    bicara: bicaraStar,
    masuk: t / 0.5,
  });
  const teman = proj
    ? { kepalaX: proj.teman?.x ?? 790, kepalaY: (proj.teman?.y ?? 1000) + 20 }
    : gambarMaskot(c, {
    x: 790, y: yKaki, tinggi, t, cermin: true, rupa: RUPA_TEMAN,
    pose: sudahJawab && ke > titikJawab ? 'sorak' : 'bingung',
    bicara: bicaraTeman,
    masuk: (t - 0.2) / 0.5,
  });

  if (proj?.temanBingung && proj.teman) tandaTanya(c, proj.teman.x + 30, proj.teman.y - 30, t);

  // kartu produk muncul setelah STARJASTIP disebut
  const p = aset.produk.get(a.produk_id);
  if (sudahJawab && p) {
    const q = keluar((t - titikJawab * per - 0.2) / 0.5);
    const img = aset.fotoProduk.get(a.produk_id);
    c.save();
    c.globalAlpha *= q;
    c.translate(0, (1 - q) * -80);
    kotakBulat(c, 80, 270, W - 160, 320, 36);
    c.fillStyle = 'rgba(255,255,255,0.95)';
    c.fill();
    c.save();
    kotakBulat(c, 100, 290, 280, 280, 26);
    c.clip();
    fotoDalam(c, img, 100, 290, 280, 280, 1);
    c.restore();
    const akhir = teksTengah(c, p.nama, 350, { ukuran: 40, font: 'isi', tebal: 800, warna: '#081530', maksBaris: 2, kiri: 410, lebar: W - 530 });
    c.font = '800 54px Inter, sans-serif';
    c.fillStyle = '#00732F';
    c.textAlign = 'left';
    c.fillText(formatRupiah(hitungHargaJual(p.harga_aed)), 410, akhir + 50);
    c.font = '600 28px Inter, sans-serif';
    c.fillStyle = '#6B7280';
    c.fillText('di STARJASTIP · tanpa ongkir', 410, akhir + 105);
    c.restore();
  }

  if (baris) {
    const kiri = baris.siapa === 'star';
    const kepala = kiri ? star : teman;
    const yBalon = sudahJawab && p ? 640 : 560;
    balonKata(c, kiri ? 50 : 410, yBalon, 620, baris.teks, kepala.kepalaX + (kiri ? 40 : -40), kepala.kepalaY - 20, tBaris / 0.3);
  }
}

// ---------- adegan "format unik": chat WA, kuis, nota tercetak, breaking news ----------
let ID_VIDEO: number[] = []; // semua produk yang muncul di video (untuk nota)
const rp = (p: Produk) => formatRupiah(hitungHargaJual(p.harga_aed));

/** Chat WhatsApp: pesan pembeli (kiri) & admin (kanan) muncul satu per satu, lalu kartu produk. */
function adeganChat(c: CanvasRenderingContext2D, a: AdeganVideo, t: number, aset: AsetVideo) {
  const dialog = (a.dialog ?? []).filter((d) => d.teks);
  const p = aset.produk.get(a.produk_id);
  const pesan: { kanan: boolean; teks: string; produk?: boolean }[] = dialog.map((d) => ({ kanan: d.siapa === 'star', teks: d.teks }));
  if (p) pesan.push({ kanan: true, teks: '', produk: true });
  const per = Math.max(0.7, (a.durasi - 0.6) / Math.max(1, pesan.length));
  // bingkai HP
  c.save();
  c.globalAlpha *= jepit(t / 0.3);
  kotakBulat(c, 60, 270, W - 120, 1380, 60);
  c.fillStyle = '#111';
  c.fill();
  kotakBulat(c, 80, 290, W - 160, 1340, 46);
  c.fillStyle = '#EFE7DD';
  c.fill();
  c.save();
  kotakBulat(c, 80, 290, W - 160, 1340, 46);
  c.clip();
  c.fillStyle = '#075E54';
  c.fillRect(80, 290, W - 160, 150);
  c.fillStyle = '#F1D27A';
  c.beginPath();
  c.arc(170, 365, 44, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#081530';
  c.font = '800 44px Inter, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('★', 170, 367);
  c.textAlign = 'left';
  c.fillStyle = '#FFFFFF';
  c.font = '800 40px Inter, sans-serif';
  c.fillText('STARJASTIP', 240, 345);
  c.font = '500 28px Inter, sans-serif';
  c.fillStyle = 'rgba(255,255,255,0.85)';
  const mengetik = pesan.findIndex((_, i) => t < (i + 1) * per) ;
  c.fillText(mengetik >= 0 && t % per > per * 0.6 && pesan[mengetik]?.kanan ? 'sedang mengetik…' : 'online', 240, 392);
  // gelembung pesan (yang terbaru di bawah, otomatis "menggulung")
  const tampil = pesan.filter((_, i) => t >= i * per + 0.2);
  let y = 1600;
  const lebarMaks = 620;
  for (let i = tampil.length - 1; i >= 0 && y > 470; i--) {
    const m = tampil[i];
    const idx = pesan.indexOf(m);
    const q = pantul((t - idx * per - 0.2) / 0.35);
    let h: number;
    let w: number;
    let baris: string[] = [];
    if (m.produk) {
      w = 640;
      h = 250;
    } else {
      c.font = '500 40px Inter, sans-serif';
      baris = bungkus(c, m.teks, lebarMaks - 60);
      w = Math.min(lebarMaks, Math.max(...baris.map((b) => c.measureText(b).width)) + 70);
      h = baris.length * 50 + 60;
    }
    y -= h + 22;
    const x = m.kanan ? W - 110 - w : 110;
    c.save();
    c.translate(x + (m.kanan ? w : 0), y + h);
    c.scale(q, q);
    c.translate(-(x + (m.kanan ? w : 0)), -(y + h));
    kotakBulat(c, x, y, w, h, 28);
    c.fillStyle = m.kanan ? '#D9FDD3' : '#FFFFFF';
    c.shadowColor = 'rgba(0,0,0,0.15)';
    c.shadowOffsetY = 3;
    c.fill();
    c.shadowColor = 'transparent';
    if (m.produk && p) {
      c.save();
      kotakBulat(c, x + 18, y + 18, 214, 214, 18);
      c.clip();
      fotoDalam(c, aset.fotoProduk.get(p.id), x + 18, y + 18, 214, 214, 1);
      c.restore();
      const akhir = teksTengah(c, p.nama, y + 70, { ukuran: 34, font: 'isi', tebal: 700, warna: '#111B21', maksBaris: 2, kiri: x + 254, lebar: w - 280 });
      c.font = '900 46px Inter, sans-serif';
      c.fillStyle = '#00732F';
      c.textAlign = 'left';
      c.fillText(rp(p), x + 254, akhir + 40);
    } else {
      c.fillStyle = '#111B21';
      c.font = '500 40px Inter, sans-serif';
      c.textAlign = 'left';
      c.textBaseline = 'top';
      baris.forEach((b, j) => c.fillText(b, x + 32, y + 26 + j * 50));
      c.textBaseline = 'middle';
    }
    c.font = '500 22px Inter, sans-serif';
    c.fillStyle = '#667781';
    c.textAlign = 'right';
    c.fillText(m.kanan ? '20.0' + (idx % 10) + ' ✓✓' : '20.0' + (idx % 10), x + w - 20, y + h - 18);
    c.restore();
  }
  c.restore();
  c.restore();
}

/** Kuis: pertanyaan + 2-4 pilihan, batas waktu berjalan, lalu jawaban benar menyala. */
function adeganKuis(c: CanvasRenderingContext2D, a: AdeganVideo, t: number, aset: AsetVideo) {
  const pilihan = (a.dialog ?? []).filter((d) => d.teks).slice(0, 4);
  const buka = a.durasi * 0.58; // detik jawaban dibuka
  const terbuka = t >= buka;
  c.save();
  c.globalAlpha *= jepit(t / 0.3);
  pil(c, '❓ KUIS', W / 2, 330, 44, P.aksen, P.latar[0]);
  c.restore();
  c.save();
  masuk(c, a.animasi === 'ketik' ? 'pop' : a.animasi, t / 0.5);
  const akhir = teksTengah(c, a.teks, 470, { ukuran: 76, warna: P.teks, maksBaris: 3 });
  c.restore();
  // batas waktu
  const yBar = akhir + 40;
  kotakBulat(c, 140, yBar, W - 280, 22, 11);
  c.fillStyle = 'rgba(255,255,255,0.2)';
  c.fill();
  kotakBulat(c, 140, yBar, (W - 280) * (1 - jepit(t / buka)), 22, 11);
  c.fillStyle = terbuka ? '#22C55E' : P.aksen;
  c.fill();
  const huruf = ['A', 'B', 'C', 'D'];
  pilihan.forEach((d, i) => {
    const q = keluar((t - 0.3 - i * 0.18) / 0.4);
    const benar = d.siapa === 'star';
    const y = yBar + 90 + i * 170;
    c.save();
    c.globalAlpha *= q * (terbuka && !benar ? 0.35 : 1);
    c.translate((1 - q) * (i % 2 ? 300 : -300), 0);
    const denyut = terbuka && benar ? 1 + 0.04 * Math.sin(t * 10) : 1;
    c.translate(W / 2, y + 65);
    c.scale(denyut, denyut);
    c.translate(-W / 2, -(y + 65));
    kotakBulat(c, 120, y, W - 240, 130, 65);
    c.fillStyle = terbuka && benar ? '#22C55E' : 'rgba(255,255,255,0.95)';
    c.fill();
    c.fillStyle = terbuka && benar ? '#FFFFFF' : '#081530';
    c.font = '900 50px Inter, sans-serif';
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillText(terbuka && benar ? '✓' : huruf[i], 170, y + 67);
    teksTengah(c, d.teks, y + 67, { ukuran: 42, font: 'isi', tebal: 800, warna: terbuka && benar ? '#FFFFFF' : '#081530', maksBaris: 2, kiri: 250, lebar: W - 420 });
    c.restore();
  });
  // setelah terjawab: kartu produk + harga
  const p = aset.produk.get(a.produk_id);
  if (terbuka && p) {
    const q = pantul((t - buka - 0.2) / 0.5);
    const y = yBar + 90 + pilihan.length * 170 + 10;
    c.save();
    c.translate(W / 2, y + 60);
    c.scale(q, q);
    c.translate(-W / 2, -(y + 60));
    pil(c, `${p.nama.slice(0, 26)} · ${rp(p)}`, W / 2, y + 60, 40);
    c.restore();
  }
}

/** Nota belanja keluar dari mesin kasir: daftar produk + ongkir Rp0 + total. */
function adeganNota(c: CanvasRenderingContext2D, a: AdeganVideo, t: number, aset: AsetVideo) {
  const daftar = [...new Set([a.produk_id, ...ID_VIDEO])].map((id) => aset.produk.get(id)).filter((p): p is Produk => !!p).slice(0, 4);
  const total = daftar.reduce((s, p) => s + hitungHargaJual(p.harga_aed), 0);
  c.save();
  c.globalAlpha *= jepit(t / 0.3);
  teksTengah(c, a.teks, 330, { ukuran: 64, warna: P.teks, maksBaris: 2 });
  c.restore();
  // mesin kasir (celah)
  kotakBulat(c, 110, 470, W - 220, 70, 35);
  c.fillStyle = '#1F2937';
  c.fill();
  c.fillStyle = '#000';
  c.fillRect(170, 500, W - 340, 12);
  // kertas keluar perlahan
  const tinggiPenuh = 230 + daftar.length * 110 + 300;
  const tinggi = tinggiPenuh * keluar(t / Math.max(1.2, a.durasi * 0.6));
  const x = 190;
  const w = W - 380;
  c.save();
  c.beginPath();
  c.rect(0, 506, W, H);
  c.clip();
  c.translate(0, 506 + tinggi - tinggiPenuh);
  c.fillStyle = '#FFFDF7';
  c.shadowColor = 'rgba(0,0,0,0.3)';
  c.shadowBlur = 30;
  c.fillRect(x, 0, w, tinggiPenuh);
  c.shadowBlur = 0;
  // gerigi bawah
  c.beginPath();
  for (let i = 0; i <= w / 26; i++) {
    c.moveTo(x + i * 26, tinggiPenuh);
    c.lineTo(x + i * 26 + 13, tinggiPenuh + 16);
    c.lineTo(x + i * 26 + 26, tinggiPenuh);
  }
  c.fill();
  const mono = (teks: string, xx: number, yy: number, ukuran = 34, rata: CanvasTextAlign = 'left', tebal = 700) => {
    c.font = `${tebal} ${ukuran}px "Courier New", monospace`;
    c.fillStyle = '#1A1A1A';
    c.textAlign = rata;
    c.textBaseline = 'middle';
    c.fillText(teks, xx, yy);
  };
  const garis = (yy: number) => mono('-'.repeat(34), W / 2, yy, 30, 'center', 400);
  mono('★ STARJASTIP ★', W / 2, 60, 46, 'center', 900);
  mono('DUBAI → RUMAHMU', W / 2, 115, 28, 'center');
  garis(160);
  daftar.forEach((p, i) => {
    const yy = 230 + i * 110;
    c.save();
    kotakBulat(c, x + 30, yy - 40, 80, 80, 10);
    c.clip();
    fotoDalam(c, aset.fotoProduk.get(p.id), x + 30, yy - 40, 80, 80, 1);
    c.restore();
    c.font = '700 28px "Courier New", monospace';
    const nama = bungkus(c, p.nama, w - 360)[0] ?? '';
    mono(nama, x + 130, yy - 14, 28);
    mono(rp(p), x + w - 30, yy + 22, 32, 'right', 900);
  });
  const yb = 230 + daftar.length * 110 - 20;
  garis(yb);
  mono('ONGKIR INTL', x + 30, yb + 50, 32);
  mono('Rp0', x + w - 30, yb + 50, 32, 'right', 900);
  mono('TOTAL', x + 30, yb + 110, 44, 'left', 900);
  mono(formatRupiah(total), x + w - 30, yb + 110, 44, 'right', 900);
  garis(yb + 160);
  mono(`PO TUTUP ${PO_TUTUP.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }).toUpperCase()}`, W / 2, yb + 210, 30, 'center');
  c.restore();
  // stempel "LUNAS TANPA ONGKIR" di akhir
  const s = pantul((t - a.durasi * 0.7) / 0.35);
  if (s > 0.01) {
    c.save();
    c.translate(W / 2 + 160, 1250);
    c.rotate(-0.25);
    c.scale(s, s);
    c.strokeStyle = '#DC2626';
    c.lineWidth = 10;
    kotakBulat(c, -230, -70, 460, 140, 20);
    c.stroke();
    c.fillStyle = '#DC2626';
    c.font = '900 52px Inter, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('TANPA ONGKIR', 0, 4);
    c.restore();
  }
}

/** Breaking news: label LIVE berkedip, foto produk sebagai "liputan", headline & ticker berjalan. */
function adeganBerita(c: CanvasRenderingContext2D, a: AdeganVideo, t: number, aset: AsetVideo) {
  const p = aset.produk.get(a.produk_id);
  // "rekaman" liputan
  c.save();
  c.globalAlpha *= jepit(t / 0.25);
  c.fillStyle = '#000';
  c.fillRect(60, 300, W - 120, 960);
  c.save();
  c.beginPath();
  c.rect(60, 300, W - 120, 960);
  c.clip();
  fotoDalam(c, p ? aset.fotoProduk.get(p.id) : undefined, 60, 300, W - 120, 960, 1 + t * 0.05);
  // garis scan TV
  c.fillStyle = 'rgba(0,0,0,0.06)';
  for (let y = 300; y < 1260; y += 8) c.fillRect(60, y, W - 120, 3);
  c.restore();
  // LIVE berkedip + jam
  kotakBulat(c, 90, 330, 320, 64, 32);
  c.fillStyle = 'rgba(0,0,0,0.7)';
  c.fill();
  if (Math.floor(t * 2) % 2 === 0) {
    c.fillStyle = '#DC2626';
    c.beginPath();
    c.arc(120, 360, 16, 0, Math.PI * 2);
    c.fill();
  }
  c.font = '900 38px Inter, sans-serif';
  c.fillStyle = '#FFFFFF';
  c.textAlign = 'left';
  c.textBaseline = 'middle';
  c.fillText('LIVE · DUBAI', 150, 362);
  c.restore();
  // pita BREAKING NEWS
  const q = keluar((t - 0.2) / 0.4);
  c.save();
  c.translate(-(1 - q) * W, 0);
  c.fillStyle = '#DC2626';
  c.fillRect(0, 1230, 520, 80);
  c.font = '900 46px Inter, sans-serif';
  c.fillStyle = '#FFFFFF';
  c.textAlign = 'left';
  c.fillText('BREAKING NEWS', 40, 1272);
  c.restore();
  // headline
  c.save();
  c.translate((1 - keluar((t - 0.4) / 0.4)) * W, 0);
  c.fillStyle = '#FFFFFF';
  c.fillRect(0, 1310, W, 210);
  teksTengah(c, a.teks, 1370, { ukuran: 58, warna: '#0B0B0B', maksBaris: 2, kiri: 40, lebar: W - 80 });
  c.restore();
  // ticker berjalan
  c.fillStyle = '#0E2147';
  c.fillRect(0, 1520, W, 76);
  const ticker = `${a.subteks || 'Oleh-oleh asli UAE'}  •  ${p ? `${p.nama} ${rp(p)}` : ''}  •  Tanpa ongkir internasional  •  PO ditutup ${PO_TUTUP.toLocaleDateString('id-ID', { day: 'numeric', month: 'long' })}  •  `;
  c.font = '800 36px Inter, sans-serif';
  const lebar = c.measureText(ticker).width;
  const geser = (t * 260) % lebar;
  c.fillStyle = '#F1D27A';
  c.textAlign = 'left';
  c.textBaseline = 'middle';
  c.save();
  c.beginPath();
  c.rect(0, 1520, W, 76);
  c.clip();
  c.fillText(ticker + ticker, -geser, 1559);
  c.restore();
}

/** Tanda tanya melayang (tokoh bingung di mode 3D). */
function tandaTanya(c: CanvasRenderingContext2D, x: number, y: number, t: number) {
  c.save();
  c.font = '900 96px Inter, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineWidth = 8;
  c.strokeStyle = 'rgba(0,0,0,0.35)';
  c.fillStyle = '#FFFFFF';
  for (let i = 0; i < 2; i++) {
    const yy = y - i * 50 + Math.sin(t * 3 + i * 1.5) * 14;
    c.globalAlpha = 0.6 + 0.4 * Math.abs(Math.sin(t * 2 + i));
    c.strokeText('?', x + i * 60, yy);
    c.fillText('?', x + i * 60, yy);
  }
  c.restore();
}

/** Mode 3D: produk berputar di podium 3D, di sini cukup nama & harga di bawah. */
function produkTeks3D(c: CanvasRenderingContext2D, a: AdeganVideo, t: number, aset: AsetVideo) {
  const p = aset.produk.get(a.produk_id);
  const g = c.createLinearGradient(0, 1150, 0, 1720);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, P.latar[0]);
  c.save();
  c.globalAlpha = 0.85;
  c.fillStyle = g;
  c.fillRect(0, 1150, W, 570);
  c.restore();
  const q = keluar((t - 0.4) / 0.5);
  c.save();
  c.globalAlpha *= q;
  c.translate(0, (1 - q) * 60);
  const akhir = teksTengah(c, a.teks || p?.nama || '', 1300, { ukuran: 62, warna: P.teks, maksBaris: 2 });
  if (p) {
    const s = pantul((t - 0.7) / 0.5);
    c.save();
    c.translate(W / 2, akhir + 70);
    c.scale(s, s);
    pil(c, formatRupiah(hitungHargaJual(p.harga_aed)), 0, 0, 62);
    c.restore();
    teksTengah(c, a.subteks || 'sudah termasuk jasa titip', akhir + 175, { ukuran: 34, font: 'isi', tebal: 600, warna: P.redup, maksBaris: 1 });
  }
  c.restore();
}

/** Warna gaya untuk dunia 3D. */
export const paletDunia = (gaya: GayaVideo) => {
  const p = PALET[gaya] ?? PALET.navy;
  return { latar: p.latar, aksen: p.aksen, kilau: p.kilau };
};

// ---------- garis waktu ----------
const TRANSISI = 0.4; // detik transisi antar adegan
const JENIS_TRANSISI = ['pudar', 'geser', 'zoom', 'tirai', 'putar', 'lingkaran'] as const;

/** Tata letak produk: pilihan Raka jika ada, selain itu bergiliran. */
function varianProduk(a: AdeganVideo, i: number) {
  const pilih = a.tata_letak ? TATA_LETAK_VIDEO.indexOf(a.tata_letak) : -1;
  return pilih >= 0 ? pilih : (i + ACAK) % TATA_LETAK_VIDEO.length;
}

export const durasiTotal = (adegan: AdeganVideo[]) => adegan.reduce((s, a) => s + a.durasi, 0);

// ---------- video cerita ----------
/** Pecah kalimat jadi potongan subtitle (per frasa, maks 6 kata) yang muncul bergantian. */
export function potongSubtitle(teks: string): string[] {
  const frasa = teks.split(/(?<=[,.?!…;:])\s+/).filter(Boolean);
  const hasil: string[] = [];
  for (const f of frasa) {
    const kata = f.split(/\s+/).filter(Boolean);
    const n = Math.ceil(kata.length / 6);
    const per = Math.ceil(kata.length / n);
    for (let i = 0; i < kata.length; i += per) hasil.push(kata.slice(i, i + per).join(' '));
  }
  return hasil.length ? hasil : [teks];
}

const bersihKata = (k: string) => k.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** Subtitle gaya Reels: putih tebal bergaris hitam, kata kunci kuning, muncul dengan efek pop. */
function subtitleCerita(c: CanvasRenderingContext2D, potong: string, sorot: string[], p: number, y: number) {
  const kunci = new Set(sorot.flatMap((s) => s.split(/\s+/)).map(bersihKata).filter(Boolean));
  let ukuran = 86;
  let baris: string[] = [];
  for (; ukuran >= 52; ukuran -= 4) {
    c.font = `900 ${ukuran}px Inter, sans-serif`;
    baris = bungkus(c, potong, W - 170);
    if (baris.length <= 4) break;
  }
  const skala = 0.82 + 0.18 * pantul(jepit(p / 0.22));
  const tinggi = ukuran * 1.18;
  c.save();
  c.translate(W / 2, y);
  c.scale(skala, skala);
  c.globalAlpha = jepit(p / 0.12);
  c.textBaseline = 'middle';
  c.textAlign = 'left';
  c.lineJoin = 'round';
  baris.forEach((b, i) => {
    const kata = b.split(' ');
    const spasi = c.measureText(' ').width;
    const lebar = c.measureText(b).width;
    let x = -lebar / 2;
    const yy = (i - (baris.length - 1) / 2) * tinggi;
    for (const k of kata) {
      const w = c.measureText(k).width;
      c.lineWidth = ukuran * 0.16;
      c.strokeStyle = 'rgba(0,0,0,0.92)';
      c.shadowColor = 'rgba(0,0,0,0.45)';
      c.shadowBlur = 18;
      c.strokeText(k, x, yy);
      c.shadowBlur = 0;
      c.fillStyle = kunci.has(bersihKata(k)) ? '#F7D046' : '#FFFFFF';
      c.fillText(k, x, yy);
      x += w + spasi;
    }
  });
  c.restore();
}

/** Adegan cerita: gambar AI memenuhi layar (zoom & geser pelan) + subtitle per frasa. */
function adeganCerita(c: CanvasRenderingContext2D, a: AdeganVideo, t: number, aset: AsetVideo, i: number) {
  const img = a.gambar_url ? aset.cerita?.get(a.gambar_url) : undefined;
  const p = jepit(t / Math.max(0.5, a.durasi));
  if (img) {
    // Ken Burns: arah zoom/geser berganti tiap adegan.
    const masukZoom = i % 2 === 0;
    const zoom = masukZoom ? 1.04 + 0.1 * p : 1.14 - 0.1 * p;
    const skala = Math.max(W / img.width, H / img.height) * zoom;
    const w = img.width * skala;
    const h = img.height * skala;
    const arah = [1, -1, 0][i % 3];
    const x = (W - w) / 2 + arah * (w - W) * 0.35 * (p - 0.5);
    const y = (H - h) / 2 + (i % 2 ? 1 : -1) * (h - H) * 0.25 * (p - 0.5);
    c.drawImage(img, x, y, w, h);
  } else {
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#3B2F4A');
    g.addColorStop(1, '#1B1424');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    c.font = '600 40px Inter, sans-serif';
    c.fillStyle = 'rgba(255,255,255,0.55)';
    c.textAlign = 'center';
    c.fillText(`🎨 Gambar adegan ${i + 1} belum dibuat`, W / 2, H * 0.3);
  }
  // Bayangan lembut di bawah agar subtitle selalu terbaca.
  const bayang = c.createLinearGradient(0, H * 0.45, 0, H);
  bayang.addColorStop(0, 'rgba(0,0,0,0)');
  bayang.addColorStop(1, 'rgba(0,0,0,0.35)');
  c.fillStyle = bayang;
  c.fillRect(0, H * 0.45, W, H * 0.55);

  // Subtitle: tiap potongan mendapat waktu sebanding panjang hurufnya.
  const potongan = potongSubtitle(a.teks);
  const bobot = potongan.map((x) => x.length + 6);
  const jumlah = bobot.reduce((s, x) => s + x, 0);
  const awal = 0.15;
  const pakai = Math.max(0.5, a.durasi - awal - 0.2);
  let m = awal;
  for (let k = 0; k < potongan.length; k++) {
    const d = (bobot[k] / jumlah) * pakai;
    if (t < m + d || k === potongan.length - 1) {
      if (t >= m) subtitleCerita(c, potongan[k], a.sorot ?? [], (t - m) / Math.max(0.3, d), H * 0.6);
      break;
    }
    m += d;
  }
}

/** Adegan format unik; true jika jenisnya dikenali. */
function adeganUnik(c: CanvasRenderingContext2D, a: AdeganVideo, t: number, aset: AsetVideo) {
  if (a.jenis === 'chat') adeganChat(c, a, t, aset);
  else if (a.jenis === 'kuis') adeganKuis(c, a, t, aset);
  else if (a.jenis === 'nota') adeganNota(c, a, t, aset);
  else if (a.jenis === 'berita') adeganBerita(c, a, t, aset);
  else return false;
  return true;
}

function gambarAdegan(c: CanvasRenderingContext2D, a: AdeganVideo, t: number, aset: AsetVideo, i: number, proj: Proyeksi | null = null) {
  if (proj) {
    // Mode 3D: tokoh & produk sudah dirender 3D, di sini hanya teks/balon/kartu.
    if (a.jenis !== 'slide') logo(c);
    if (a.jenis === 'slide') adeganSlide(c, a, t, { ...aset, maskot: true });
    else if (a.jenis === 'produk') produkTeks3D(c, a, t, aset);
    else if (a.jenis === 'drama') adeganDrama(c, a, t, aset, proj);
    else if (a.jenis === 'kupon') adeganKupon(c, a, t, { ...aset, maskot: false });
    else if (a.jenis === 'hitung_mundur') adeganHitungMundur(c, a, t, { ...aset, maskot: false });
    else if (a.jenis === 'penutup') adeganPenutup(c, a, t, aset);
    else if (adeganUnik(c, a, t, aset)) {
      /* sudah digambar */
    } else {
      adeganPembuka(c, a, t, { ...aset, maskot: true });
      if (proj.star)
        balonKata(c, 520, proj.star.y + 60, 500, a.ucapan || 'Halo Kak! 👋 Oleh-oleh asli UAE nih!', proj.star.x + 90, proj.star.y + 160, (t - 0.7) / 0.35);
    }
    if (a.jenis !== 'slide') footer(c);
    return;
  }
  if (a.jenis === 'cerita') return adeganCerita(c, a, t, aset, i);
  if (a.jenis !== 'slide') logo(c);
  if (a.jenis === 'slide') adeganSlide(c, a, t, aset);
  else if (a.jenis === 'produk') adeganProduk(c, a, t, aset, varianProduk(a, i));
  else if (a.jenis === 'drama') adeganDrama(c, a, t, aset);
  else if (a.jenis === 'kupon') adeganKupon(c, a, t, aset);
  else if (a.jenis === 'hitung_mundur') adeganHitungMundur(c, a, t, aset);
  else if (a.jenis === 'penutup') adeganPenutup(c, a, t, aset);
  else if (!adeganUnik(c, a, t, aset)) adeganPembuka(c, a, t, aset);
  if (aset.maskot) maskotAdegan(c, a, t, a.jenis === 'produk' ? varianProduk(a, i) : (i + ACAK) % 3);
  if (a.jenis !== 'slide') footer(c);
}

/** Maskot "Kak Star" di tiap adegan: posisi & gaya disesuaikan agar tidak menutupi isi. */
function maskotAdegan(c: CanvasRenderingContext2D, a: AdeganVideo, t: number, varian: number) {
  const muncul = (mulai: number) => (t - mulai) / 0.6;
  switch (a.jenis) {
    case 'pembuka': {
      gambarMaskot(c, { x: 300, y: 1600, tinggi: 560, pose: 'lambai', t, bicara: t > 0.6 && t < a.durasi - 0.3, masuk: muncul(0) });
      balonKata(c, 540, 1110, 470, a.ucapan || 'Halo Kak! 👋 Oleh-oleh asli UAE nih!', 420, 1190, (t - 0.7) / 0.35);
      break;
    }
    case 'produk':
      if (varian === 2) gambarMaskot(c, { x: 170, y: 1625, tinggi: 330, pose: 'sorak', t, masuk: muncul(0.4) });
      else gambarMaskot(c, { x: 150, y: 1625, tinggi: varian === 1 ? 300 : 330, pose: 'tunjuk', t, masuk: muncul(0.2) });
      break;
    case 'slide':
      gambarMaskot(c, { x: 130, y: 1640, tinggi: 380, pose: 'tunjuk', t, bicara: true, masuk: muncul(0.3) });
      break;
    case 'kupon':
      gambarMaskot(c, { x: 965, y: 1625, tinggi: 300, pose: 'sorak', t, cermin: true, masuk: muncul(0.3) });
      break;
    case 'hitung_mundur':
      gambarMaskot(c, { x: 960, y: 1625, tinggi: 300, pose: 'tunjuk', t, cermin: true, bicara: true, masuk: muncul(0.2) });
      break;
    case 'penutup':
      gambarMaskot(c, { x: 110, y: 1630, tinggi: 245, pose: 'loncat', t, bicara: t < 1.6, masuk: muncul(0.1) });
      break;
  }
}

/** Gambar satu frame pada detik ke-`waktu`. */
export function gambarFrame(c: CanvasRenderingContext2D, adegan: AdeganVideo[], aset: AsetVideo, waktu: number) {
  P = PALET[aset.gaya] ?? PALET.navy;
  ACAK = aset.acak;
  ID_VIDEO = adegan.map((x) => x.produk_id).filter(Boolean);
  let proj: Proyeksi | null = null;
  if (aset.dunia && adegan.length) {
    // cari adegan aktif, render dunia 3D-nya sebagai latar
    let m = 0;
    let k = 0;
    for (; k < adegan.length - 1 && waktu >= m + adegan[k].durasi; k++) m += adegan[k].durasi;
    const tk = waktu - m;
    proj = aset.dunia.render(adegan, k, tk, waktu);
    c.drawImage(aset.dunia.kanvas, 0, 0, W, H);
    if (k > 0 && tk < 0.18) {
      // kilatan putih singkat saat pindah adegan (potongan kamera)
      c.fillStyle = `rgba(255,255,255,${0.55 * (1 - tk / 0.18)})`;
      c.fillRect(0, 0, W, H);
    }
  } else latar(c, waktu);
  let mulai = 0;
  for (let i = 0; i < adegan.length; i++) {
    const a = adegan[i];
    const selesai = mulai + a.durasi;
    if (waktu < selesai || i === adegan.length - 1) {
      const t = waktu - mulai;
      c.save();
      // Transisi keluar di akhir adegan (kecuali adegan terakhir) — jenisnya berganti-ganti.
      const sisa = selesai - waktu;
      if (a.jenis === 'cerita' && i < adegan.length - 1 && sisa < TRANSISI) {
        // Video cerita: lebur silang lembut ke adegan berikutnya.
        gambarAdegan(c, adegan[i + 1], 0, aset, i + 1, proj);
        c.globalAlpha = sisa / TRANSISI;
      } else if (i < adegan.length - 1 && sisa < TRANSISI) {
        const k = 1 - sisa / TRANSISI; // 0 → 1
        const jenis = JENIS_TRANSISI[(i + ACAK) % JENIS_TRANSISI.length];
        if (jenis === 'geser') c.translate(-k * k * W, 0);
        else if (jenis === 'zoom') {
          c.translate(W / 2, H / 2);
          c.scale(1 + k * 0.4, 1 + k * 0.4);
          c.translate(-W / 2, -H / 2);
          c.globalAlpha = 1 - k;
        } else if (jenis === 'tirai') {
          c.beginPath();
          c.rect(0, 0, W, H * (1 - k));
          c.clip();
        } else if (jenis === 'putar') {
          // berputar menjauh seperti kartu 3D
          c.translate(W / 2, H / 2);
          c.scale(Math.max(0.02, Math.cos(k * Math.PI * 0.5)), 1 - k * 0.2);
          c.translate(-W / 2, -H / 2);
        } else if (jenis === 'lingkaran') {
          c.beginPath();
          c.arc(W / 2, H / 2, Math.hypot(W, H) * 0.5 * (1 - k), 0, Math.PI * 2);
          c.clip();
        } else c.globalAlpha = 1 - k;
      }
      gambarAdegan(c, a, t, aset, i, proj);
      c.restore();
      return;
    }
    mulai = selesai;
  }
}

/** Format rekaman terbaik yang didukung browser ini (utamakan MP4 agar langsung bisa diunggah ke IG). */
export function formatRekaman(denganSuara = false) {
  const calon = denganSuara
    ? [
        'video/mp4;codecs=avc1.42E01F,mp4a.40.2',
        'video/mp4;codecs=avc1,mp4a.40.2',
        'video/mp4;codecs=avc1,opus',
        'video/mp4',
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
      ]
    : ['video/mp4;codecs=avc1.42E01F', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
  return calon.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) ?? null;
}

/**
 * Putar animasi di canvas. Jika `rekam` = true, hasilkan Blob video.
 * Perekaman berjalan real-time: video 15 detik butuh ±15 detik.
 */
export function putar(
  canvas: HTMLCanvasElement,
  adegan: AdeganVideo[],
  aset: AsetVideo,
  o: {
    rekam?: boolean;
    ulang?: boolean;
    onProgres?: (p: number) => void;
    /** Suara narasi: klip audio yang diputar pada detik tertentu (ikut terekam). */
    suara?: { ctx: AudioContext; klip: { mulai: number; buffer: AudioBuffer }[] } | null;
  } = {},
): { berhenti: () => void; hasil: Promise<Blob | null> } {
  const c = canvas.getContext('2d')!;
  const total = durasiTotal(adegan) + 0.4; // jeda kecil di akhir
  let rekaman: MediaRecorder | null = null;
  const potongan: Blob[] = [];
  const adaSuara = !!o.suara?.klip.length;
  const mime = formatRekaman(adaSuara);
  // Jadwalkan klip suara; dikirim ke speaker (agar terdengar) dan ke perekam.
  let hentikanSuara = () => undefined as void;
  let trekSuara: MediaStreamTrack[] = [];
  if (adaSuara) {
    const { ctx, klip } = o.suara!;
    const tujuan = ctx.createMediaStreamDestination();
    const t0 = ctx.currentTime + 0.05;
    const sumber = klip.map((k) => {
      const s = ctx.createBufferSource();
      s.buffer = k.buffer;
      s.connect(tujuan);
      s.connect(ctx.destination);
      s.start(t0 + k.mulai);
      return s;
    });
    hentikanSuara = () =>
      sumber.forEach((s) => {
        try {
          s.stop();
        } catch {
          /* sudah berhenti */
        }
      });
    trekSuara = tujuan.stream.getAudioTracks();
  }
  if (o.rekam) {
    if (!mime) throw new Error('Browser ini belum bisa merekam video. Pakai Chrome terbaru di laptop/HP.');
    const aliran = new MediaStream([...canvas.captureStream(FPS).getVideoTracks(), ...trekSuara]);
    rekaman = new MediaRecorder(aliran, { mimeType: mime, videoBitsPerSecond: 8_000_000, ...(adaSuara ? { audioBitsPerSecond: 128_000 } : {}) });
    rekaman.ondataavailable = (e) => e.data.size && potongan.push(e.data);
  }
  let stop = false;
  let id = 0;
  let selesaiOk: (b: Blob | null) => void = () => undefined;
  const hasil = new Promise<Blob | null>((ok) => (selesaiOk = ok));
  const awal = performance.now() + (adaSuara ? 50 : 0);

  const akhiri = () => {
    cancelAnimationFrame(id);
    hentikanSuara();
    if (rekaman && rekaman.state !== 'inactive') {
      rekaman.onstop = () => selesaiOk(stop ? null : new Blob(potongan, { type: mime!.split(';')[0] }));
      rekaman.stop();
    } else selesaiOk(null);
  };

  const langkah = (kini: number) => {
    if (stop) return akhiri();
    let waktu = Math.max(0, (kini - awal) / 1000);
    if (waktu >= total) {
      if (o.ulang && !o.rekam) waktu %= total;
      else {
        gambarFrame(c, adegan, aset, total - 0.01);
        o.onProgres?.(1);
        return akhiri();
      }
    }
    gambarFrame(c, adegan, aset, waktu % total);
    o.onProgres?.(jepit(waktu / total));
    id = requestAnimationFrame(langkah);
  };
  gambarFrame(c, adegan, aset, 0);
  rekaman?.start(250);
  id = requestAnimationFrame(langkah);
  return {
    berhenti: () => {
      stop = true;
      if (!rekaman) akhiri();
    },
    hasil,
  };
}
