// =========================================================
// Maskot STARJASTIP ("Kak Star") bergaya figur mainan balok untuk poster & video Raka.
// Digambar langsung di canvas (tanpa gambar luar), warna brand navy + emas.
// Satuan lokal: tinggi tubuh 100 (kaki di y=0, puncak kepala di y≈-100).
// =========================================================

export type PoseMaskot = 'diam' | 'lambai' | 'tunjuk' | 'sorak' | 'loncat' | 'makan' | 'bingung';

export interface Rupa {
  kulit: string;
  hijab: string; // warna hijab, atau warna rambut jika rambut = true
  hijabGelap: string;
  baju: string;
  bajuTerang: string;
  sepatu: string;
  pipi: string;
  /** true = berambut pendek (tanpa hijab). */
  rambut?: boolean;
}

export const RUPA_MASKOT: Rupa = {
  kulit: '#E8B98A',
  hijab: '#D4A93A',
  hijabGelap: '#A9831F',
  baju: '#16305C',
  bajuTerang: '#1F4280',
  sepatu: '#0B1630',
  pipi: 'rgba(244,114,182,0.45)',
};

/** Tokoh kedua untuk adegan drama: teman laki-laki berambut pendek, kaos hijau toska. */
export const RUPA_TEMAN: Rupa = {
  kulit: '#D9A273',
  hijab: '#2B1B12',
  hijabGelap: '#1A0F09',
  baju: '#0F766E',
  bajuTerang: '#14B8A6',
  sepatu: '#1F2937',
  pipi: 'rgba(244,114,182,0.30)',
  rambut: true,
};

interface OpsiMaskot {
  x: number; // posisi kaki (piksel canvas)
  y: number;
  tinggi: number; // tinggi badan dalam piksel
  pose: PoseMaskot;
  t: number; // detik sejak adegan mulai (untuk animasi)
  bicara?: boolean; // mulut bergerak
  cermin?: boolean; // menghadap kiri (mis. menunjuk ke kiri)
  masuk?: number; // 0..1 progres masuk dari samping
  /** Rupa tokoh (default Kak Star). */
  rupa?: Rupa;
}

const jepit = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const keluar = (t: number) => 1 - Math.pow(1 - jepit(t), 3);

/** Sudut lengan (radian, 0 = kanan, π/2 = bawah) untuk lengan kanan & kiri. */
function sudutLengan(pose: PoseMaskot, t: number): [number, number] {
  const ayun = Math.sin(t * 2.2) * 0.05;
  switch (pose) {
    case 'lambai':
      return [-Math.PI / 2 + 0.55 + Math.sin(t * 9) * 0.38, Math.PI / 2 + 0.25 + ayun];
    case 'makan': {
      // tangan kanan bergantian menyuapkan cokelat ke mulut
      const suap = 0.5 + 0.5 * Math.sin(t * 3.2);
      return [-2.35 + (1 - suap) * 1.5, Math.PI / 2 + 0.25 + ayun];
    }
    case 'bingung':
      // garuk-garuk kepala
      return [-Math.PI / 2 - 0.35 + Math.sin(t * 10) * 0.12, Math.PI / 2 + 0.3 + ayun];
    case 'tunjuk':
      return [-0.55 + Math.sin(t * 3) * 0.06, Math.PI / 2 + 0.25 + ayun];
    case 'sorak':
    case 'loncat':
      return [-Math.PI / 2 + 0.55 + Math.sin(t * 7) * 0.15, -Math.PI / 2 - 0.55 - Math.sin(t * 7) * 0.15];
    default:
      return [Math.PI / 2 - 0.25 + ayun, Math.PI / 2 + 0.25 - ayun];
  }
}

/** Kotak bersudut sedikit membulat (gaya mainan balok plastik). */
function balok(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r = 1.6) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

/** Kilap plastik: garis terang tipis di sisi kiri balok. */
function kilap(c: CanvasRenderingContext2D, x: number, y: number, h: number) {
  c.fillStyle = 'rgba(255,255,255,0.28)';
  c.fillRect(x, y, 1.6, h);
}

/** Lengan balok + tangan kotak. Kembalikan posisi tangan. */
function lengan(c: CanvasRenderingContext2D, bahuX: number, bahuY: number, sudut: number, R: Rupa) {
  const panjang = 22;
  c.save();
  c.translate(bahuX, bahuY);
  c.rotate(sudut - Math.PI / 2);
  balok(c, -4.2, -2, 8.4, panjang, 2.2);
  c.fillStyle = R.baju;
  c.fill();
  c.fillStyle = 'rgba(255,255,255,0.18)';
  c.fillRect(-3.4, 0, 1.4, panjang - 4);
  // pergelangan + tangan kotak
  c.fillStyle = R.kulit;
  balok(c, -2.4, panjang - 2, 4.8, 2.6, 0.6);
  c.fill();
  balok(c, -4, panjang + 0.2, 8, 7, 1.8);
  c.fill();
  c.fillStyle = 'rgba(0,0,0,0.18)';
  c.fillRect(-1, panjang + 2, 2, 4); // celah genggaman
  c.restore();
  return [bahuX + Math.cos(sudut) * (panjang + 3), bahuY + Math.sin(sudut) * (panjang + 3)] as const;
}

function bintang(c: CanvasRenderingContext2D, cx: number, cy: number, r: number, warna: string) {
  c.fillStyle = warna;
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 === 0 ? r : r * 0.45;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    c.lineTo(cx + rr * Math.cos(a), cy + rr * Math.sin(a));
  }
  c.closePath();
  c.fill();
}

/**
 * Gambar maskot bergaya figur mainan balok (kepala kotak, badan trapesium,
 * lengan & kaki balok, tangan kotak). Kembalikan posisi kepala untuk balon kata.
 */
export function gambarMaskot(c: CanvasRenderingContext2D, o: OpsiMaskot) {
  const R = o.rupa ?? RUPA_MASKOT;
  const s = o.tinggi / 100;
  const m = keluar(o.masuk ?? 1);
  const geserMasuk = (1 - m) * (o.cermin ? 1 : -1) * 600;
  const lompat = o.pose === 'loncat' ? -Math.abs(Math.sin(o.t * 6)) * 12 : o.pose === 'sorak' ? -Math.abs(Math.sin(o.t * 7)) * 4 : 0;
  const goyang = Math.sin(o.t * 2.2) * 0.025;
  const langkah = o.pose === 'loncat' || o.pose === 'sorak' ? Math.sin(o.t * 7) * 3 : 0;
  const celana = R.rambut ? '#1E3A5F' : R.baju; // teman: celana jeans; Kak Star: gamis panjang

  c.save();
  c.globalAlpha *= jepit(m * 1.5);
  c.translate(o.x + geserMasuk, o.y);
  c.scale(s * (o.cermin ? -1 : 1), s);

  // bayangan (tidak ikut melompat)
  c.fillStyle = 'rgba(0,0,0,0.28)';
  c.beginPath();
  c.ellipse(0, 0, 22 + lompat * 0.6, 4, 0, 0, Math.PI * 2);
  c.fill();

  c.translate(0, lompat);
  c.rotate(goyang);

  // kaki balok + sepatu
  for (const [kx, d] of [
    [-8, langkah],
    [8, -langkah],
  ] as const) {
    c.fillStyle = celana;
    balok(c, kx - 7.2, -30 + d * 0.3, 14.4, 27, 1.4);
    c.fill();
    kilap(c, kx - 6.2, -28 + d * 0.3, 22);
    c.fillStyle = R.sepatu;
    balok(c, kx - 7.6, -4, 15.2, 4.5, 1.2);
    c.fill();
  }
  // pinggul + garis kaki
  c.fillStyle = R.rambut ? '#16304D' : R.bajuTerang;
  balok(c, -16, -36, 32, 7.5, 1.4);
  c.fill();
  c.fillStyle = 'rgba(0,0,0,0.25)';
  c.fillRect(-0.6, -29, 1.2, 25);

  // lengan belakang (kiri) di belakang badan
  const [sKanan, sKiri] = sudutLengan(o.pose, o.t);
  lengan(c, -15, -56, sKiri, R);

  // badan trapesium
  const g = c.createLinearGradient(-17, -60, 17, -36);
  g.addColorStop(0, R.bajuTerang);
  g.addColorStop(1, R.baju);
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(-12.5, -61);
  c.lineTo(12.5, -61);
  c.lineTo(17, -36);
  c.lineTo(-17, -36);
  c.closePath();
  c.fill();
  c.fillStyle = 'rgba(255,255,255,0.22)';
  c.beginPath();
  c.moveTo(-12, -60);
  c.lineTo(-10.2, -60);
  c.lineTo(-14.6, -37);
  c.lineTo(-16.3, -37);
  c.closePath();
  c.fill();
  if (R.rambut) {
    // kaos: kerah V putih + saku
    c.strokeStyle = '#FFFFFF';
    c.lineWidth = 1.8;
    c.beginPath();
    c.moveTo(-5, -61);
    c.lineTo(0, -55);
    c.lineTo(5, -61);
    c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.45)';
    c.lineWidth = 1;
    c.strokeRect(4, -51, 6, 6);
  } else {
    // sabuk emas + lencana bintang
    c.fillStyle = R.hijab;
    c.fillRect(-16.4, -41, 32.8, 3.4);
    bintang(c, 0, -50, 5, R.hijab);
  }

  // leher
  c.fillStyle = R.kulit;
  balok(c, -4.5, -64.5, 9, 4.5, 0.8);
  c.fill();

  // hijab balok (di belakang wajah) atau rambut balok
  if (!R.rambut) {
    c.fillStyle = R.hijab;
    balok(c, -16.5, -96, 33, 38, 5);
    c.fill();
    c.fillStyle = R.hijabGelap;
    c.fillRect(-16.5, -64, 33, 2.4); // lipatan bawah hijab
    kilap(c, -15, -92, 26);
  }

  // kepala kotak + "kancing" di atas (khas figur mainan)
  c.fillStyle = R.rambut ? R.kulit : R.hijab;
  balok(c, -6, -99.5, 12, 4.5, 1);
  c.fill();
  c.fillStyle = R.kulit;
  if (R.rambut) {
    balok(c, -12.5, -90, 25, 26, 4);
    c.fill();
    kilap(c, -11, -87, 18);
    // rambut balok dengan poni miring
    c.fillStyle = R.hijab;
    balok(c, -14, -95.5, 28, 11, 3);
    c.fill();
    c.beginPath();
    c.moveTo(-14, -86);
    c.lineTo(4, -86);
    c.lineTo(-6, -81);
    c.lineTo(-14, -80);
    c.closePath();
    c.fill();
    c.fillRect(10.5, -88, 3.5, 9); // cambang
  } else {
    // wajah di dalam bingkai hijab
    balok(c, -11, -89, 22, 23.5, 3.5);
    c.fill();
    c.fillStyle = R.hijab;
    balok(c, -12, -92, 24, 5, 2); // lipatan dahi
    c.fill();
  }

  // wajah (gaya cetak: mata titik, alis tebal pendek)
  const yM = R.rambut ? -77.5 : -78;
  if (o.pose === 'bingung') {
    c.strokeStyle = '#1F2937';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(-7.5, yM - 5);
    c.lineTo(-2.5, yM - 4);
    c.moveTo(2.5, yM - 6.5);
    c.lineTo(7.5, yM - 4.5);
    c.stroke();
  } else {
    c.fillStyle = '#1F2937';
    c.fillRect(-7.5, yM - 5.2, 4.6, 1.3);
    c.fillRect(2.9, yM - 5.2, 4.6, 1.3);
  }
  const kedip = o.t % 3.2 > 3.05 ? 0.15 : 1;
  c.fillStyle = '#111827';
  for (const ex of [-5, 5]) {
    c.beginPath();
    c.ellipse(ex, yM, 1.7, 2.2 * kedip, 0, 0, Math.PI * 2);
    c.fill();
  }
  if (kedip === 1) {
    c.fillStyle = '#FFFFFF';
    for (const ex of [-4.4, 5.6]) {
      c.beginPath();
      c.arc(ex, yM - 0.8, 0.6, 0, Math.PI * 2);
      c.fill();
    }
  }
  c.fillStyle = R.pipi;
  for (const px of [-8, 8]) {
    balok(c, px - 2.2, yM + 3.5, 4.4, 2.4, 1.2);
    c.fill();
  }
  // mulut
  const yMulut = yM + 8.5;
  if (o.bicara) {
    c.fillStyle = '#111827';
    c.beginPath();
    c.moveTo(-4, yMulut - 1);
    c.lineTo(4, yMulut - 1);
    c.quadraticCurveTo(4, yMulut + 1 + 3.2 * Math.abs(Math.sin(o.t * 13)), 0, yMulut + 1.4 + 3.2 * Math.abs(Math.sin(o.t * 13)));
    c.quadraticCurveTo(-4, yMulut + 1 + 3.2 * Math.abs(Math.sin(o.t * 13)), -4, yMulut - 1);
    c.fill();
  } else if (o.pose === 'makan') {
    c.fillStyle = '#111827';
    balok(c, -3, yMulut - 0.5, 6 + Math.abs(Math.sin(o.t * 9)), 2, 1);
    c.fill();
    c.fillStyle = '#5B3A1E';
    c.fillRect(4, yMulut, 1.8, 1.8);
  } else if (o.pose === 'bingung') {
    c.strokeStyle = '#111827';
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(-3.5, yMulut + 1);
    c.lineTo(-1, yMulut - 0.5);
    c.lineTo(1.5, yMulut + 1);
    c.lineTo(4, yMulut - 0.5);
    c.stroke();
  } else {
    c.strokeStyle = '#111827';
    c.lineWidth = 1.5;
    c.beginPath();
    c.arc(0, yMulut - 3, 4.2, 0.2 * Math.PI, 0.8 * Math.PI);
    c.stroke();
  }

  // lengan depan (kanan)
  const [hx, hy] = lengan(c, 15, -56, sKanan, R);
  if (o.pose === 'makan') {
    // batang cokelat berbungkus emas di tangan
    c.save();
    c.translate(hx, hy);
    c.rotate(-0.6);
    c.fillStyle = '#5B3A1E';
    c.fillRect(-3, -13, 6.5, 10);
    c.fillStyle = '#D4A93A';
    c.fillRect(-3.4, -4, 7.3, 8);
    c.restore();
  }
  c.restore();

  if (o.pose === 'bingung') {
    // tanda tanya melayang di atas kepala
    const dx = (o.cermin ? -1 : 1) * 22 * s;
    c.save();
    c.font = `900 ${Math.round(26 * s)}px Inter, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#FFFFFF';
    c.strokeStyle = 'rgba(0,0,0,0.35)';
    c.lineWidth = 2 * s;
    for (let i = 0; i < 2; i++) {
      const x = o.x + geserMasuk + dx + i * 14 * s * (o.cermin ? -1 : 1);
      const y = o.y + (lompat - 112 - i * 10 + Math.sin(o.t * 3 + i * 1.5) * 4) * s;
      c.globalAlpha = 0.6 + 0.4 * Math.abs(Math.sin(o.t * 2 + i));
      c.strokeText('?', x, y);
      c.fillText('?', x, y);
    }
    c.restore();
  }

  return { kepalaX: o.x + geserMasuk, kepalaY: o.y + (lompat - 82) * s };
}

/** Balon kata putih dengan ekor yang menunjuk ke (ekorX, ekorY). */
export function balonKata(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  lebar: number,
  teks: string,
  ekorX: number,
  ekorY: number,
  muncul = 1,
) {
  if (!teks) return;
  c.save();
  c.globalAlpha *= jepit(muncul);
  const s = 0.6 + 0.4 * keluar(muncul);
  c.translate(x + lebar / 2, y);
  c.scale(s, s);
  c.translate(-(x + lebar / 2), -y);
  c.font = '700 40px Inter, sans-serif';
  // bungkus teks
  const kata = teks.split(/\s+/);
  const baris: string[] = [];
  let kini = '';
  for (const k of kata) {
    const coba = kini ? `${kini} ${k}` : k;
    if (c.measureText(coba).width > lebar - 60 && kini) {
      baris.push(kini);
      kini = k;
    } else kini = coba;
  }
  if (kini) baris.push(kini);
  const tinggi = baris.length * 50 + 40;
  // ekor
  c.fillStyle = '#FFFFFF';
  c.beginPath();
  c.moveTo(x + 40, y + tinggi - 6);
  c.lineTo(ekorX, ekorY);
  c.lineTo(x + 100, y + tinggi - 6);
  c.closePath();
  c.fill();
  // badan balon
  c.shadowColor = 'rgba(0,0,0,0.3)';
  c.shadowBlur = 24;
  c.shadowOffsetY = 8;
  c.beginPath();
  const r = 34;
  c.moveTo(x + r, y);
  c.arcTo(x + lebar, y, x + lebar, y + tinggi, r);
  c.arcTo(x + lebar, y + tinggi, x, y + tinggi, r);
  c.arcTo(x, y + tinggi, x, y, r);
  c.arcTo(x, y, x + lebar, y, r);
  c.closePath();
  c.fill();
  c.shadowColor = 'transparent';
  c.fillStyle = '#081530';
  c.textAlign = 'left';
  c.textBaseline = 'middle';
  baris.forEach((b, i) => c.fillText(b, x + 30, y + 40 + i * 50));
  c.restore();
}
