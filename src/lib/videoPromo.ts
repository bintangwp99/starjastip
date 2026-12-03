// =========================================================
// Mesin video promosi (Raka). Menggambar adegan di <canvas> 1080×1920
// lalu merekamnya dengan MediaRecorder → MP4 (atau WebM jika browser
// belum mendukung MP4). Semua harga, foto & kode referal diambil dari
// data website — AI hanya menentukan urutan adegan & teks.
// =========================================================
import { PO_TUTUP } from '../config/toko';
import { formatRupiah, hitungHargaJual } from './harga';
import { balonKata, gambarMaskot } from './maskot';
import type { AdeganVideo, KuponStory, Produk } from './types';

export const W = 1080;
export const H = 1920;
const FPS = 30;
const NAVY = ['#081530', '#0E2147', '#16305C'];
const EMAS = '#D4A93A';
const EMAS_TERANG = '#F1D27A';

export interface AsetVideo {
  produk: Map<number, Produk>;
  fotoProduk: Map<number, HTMLImageElement>;
  slide: (HTMLCanvasElement | HTMLImageElement)[]; // gambar slide desain Arka
  kupon: KuponStory | null;
  tanggal: string; // tanggal tayang (untuk hitung mundur)
  domain: string;
  /** Tampilkan maskot kartun "Kak Star". */
  maskot: boolean;
}

// ---------- easing & pembantu ----------
const jepit = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const keluar = (t: number) => 1 - Math.pow(1 - jepit(t), 3);
const pantul = (t: number) => {
  t = jepit(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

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
  const id = [...new Set(adegan.filter((a) => a.jenis === 'produk').map((a) => a.produk_id))];
  await Promise.all(
    id.map(async (i) => {
      const p = produk.get(i);
      const img = p?.gambar_url ? await muatGambar(p.gambar_url) : null;
      if (img) foto.set(i, img);
    }),
  );
  return foto;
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

/** Teks rata tengah yang otomatis turun baris & mengecil bila terlalu panjang. */
function teksTengah(
  c: CanvasRenderingContext2D,
  teks: string,
  y: number,
  o: { ukuran: number; font?: 'judul' | 'isi'; tebal?: number; warna: string; lebar?: number; maksBaris?: number },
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
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const tinggi = ukuran * 1.15;
  baris.forEach((b, i) => c.fillText(b, W / 2, y + i * tinggi));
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

// ---------- latar, logo & footer (tampil di semua adegan) ----------
function latar(c: CanvasRenderingContext2D, waktu: number) {
  const g = c.createLinearGradient(0, 0, W * 0.6, H);
  g.addColorStop(0, NAVY[0]);
  g.addColorStop(0.45, NAVY[1]);
  g.addColorStop(1, NAVY[2]);
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  // cahaya emas yang bergerak pelan
  const cx = W * 0.8 + Math.sin(waktu * 0.6) * 120;
  const cy = 260 + Math.cos(waktu * 0.5) * 80;
  const r = c.createRadialGradient(cx, cy, 0, cx, cy, 520);
  r.addColorStop(0, 'rgba(241,210,122,0.30)');
  r.addColorStop(1, 'rgba(241,210,122,0)');
  c.fillStyle = r;
  c.fillRect(0, 0, W, H);
  // kilau kecil
  for (let i = 0; i < 18; i++) {
    const x = (i * 211 + waktu * 22 * ((i % 3) + 1)) % W;
    const y = (i * 383 + waktu * 35 * ((i % 2) + 1)) % H;
    c.fillStyle = `rgba(241,210,122,${0.15 + 0.25 * Math.abs(Math.sin(waktu * 2 + i))})`;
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
  c.fillStyle = EMAS;
  c.fillText(star, x, 200);
  c.fillStyle = '#FFFFFF';
  c.fillText('STAR', x + wStar, 200);
  c.fillStyle = EMAS;
  c.fillText('JASTIP', x + wStar + wStarT, 200);
}

function footer(c: CanvasRenderingContext2D) {
  c.font = '600 32px Inter, sans-serif';
  c.fillStyle = 'rgba(255,255,255,0.72)';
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
  }
  c.globalAlpha *= jepit(p * 2.5);
}

function adeganPembuka(c: CanvasRenderingContext2D, a: AdeganVideo, t: number, aset: AsetVideo) {
  const p = t / 0.7;
  const teks = a.animasi === 'ketik' ? a.teks.slice(0, Math.ceil(a.teks.length * jepit(t / Math.max(0.8, a.durasi * 0.5)))) : a.teks;
  c.save();
  if (a.animasi !== 'ketik') masuk(c, a.animasi, p);
  // Dengan maskot: judul naik ke atas, separuh bawah untuk maskot & balon kata.
  const akhir = teksTengah(c, teks, aset.maskot ? 470 : 820, { ukuran: aset.maskot ? 96 : 108, warna: '#FFFFFF', maksBaris: aset.maskot ? 3 : 4 });
  c.restore();
  c.save();
  c.globalAlpha *= jepit((t - 0.5) / 0.5);
  // garis emas di bawah judul
  c.fillStyle = EMAS;
  const lebar = 260 * keluar((t - 0.4) / 0.6);
  c.fillRect(W / 2 - lebar / 2, akhir + 20, lebar, 8);
  teksTengah(c, a.subteks, akhir + (aset.maskot ? 80 : 110), { ukuran: aset.maskot ? 40 : 46, font: 'isi', tebal: 600, warna: 'rgba(255,255,255,0.8)' });
  c.restore();
}

function adeganProduk(c: CanvasRenderingContext2D, a: AdeganVideo, t: number, aset: AsetVideo) {
  const p = aset.produk.get(a.produk_id);
  const img = aset.fotoProduk.get(a.produk_id);
  const ukuran = 720;
  const x = (W - ukuran) / 2;
  const y = 380;
  c.save();
  masuk(c, a.animasi === 'ketik' ? 'zoom' : a.animasi, t / 0.6);
  // bayangan + bingkai foto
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
  if (img) {
    const zoom = 1.12 - 0.12 * jepit(t / a.durasi); // efek Ken Burns pelan
    const skala = Math.max(ukuran / img.width, ukuran / img.height) * zoom;
    const w = img.width * skala;
    const h = img.height * skala;
    c.drawImage(img, x + (ukuran - w) / 2, y + (ukuran - h) / 2, w, h);
  } else {
    const g = c.createLinearGradient(x, y, x + ukuran, y + ukuran);
    g.addColorStop(0, '#FBF3DC');
    g.addColorStop(1, EMAS_TERANG);
    c.fillStyle = g;
    c.fillRect(x, y, ukuran, ukuran);
    c.font = '300px sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('🎁', W / 2, y + ukuran / 2);
  }
  c.restore();
  c.restore();

  // nama & harga masuk dari bawah
  const q = keluar((t - 0.35) / 0.5);
  c.save();
  c.globalAlpha *= q;
  c.translate(0, (1 - q) * 80);
  const akhir = teksTengah(c, a.teks || p?.nama || '', 1190, { ukuran: 66, warna: '#FFFFFF', maksBaris: 2 });
  if (p) {
    const harga = formatRupiah(hitungHargaJual(p.harga_aed));
    c.font = '800 64px Inter, sans-serif';
    const wh = c.measureText(harga).width + 90;
    const yh = akhir + 30;
    kotakBulat(c, (W - wh) / 2, yh, wh, 104, 52);
    c.fillStyle = EMAS_TERANG;
    c.fill();
    c.fillStyle = NAVY[0];
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(harga, W / 2, yh + 54);
    teksTengah(c, a.subteks || 'sudah termasuk jasa titip', yh + 160, { ukuran: 36, font: 'isi', tebal: 600, warna: 'rgba(255,255,255,0.75)', maksBaris: 2 });
  }
  c.restore();
}

function adeganSlide(c: CanvasRenderingContext2D, a: AdeganVideo, t: number, aset: AsetVideo) {
  const img = aset.slide[a.slide_ke - 1];
  if (!img) return;
  const zoom = 1 + 0.06 * jepit(t / a.durasi);
  c.save();
  c.globalAlpha *= jepit(t / 0.4);
  c.translate(W / 2, H / 2);
  c.scale(zoom, zoom);
  c.drawImage(img, -W / 2, -H / 2, W, H);
  c.restore();
}

function adeganKupon(c: CanvasRenderingContext2D, a: AdeganVideo, t: number, aset: AsetVideo) {
  const k = aset.kupon;
  if (!k) return;
  c.save();
  teksTengah(c, a.teks || 'Mau lebih hemat?', 560, { ukuran: 80, warna: '#FFFFFF', maksBaris: 2 });
  c.restore();
  const s = 0.3 + 0.7 * pantul(t / 0.7);
  const denyut = 1 + 0.025 * Math.sin(t * 6);
  const w = 900;
  const h = 470;
  c.save();
  c.translate(W / 2, 1000);
  c.scale(s * denyut, s * denyut);
  c.rotate(-0.03 * (1 - keluar(t / 0.7)));
  // badan tiket
  c.shadowColor = 'rgba(0,0,0,0.4)';
  c.shadowBlur = 50;
  c.shadowOffsetY = 18;
  kotakBulat(c, -w / 2, -h / 2, w, h, 48);
  const g = c.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
  g.addColorStop(0, EMAS_TERANG);
  g.addColorStop(1, EMAS);
  c.fillStyle = g;
  c.fill();
  c.shadowColor = 'transparent';
  // takik
  c.fillStyle = NAVY[1];
  for (const sx of [-1, 1]) {
    c.beginPath();
    c.arc((sx * w) / 2, 0, 34, 0, Math.PI * 2);
    c.fill();
  }
  // garis putus-putus
  c.setLineDash([22, 14]);
  c.lineWidth = 5;
  c.strokeStyle = NAVY[0];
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
  kilau.addColorStop(0.5, 'rgba(255,255,255,0.55)');
  kilau.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = kilau;
  c.fillRect(-w / 2, -h / 2, w, h);
  c.restore();
  // isi tiket
  c.fillStyle = NAVY[0];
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
  teksTengah(c, a.subteks || 'Masukkan kodenya di halaman checkout', 1340, { ukuran: 40, font: 'isi', tebal: 600, warna: 'rgba(255,255,255,0.8)', maksBaris: 2, lebar: aset.maskot ? W - 400 : undefined });
  c.restore();
}

function adeganHitungMundur(c: CanvasRenderingContext2D, a: AdeganVideo, t: number, aset: AsetVideo) {
  const tayang = new Date(`${aset.tanggal}T12:00:00+07:00`).getTime();
  const n = Math.max(0, Math.ceil((PO_TUTUP.getTime() - tayang) / 864e5));
  const tampil = Math.round(n * keluar(t / 1.2));
  c.save();
  c.globalAlpha *= jepit(t / 0.3);
  c.font = '700 50px Inter, sans-serif';
  c.fillStyle = EMAS_TERANG;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('P O   D I T U T U P   D A L A M', W / 2, 560);
  const s = 1 + 0.05 * Math.sin(t * 8) * jepit((t - 1.2) / 0.2);
  c.translate(W / 2, 860);
  c.scale(s, s);
  c.font = '800 400px "Playfair Display", serif';
  c.fillStyle = '#FFFFFF';
  c.fillText(String(tampil), 0, 0);
  c.restore();
  c.save();
  c.font = '800 84px Inter, sans-serif';
  c.fillStyle = '#FFFFFF';
  c.textAlign = 'center';
  c.fillText('HARI LAGI', W / 2, 1140);
  c.restore();
  c.save();
  c.globalAlpha *= jepit((t - 0.6) / 0.4);
  teksTengah(c, a.teks, 1300, { ukuran: 64, warna: EMAS_TERANG, maksBaris: 2, lebar: aset.maskot ? W - 400 : undefined });
  c.restore();
}

function adeganPenutup(c: CanvasRenderingContext2D, a: AdeganVideo, t: number, aset: AsetVideo) {
  c.save();
  masuk(c, a.animasi === 'ketik' ? 'pop' : a.animasi, t / 0.6);
  c.font = '200px sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('🛍️', W / 2, 560 + Math.sin(t * 4) * 14);
  const akhir = teksTengah(c, a.teks || 'Pesan sekarang!', 800, { ukuran: 100, warna: '#FFFFFF', maksBaris: 3 });
  teksTengah(c, a.subteks, akhir + 40, { ukuran: 44, font: 'isi', tebal: 600, warna: 'rgba(255,255,255,0.8)', maksBaris: 2 });
  c.restore();
  // tombol berdenyut (posisi stiker link IG)
  const q = keluar((t - 0.4) / 0.5);
  const denyut = 1 + 0.04 * Math.sin(t * 7);
  c.save();
  c.globalAlpha *= q;
  c.translate(W / 2, 1270);
  c.scale(denyut, denyut);
  const label = '🔗 PESAN DI SINI';
  c.font = '800 54px Inter, sans-serif';
  const bw = c.measureText(label).width + 120;
  kotakBulat(c, -bw / 2, -60, bw, 120, 60);
  c.fillStyle = EMAS_TERANG;
  c.fill();
  c.fillStyle = NAVY[0];
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(label, 0, 4);
  c.restore();
  c.save();
  c.globalAlpha *= q;
  c.font = '600 36px Inter, sans-serif';
  c.fillStyle = 'rgba(255,255,255,0.8)';
  c.textAlign = 'center';
  c.fillText(aset.domain, W / 2, 1390);
  if (aset.kupon) {
    c.font = '800 46px Inter, sans-serif';
    c.fillStyle = EMAS_TERANG;
    c.fillText(`Kode ${aset.kupon.kode} · hemat ${aset.kupon.diskon_persen}%`, W / 2, 1480);
  }
  c.restore();
}

// ---------- garis waktu ----------
const TRANSISI = 0.35; // detik crossfade antar adegan

export const durasiTotal = (adegan: AdeganVideo[]) => adegan.reduce((s, a) => s + a.durasi, 0);

function gambarAdegan(c: CanvasRenderingContext2D, a: AdeganVideo, t: number, aset: AsetVideo) {
  if (a.jenis === 'slide') return adeganSlide(c, a, t, aset); // slide desain sudah lengkap dengan logo
  logo(c);
  if (a.jenis === 'produk') adeganProduk(c, a, t, aset);
  else if (a.jenis === 'kupon') adeganKupon(c, a, t, aset);
  else if (a.jenis === 'hitung_mundur') adeganHitungMundur(c, a, t, aset);
  else if (a.jenis === 'penutup') adeganPenutup(c, a, t, aset);
  else adeganPembuka(c, a, t, aset);
  if (aset.maskot) maskotAdegan(c, a, t);
  footer(c);
}

/** Maskot "Kak Star" di tiap adegan: posisi & gaya disesuaikan agar tidak menutupi isi. */
function maskotAdegan(c: CanvasRenderingContext2D, a: AdeganVideo, t: number) {
  const muncul = (mulai: number) => (t - mulai) / 0.6;
  switch (a.jenis) {
    case 'pembuka': {
      gambarMaskot(c, { x: 300, y: 1600, tinggi: 560, pose: 'lambai', t, bicara: t > 0.6 && t < a.durasi - 0.3, masuk: muncul(0) });
      balonKata(c, 540, 1110, 470, a.ucapan || 'Halo Kak! 👋 Oleh-oleh asli UAE nih!', 420, 1190, (t - 0.7) / 0.35);
      break;
    }
    case 'produk':
      gambarMaskot(c, { x: 150, y: 1625, tinggi: 330, pose: 'tunjuk', t, masuk: muncul(0.2) });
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
  latar(c, waktu);
  let mulai = 0;
  for (let i = 0; i < adegan.length; i++) {
    const a = adegan[i];
    const selesai = mulai + a.durasi;
    if (waktu < selesai || i === adegan.length - 1) {
      const t = waktu - mulai;
      c.save();
      // memudar keluar di akhir adegan (kecuali adegan terakhir)
      if (i < adegan.length - 1) c.globalAlpha = jepit((selesai - waktu) / TRANSISI);
      gambarAdegan(c, a, t, aset);
      c.restore();
      return;
    }
    mulai = selesai;
  }
}

/** Format rekaman terbaik yang didukung browser ini (utamakan MP4 agar langsung bisa diunggah ke IG). */
export function formatRekaman() {
  const calon = ['video/mp4;codecs=avc1.42E01F', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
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
  o: { rekam?: boolean; ulang?: boolean; onProgres?: (p: number) => void } = {},
): { berhenti: () => void; hasil: Promise<Blob | null> } {
  const c = canvas.getContext('2d')!;
  const total = durasiTotal(adegan) + 0.4; // jeda kecil di akhir
  let rekaman: MediaRecorder | null = null;
  const potongan: Blob[] = [];
  const mime = formatRekaman();
  if (o.rekam) {
    if (!mime) throw new Error('Browser ini belum bisa merekam video. Pakai Chrome terbaru di laptop/HP.');
    const aliran = canvas.captureStream(FPS);
    rekaman = new MediaRecorder(aliran, { mimeType: mime, videoBitsPerSecond: 8_000_000 });
    rekaman.ondataavailable = (e) => e.data.size && potongan.push(e.data);
  }
  let stop = false;
  let id = 0;
  let selesaiOk: (b: Blob | null) => void = () => undefined;
  const hasil = new Promise<Blob | null>((ok) => (selesaiOk = ok));
  const awal = performance.now();

  const akhiri = () => {
    cancelAnimationFrame(id);
    if (rekaman && rekaman.state !== 'inactive') {
      rekaman.onstop = () => selesaiOk(stop ? null : new Blob(potongan, { type: mime!.split(';')[0] }));
      rekaman.stop();
    } else selesaiOk(null);
  };

  const langkah = (kini: number) => {
    if (stop) return akhiri();
    let waktu = (kini - awal) / 1000;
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
