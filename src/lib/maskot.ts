// =========================================================
// Maskot kartun STARJASTIP ("Kak Star") untuk video Raka.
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

function lengan(c: CanvasRenderingContext2D, bahuX: number, bahuY: number, sudut: number, R: Rupa) {
  const panjang = 25;
  const ux = bahuX + Math.cos(sudut) * panjang;
  const uy = bahuY + Math.sin(sudut) * panjang;
  c.strokeStyle = R.baju;
  c.lineWidth = 8;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(bahuX, bahuY);
  c.lineTo(ux, uy);
  c.stroke();
  c.fillStyle = R.kulit;
  c.beginPath();
  c.arc(ux, uy, 4.6, 0, Math.PI * 2);
  c.fill();
  return [ux, uy] as const;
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

/** Gambar maskot. Kembalikan posisi kepala (piksel) untuk menaruh balon kata. */
export function gambarMaskot(c: CanvasRenderingContext2D, o: OpsiMaskot) {
  const R = o.rupa ?? RUPA_MASKOT;
  const s = o.tinggi / 100;
  const m = keluar(o.masuk ?? 1);
  const geserMasuk = (1 - m) * (o.cermin ? 1 : -1) * 600;
  const lompat = o.pose === 'loncat' ? -Math.abs(Math.sin(o.t * 6)) * 12 : o.pose === 'sorak' ? -Math.abs(Math.sin(o.t * 7)) * 4 : 0;
  const goyang = Math.sin(o.t * 2.2) * 0.03;

  c.save();
  c.globalAlpha *= jepit(m * 1.5);
  c.translate(o.x + geserMasuk, o.y);
  c.scale(s * (o.cermin ? -1 : 1), s);

  // bayangan (tidak ikut melompat)
  c.fillStyle = 'rgba(0,0,0,0.28)';
  c.beginPath();
  c.ellipse(0, 0, 24 + lompat * 0.6, 4.5, 0, 0, Math.PI * 2);
  c.fill();

  c.translate(0, lompat);
  c.rotate(goyang);

  // kaki & sepatu
  c.fillStyle = R.sepatu;
  for (const kx of [-8, 8]) {
    c.fillRect(kx - 3, -14, 6, 12);
    c.beginPath();
    c.ellipse(kx + 1.5, -1.5, 6, 3, 0, 0, Math.PI * 2);
    c.fill();
  }

  // lengan belakang (kiri) digambar sebelum badan
  const [sKanan, sKiri] = sudutLengan(o.pose, o.t);
  lengan(c, -13, -54, sKiri, R);

  // gamis (badan)
  const g = c.createLinearGradient(0, -60, 0, -12);
  g.addColorStop(0, R.bajuTerang);
  g.addColorStop(1, R.baju);
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(-15, -58);
  c.quadraticCurveTo(0, -62, 15, -58);
  c.lineTo(23, -12);
  c.quadraticCurveTo(0, -8, -23, -12);
  c.closePath();
  c.fill();
  if (R.rambut) {
    // kaos: kerah putih & leher
    c.strokeStyle = '#FFFFFF';
    c.lineWidth = 1.6;
    c.beginPath();
    c.arc(0, -59, 6, 0.15 * Math.PI, 0.85 * Math.PI);
    c.stroke();
    c.fillStyle = R.kulit;
    c.fillRect(-4, -62, 8, 5);
  } else {
    // sabuk emas & bintang
    c.fillStyle = R.hijab;
    c.fillRect(-18, -37, 36, 3.5);
    bintang(c, 0, -46, 4.5, R.hijab);
  }

  // hijab (belakang + menjuntai ke bahu)
  if (!R.rambut) {
  c.fillStyle = R.hijab;
  c.beginPath();
  c.arc(0, -76, 19.5, Math.PI, 0);
  c.lineTo(21, -60);
  c.quadraticCurveTo(22, -50, 14, -48);
  c.quadraticCurveTo(0, -44, -14, -48);
  c.quadraticCurveTo(-22, -50, -21, -60);
  c.closePath();
  c.fill();
  c.strokeStyle = R.hijabGelap;
  c.lineWidth = 1.2;
  c.beginPath();
  c.moveTo(-12, -52);
  c.quadraticCurveTo(0, -49, 12, -52);
  c.stroke();
  }

  // wajah
  c.fillStyle = R.kulit;
  c.beginPath();
  c.ellipse(0, -73, 13, 14, 0, 0, Math.PI * 2);
  c.fill();
  if (R.rambut) {
    // telinga + rambut pendek dengan poni
    c.fillStyle = R.kulit;
    for (const tx of [-13, 13]) {
      c.beginPath();
      c.arc(tx, -73, 2.8, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = R.hijab;
    c.beginPath();
    c.ellipse(0, -81, 14.5, 9.5, 0, Math.PI, 0);
    c.lineTo(14, -77);
    c.quadraticCurveTo(4, -83, -6, -80);
    c.quadraticCurveTo(-11, -79, -14, -76);
    c.closePath();
    c.fill();
  } else {
    // lipatan hijab di dahi
    c.fillStyle = R.hijab;
    c.beginPath();
    c.ellipse(0, -87, 14, 5, 0, 0, Math.PI * 2);
    c.fill();
  }
  if (o.pose === 'bingung') {
    // alis miring tanda bingung
    c.strokeStyle = '#1F2937';
    c.lineWidth = 1.3;
    c.beginPath();
    c.moveTo(-8, -80);
    c.lineTo(-2.5, -79);
    c.moveTo(2.5, -81.5);
    c.lineTo(8, -79.5);
    c.stroke();
  }

  // mata (berkedip tiap ±3 detik)
  const kedip = o.t % 3.2 > 3.05 ? 0.15 : 1;
  c.fillStyle = '#1F2937';
  for (const ex of [-5, 5]) {
    c.beginPath();
    c.ellipse(ex, -75, 1.9, 2.3 * kedip, 0, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = '#FFFFFF';
  if (kedip === 1)
    for (const ex of [-4.4, 5.6]) {
      c.beginPath();
      c.arc(ex, -75.8, 0.7, 0, Math.PI * 2);
      c.fill();
    }
  // pipi
  c.fillStyle = R.pipi;
  for (const px of [-8.5, 8.5]) {
    c.beginPath();
    c.arc(px, -69.5, 2.6, 0, Math.PI * 2);
    c.fill();
  }
  // mulut: bergerak saat bicara, senyum saat diam
  if (o.bicara) {
    c.fillStyle = '#9F1239';
    c.beginPath();
    c.ellipse(0, -66.5, 3, 0.8 + 2.2 * Math.abs(Math.sin(o.t * 13)), 0, 0, Math.PI * 2);
    c.fill();
  } else if (o.pose === 'makan') {
    // mengunyah + noda cokelat di sudut bibir
    c.fillStyle = '#9F1239';
    c.beginPath();
    c.ellipse(0, -66.5, 2.6 + Math.abs(Math.sin(o.t * 9)) * 0.8, 1.1, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#5B3A1E';
    c.beginPath();
    c.arc(3.8, -65.5, 1, 0, Math.PI * 2);
    c.fill();
  } else if (o.pose === 'bingung') {
    c.fillStyle = '#9F1239';
    c.beginPath();
    c.arc(1.5, -66.5, 1.6, 0, Math.PI * 2);
    c.fill();
  } else {
    c.strokeStyle = '#9F1239';
    c.lineWidth = 1.4;
    c.beginPath();
    c.arc(0, -69, 4, 0.2 * Math.PI, 0.8 * Math.PI);
    c.stroke();
  }

  // lengan depan (kanan)
  const [hx, hy] = lengan(c, 13, -54, sKanan, R);
  if (o.pose === 'makan') {
    // batang cokelat berbungkus emas di tangan
    c.save();
    c.translate(hx, hy);
    c.rotate(-0.6);
    c.fillStyle = '#5B3A1E';
    c.fillRect(-3, -13, 6.5, 10);
    c.strokeStyle = '#3B2212';
    c.lineWidth = 0.6;
    c.strokeRect(-3, -13, 6.5, 10);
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
      const y = o.y + (lompat - 108 - i * 10 + Math.sin(o.t * 3 + i * 1.5) * 4) * s;
      c.globalAlpha = 0.6 + 0.4 * Math.abs(Math.sin(o.t * 2 + i));
      c.strokeText('?', x, y);
      c.fillText('?', x, y);
    }
    c.restore();
  }

  return { kepalaX: o.x + geserMasuk + (o.cermin ? -1 : 1) * 0, kepalaY: o.y + (lompat - 80) * s };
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
