import { useCallback, useEffect, useRef, useState } from 'react';
import { KARYAWAN_AI } from '../../../config/kantorAi';

// =========================================================
// "Otak" ruang kantor: denah, rute jalan, rapat, obrolan.
// Dipakai tampilan 2D (RuangKantor) maupun 3D (Kantor3D).
//
// Koordinat denah: x (kiri→kanan, ±0..100), y (dinding belakang 40 → depan 96).
// Dunia 3D: X = (x-50)·0.2, Z = (y-40)·0.25.
//
//  ┌───────────────┬──────── jendela ────────┬────────────────┐
//  │ RUANG MANAJER │                          │  RUANG MEETING │
//  │  (Bima)       │   ▣ meja sharing ▣       │   ( meja oval) │
//  └──────pintu────┘                          └────pintu───────┘
//  ─────────────────────────── lorong ────────────────────────────
//      sofa        🎲 pojok ice breaking            ☕ bar kopi
// =========================================================

export type Mode = 'duduk' | 'rapat' | 'jalan' | 'singgah';
export interface Posisi {
  x: number;
  y: number;
  dur: number; // detik untuk berjalan ke titik ini
  mode: Mode; // duduk = di meja kerja (mengetik) · rapat = duduk santai (meeting/sofa)
  hadap: 1 | -1; // 2D: menghadap kanan/kiri
  sudut: number; // 3D: arah hadap saat diam (0 = ke kamera, π = ke dinding belakang)
  belakang: boolean; // 2D: tampak punggung
}
export interface Titik {
  x: number;
  y: number;
}

export const NAMA = KARYAWAN_AI.map((k) => k.nama as string);

// ---------------------------------------------------------
// Denah
// ---------------------------------------------------------
export interface Ruang {
  x1: number;
  x2: number;
  y1: number;
  y2: number;
  pintu: [number, number];
}
export const RUANG_MANAJER: Ruang = { x1: -5, x2: 26, y1: 40, y2: 66, pintu: [18, 24] };
export const RUANG_MEETING: Ruang = { x1: 70, x2: 105, y1: 40, y2: 66, pintu: [74, 80] };
export const MEJA_SHARING = { x1: 34, x2: 62, y1: 58, y2: 66 };
export const MEJA_MANAJER: Titik = { x: 12, y: 52 };
export const MEJA_MEETING = { x: 84, y: 53, rx: 5.5, ry: 4 };
/** Area santai di depan: sofa (kiri), pojok ice breaking (tengah), bar kopi (kanan). */
export const SOFA = { x1: 17, x2: 22, y1: 79, y2: 89 };
export const BAR_KOPI = { x1: 72, x2: 86, y1: 86, y2: 90 };
export const ICE = { x: 46, y: 84, rx: 5.75, ry: 4.6 };

const RAPAT_RX = 8.5;
const RAPAT_RY = 6.5;
export const JUMLAH_KURSI_RAPAT = 10;
const sudutRapat = (i: number) => Math.PI / 2 + (i * 2 * Math.PI) / JUMLAH_KURSI_RAPAT; // 0 = depan, 5 = belakang

/** Arah hadap 3D dari titik a ke titik b. */
export const sudutKe = (a: Titik, b: Titik) => Math.atan2((b.x - a.x) * 0.2, (b.y - a.y) * 0.25);

const SIMPUL: Record<string, Titik> = {
  // lorong depan
  k0: { x: 9, y: 76 },
  k1: { x: 21, y: 76 },
  k2: { x: 30, y: 76 },
  k3: { x: 41, y: 76 },
  k4: { x: 48, y: 76 },
  k5: { x: 55, y: 76 },
  k6: { x: 66, y: 76 },
  k7: { x: 77, y: 76 },
  k8: { x: 86, y: 76 },
  // ruang manajer
  dm: { x: 21, y: 70 },
  mi: { x: 21, y: 61 },
  mb: { x: 22, y: 47 },
  kb: { x: 12, y: 47 }, // kursi Bima
  // meja sharing
  tl: { x: 30, y: 62 },
  tr: { x: 66, y: 62 },
  bl: { x: 30, y: 49 },
  br: { x: 66, y: 49 },
  b1: { x: 37.5, y: 49 },
  b2: { x: 44.5, y: 49 },
  b3: { x: 51.5, y: 49 },
  b4: { x: 58.5, y: 49 },
  s1: { x: 37.5, y: 54 },
  s2: { x: 44.5, y: 54 },
  s3: { x: 51.5, y: 54 },
  s4: { x: 58.5, y: 54 },
  f1: { x: 37.5, y: 70 },
  f2: { x: 44.5, y: 70 },
  f3: { x: 51.5, y: 70 },
  f4: { x: 58.5, y: 70 },
  // tempat singgah
  w1: { x: 40, y: 44 },
  w2: { x: 56, y: 44 },
  wb: { x: 91, y: 45 },
  // area santai
  ko1: { x: 76, y: 83 },
  ko2: { x: 82, y: 83 },
  sa: { x: 27, y: 80 },
  so1: { x: 23, y: 82 },
  so2: { x: 23, y: 86 },
  il: { x: 38, y: 80 },
  ir: { x: 54, y: 80 },
  il2: { x: 38, y: 89 },
  ir2: { x: 54, y: 89 },
  // ruang meeting
  dr: { x: 77, y: 70 },
  ri: { x: 77, y: 61 },
};
// Bean bag pojok ice breaking (i0 di belakang, lalu searah jarum jam)
for (let i = 0; i < 5; i++) {
  const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
  SIMPUL[`i${i}`] = { x: ICE.x + ICE.rx * Math.cos(a), y: ICE.y + ICE.ry * Math.sin(a) };
}
// Lingkar di sekitar meja meeting (r0..r9) & kursinya (m0..m9)
for (let i = 0; i < JUMLAH_KURSI_RAPAT; i++) {
  const a = sudutRapat(i);
  SIMPUL[`r${i}`] = { x: MEJA_MEETING.x + 12 * Math.cos(a), y: MEJA_MEETING.y + 9.5 * Math.sin(a) };
  SIMPUL[`m${i}`] = { x: MEJA_MEETING.x + RAPAT_RX * Math.cos(a), y: MEJA_MEETING.y + RAPAT_RY * Math.sin(a) };
}
export const SIMPUL_DENAH = SIMPUL;

const SISI: [string, string][] = [
  ['k0', 'k1'],
  ['k1', 'k2'],
  ['k2', 'k3'],
  ['k3', 'k4'],
  ['k4', 'k5'],
  ['k5', 'k6'],
  ['k6', 'k7'],
  ['k7', 'k8'],
  ['k1', 'dm'],
  ['dm', 'mi'],
  ['mi', 'mb'],
  ['mb', 'kb'],
  ['k2', 'tl'],
  ['tl', 'bl'],
  ['k6', 'tr'],
  ['tr', 'br'],
  ['bl', 'b1'],
  ['b1', 'b2'],
  ['b2', 'b3'],
  ['b3', 'b4'],
  ['b4', 'br'],
  ['b1', 's1'],
  ['b2', 's2'],
  ['b3', 's3'],
  ['b4', 's4'],
  ['k3', 'f1'],
  ['k4', 'f2'],
  ['k4', 'f3'],
  ['k5', 'f4'],
  ['b1', 'w1'],
  ['b4', 'w2'],
  ['k7', 'ko1'],
  ['k8', 'ko2'],
  ['ko1', 'ko2'],
  ['k1', 'sa'],
  ['k2', 'sa'],
  ['sa', 'so1'],
  ['sa', 'so2'],
  ['k3', 'il'],
  ['k5', 'ir'],
  ['k4', 'i0'],
  ['il', 'i4'],
  ['ir', 'i1'],
  ['il', 'il2'],
  ['ir', 'ir2'],
  ['il2', 'i3'],
  ['ir2', 'i2'],
  ['k7', 'dr'],
  ['dr', 'ri'],
  ['ri', 'r0'],
  ['ri', 'r1'],
  ['r6', 'wb'],
];
for (let i = 0; i < JUMLAH_KURSI_RAPAT; i++) {
  SISI.push([`r${i}`, `r${(i + 1) % JUMLAH_KURSI_RAPAT}`]);
  SISI.push([`r${i}`, `m${i}`]);
}

const TETANGGA: Record<string, string[]> = {};
for (const [a, b] of SISI) {
  (TETANGGA[a] ??= []).push(b);
  (TETANGGA[b] ??= []).push(a);
}
const jarak = (a: Titik, b: Titik) => Math.hypot(a.x - b.x, (a.y - b.y) * 1.25);

/** Rute terpendek antar-simpul (Dijkstra kecil). Hasil tanpa simpul awal. */
export function cariRute(dari: string, ke: string): string[] {
  if (dari === ke) return [];
  const dist: Record<string, number> = { [dari]: 0 };
  const asal: Record<string, string> = {};
  const sisa = new Set(Object.keys(SIMPUL));
  while (sisa.size) {
    let u = '';
    for (const s of sisa) if (dist[s] !== undefined && (u === '' || dist[s] < dist[u])) u = s;
    if (!u || u === ke) break;
    sisa.delete(u);
    for (const v of TETANGGA[u] ?? []) {
      const d = dist[u] + jarak(SIMPUL[u], SIMPUL[v]);
      if (dist[v] === undefined || d < dist[v]) {
        dist[v] = d;
        asal[v] = u;
      }
    }
  }
  if (dist[ke] === undefined) return [ke];
  const rute: string[] = [];
  for (let s = ke; s !== dari; s = asal[s]) rute.unshift(s);
  return rute;
}

// ---------------------------------------------------------
// Tempat duduk
// ---------------------------------------------------------
export const KURSI_KERJA: Record<string, string> = {
  Bima: 'kb',
  Sekar: 's1',
  Arka: 's2',
  Laras: 's3',
  Nadia: 's4',
  Dimas: 'f1',
  Putri: 'f2',
  Rani: 'f3',
  Raka: 'f4',
};
const KURSI_RAPAT: Record<string, string> = {
  Bima: 'm5', // kepala rapat, menghadap tim
  Laras: 'm1',
  Arka: 'm2',
  Sekar: 'm3',
  Raka: 'm4',
  Nadia: 'm6',
  Dimas: 'm7',
  Putri: 'm8',
  Rani: 'm0',
};
/** Simpul untuk menghampiri meja seseorang (berdiri di belakang/dekat kursinya). */
const DEKAT_KURSI: Record<string, string> = { kb: 'mb', s1: 'b1', s2: 'b2', s3: 'b3', s4: 'b4', f1: 'k3', f2: 'k4', f3: 'k4', f4: 'k5' };

/** Arah hadap saat tiba di suatu simpul. */
function sikap(id: string): Pick<Posisi, 'sudut' | 'hadap' | 'belakang'> {
  const p = SIMPUL[id];
  let sudut = 0;
  if (/^f\d$/.test(id) || id === 'w1' || id === 'w2' || id === 'wb') sudut = Math.PI;
  else if (id === 'so1' || id === 'so2') sudut = Math.PI / 2;
  else if (/^i\d$/.test(id)) sudut = sudutKe(p, ICE);
  else if (/^m\d$/.test(id)) sudut = sudutKe(p, MEJA_MEETING);
  const belakang = Math.cos(sudut) < -0.2;
  const hadap: 1 | -1 = Math.sin(sudut) < -0.1 ? -1 : 1;
  return { sudut, hadap, belakang };
}

// ---------------------------------------------------------
// Kalimat
// ---------------------------------------------------------
const SINGGAH: Record<string, string[]> = {
  w1: ['🏙️ Burj Khalifa cerah hari ini', '✈️ Pesawat jastip lewat!'],
  w2: ['🌇 Pemandangannya bagus', '🛫 Kapan terbang lagi ya'],
  ko1: ['☕ Ngopi dulu', '☕ Kopi Arab enak nih'],
  ko2: ['🧋 Bikin teh karak', '☕ Satu shot espresso'],
  so1: ['😌 Rehat sebentar', '🧘 Tarik napas dulu'],
  so2: ['😴 Lima menit aja', '🎧 Dengar musik bentar'],
  wb: ['📝 Cek papan rencana', '📌 Tempel ide baru'],
  i3: ['🃏 Main kartu sendiri', '🧩 Puzzle dulu biar fresh'],
};
/** Tempat yang didatangi dengan duduk santai. */
const DUDUK_SANTAI = /^(so\d|i\d)$/;
const ICE_BREAKING = [
  'Tebak-tebakan yuk! 🎲',
  'Kurma apa yang paling manis? 🌴',
  'Haha 😂',
  'Giliranmu!',
  'Main tebak lagu 🎵',
  'Siapa pernah ke Dubai? ✈️',
  'Kartu UNO siap 🃏',
  'Wkwk lucu banget',
  'Ayo foto bareng 📸',
  'Fun fact: unta bisa lari 65 km/jam 🐪',
];
const OBROLAN: Record<string, string[]> = {
  Bima: ['Target minggu ini 7 story 💪', 'Tim, cek rencana ya!', 'Harga wajib sesuai katalog ✅'],
  Sekar: ['Hook-nya harus nendang ✍️', 'Caption pendek aja', 'Kata-kata yang hangat 🤍'],
  Arka: ['Aksen emas biar mewah 🎨', 'Font-nya pas nih', 'Ruang kosong itu penting'],
  Laras: ['Jam 19:00 paling ramai 📱', 'Jangan lupa stiker link!', 'Story siap tayang'],
  Nadia: ['Siap bantu, Kak! 💬', 'Balas yang ramah ya', 'Sapa pakai "Kak" 😊'],
  Dimas: ['Cek data dulu... 📈', 'Angka tidak bohong', 'Grafiknya menarik'],
  Putri: ['Momen apa minggu depan? 🔎', 'Catat ide dulu 💡', 'Kalender sudah dicek'],
  Raka: ['Transisinya harus mulus 🎬', 'Render video dulu...', '15 detik cukup biar nonton sampai habis'],
  Rani: ['Cek pesanan belum bayar 📦', 'Resi sudah dikabari?', 'Pembeli harus tenang'],
};
const BALASAN = ['Oke, siap! 👍', 'Boleh, sini lihat 👀', 'Mantap 🔥', 'Nanti aku kabari ya'];
const KUNJUNGAN = ['Diskusi bentar ya 🗣️', 'Lihat hasilnya dong 👀', 'Mau titip kopi? ☕'];
const BUKA_RAPAT = ['Tim, ada perintah baru dari Bos! 📋', 'Kumpul sebentar ya, ada tugas! 📋'];
const DALAM_RAPAT = [
  'Siap, Pak Bima! 🫡',
  'Saya catat ✍️',
  'Ide bagus 💡',
  'Bisa, langsung jalan!',
  'Oke, paham 👍',
  'Aman, serahkan ke saya',
];
const BIMA_RAPAT = ['Fokus ke kualitas ya ✅', 'Harga ambil dari katalog!', 'Ada pertanyaan, tim?', 'Menyusun rencana... 🗓️'];
const TUTUP_RAPAT = ['Oke, bubar! Semangat 💪', 'Rapat selesai, gas! 🚀'];

/** Penampilan tiap karyawan. */
export const RUPA: Record<string, { kulit: string; rambut: string; baju: string; celana: string; hijab?: string; kacamata?: boolean }> = {
  Bima: { kulit: '#c68863', rambut: '#1f2937', baju: '#1e3a8a', celana: '#334155' },
  Sekar: { kulit: '#e0ac69', rambut: '#3f2a1d', baju: '#f472b6', celana: '#475569', hijab: '#be185d' },
  Arka: { kulit: '#d29b6c', rambut: '#111827', baju: '#f59e0b', celana: '#1f2937' },
  Laras: { kulit: '#f1c27d', rambut: '#4b2e1e', baju: '#14b8a6', celana: '#334155' },
  Nadia: { kulit: '#e8b98a', rambut: '#2d1b10', baju: '#8b5cf6', celana: '#475569', hijab: '#6d28d9' },
  Dimas: { kulit: '#b9805a', rambut: '#0f172a', baju: '#0ea5e9', celana: '#1e293b', kacamata: true },
  Putri: { kulit: '#f3c79b', rambut: '#3b2416', baju: '#22c55e', celana: '#334155', hijab: '#15803d' },
  Raka: { kulit: '#c58c5c', rambut: '#1c1917', baju: '#e11d48', celana: '#1f2937' },
  Rani: { kulit: '#d9a273', rambut: '#2b1a10', baju: '#ef4444', celana: '#3f3f46', hijab: '#b91c1c' },
};

/** Jam WIB sebagai angka desimal (mis. 19.5 = 19:30) + suasana langit. */
export function suasana(jam: Date) {
  const wib = ((jam.getUTCHours() + 7) % 24) + jam.getUTCMinutes() / 60;
  const malam = wib < 5.5 || wib >= 18.5;
  const senja = !malam && wib >= 16.5;
  return { wib, malam, senja };
}

export const kurangiGerak = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Perintah rapat dari halaman: `ke` naik = panggil rapat; `aktif` = tahan rapat sampai selesai. */
export interface SinyalRapat {
  ke: number;
  aktif: boolean;
  /** naik = panggil yang senggang ke pojok ice breaking */
  santai?: number;
}

const acak = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const KECEPATAN = 12; // satuan denah per detik
const LAMA_RAPAT_MIN = 6000;

function posisiAwal(): Record<string, Posisi> {
  return Object.fromEntries(
    NAMA.map((n) => {
      const id = KURSI_KERJA[n];
      return [n, { ...SIMPUL[id], dur: 0, mode: 'duduk', ...sikap(id) } as Posisi];
    }),
  );
}

/**
 * @param skalaY bobot sumbu depan-belakang saat menghitung lama berjalan
 *               (2D: 0.43 karena perspektif, 3D: 1.25 sesuai skala dunia).
 */
export function useKantorHidup(aktif: string | null, skalaY: number, rapat: SinyalRapat) {
  const [pos, setPos] = useState<Record<string, Posisi>>(posisiAwal);
  const [gelembung, setGelembung] = useState<Record<string, string | null>>({});
  const [jam, setJam] = useState(() => new Date());
  const [fase, setFase] = useState<null | 'kumpul' | 'rapat' | 'santai'>(null);
  const posRef = useRef(pos);
  const lokasi = useRef<Record<string, string>>({ ...KURSI_KERJA });
  const timer = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const timerGelembung = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const faseRef = useRef(fase);
  faseRef.current = fase;
  const aktifRef = useRef(aktif);
  aktifRef.current = aktif;
  const rapatAktif = useRef(rapat.aktif);
  rapatAktif.current = rapat.aktif;
  const tiba = useRef(new Set<string>());
  const pesertaSantai = useRef<string[]>([]);

  const ubah = useCallback((n: string, p: Partial<Posisi>) => {
    posRef.current = { ...posRef.current, [n]: { ...posRef.current[n], ...p } };
    setPos(posRef.current);
  }, []);

  const bicara = useCallback((n: string, teks: string | null, lama = 3200) => {
    clearTimeout(timerGelembung.current[n]);
    setGelembung((g) => ({ ...g, [n]: teks }));
    if (teks) timerGelembung.current[n] = setTimeout(() => setGelembung((g) => ({ ...g, [n]: null })), lama);
  }, []);

  /** Jalan ke simpul tujuan lewat rute denah, lalu panggil `selesai`. */
  const jalanKe = useCallback(
    (n: string, tujuan: string, selesai: () => void) => {
      clearTimeout(timer.current[n]);
      const rute = cariRute(lokasi.current[n], tujuan);
      let i = 0;
      const langkah = () => {
        if (i >= rute.length) return selesai();
        const id = rute[i++];
        const t = SIMPUL[id];
        const p = posRef.current[n];
        const dur = Math.hypot(t.x - p.x, (t.y - p.y) * skalaY) / KECEPATAN;
        const hadap = t.x < p.x - 0.1 ? -1 : t.x > p.x + 0.1 ? 1 : p.hadap;
        lokasi.current[n] = id;
        ubah(n, { x: t.x, y: t.y, dur, mode: 'jalan', hadap, belakang: t.y < p.y - 0.5 });
        timer.current[n] = setTimeout(langkah, dur * 1000 + 40);
      };
      langkah();
    },
    [ubah, skalaY],
  );

  const keMeja = useCallback(
    (n: string) => {
      const id = KURSI_KERJA[n];
      jalanKe(n, id, () => ubah(n, { mode: 'duduk', dur: 0, ...sikap(id) }));
    },
    [jalanKe, ubah],
  );

  const jalanJalan = useCallback(
    (n: string) => {
      let tujuan: string;
      let teks: string;
      let dikunjungi: string | null = null;
      if (Math.random() < 0.3) {
        dikunjungi = acak(NAMA.filter((x) => x !== n));
        tujuan = DEKAT_KURSI[KURSI_KERJA[dikunjungi]];
        teks = acak(KUNJUNGAN);
      } else {
        tujuan = acak(Object.keys(SINGGAH));
        teks = acak(SINGGAH[tujuan]);
      }
      jalanKe(n, tujuan, () => {
        const tamu = dikunjungi;
        const arah = tamu ? { sudut: sudutKe(SIMPUL[tujuan], SIMPUL[KURSI_KERJA[tamu]]), belakang: false } : sikap(tujuan);
        ubah(n, { mode: DUDUK_SANTAI.test(tujuan) ? 'rapat' : 'singgah', dur: 0, ...arah });
        bicara(n, teks, 3000);
        if (tamu && posRef.current[tamu].mode === 'duduk' && aktifRef.current !== tamu) {
          setTimeout(() => faseRef.current === null && bicara(tamu, acak(BALASAN), 2400), 1300);
        }
        timer.current[n] = setTimeout(() => keMeja(n), 3600 + Math.random() * 2400);
      });
    },
    [jalanKe, ubah, bicara, keMeja],
  );

  // ---- Ice breaking ----
  const selesaiSantai = useCallback(() => {
    if (faseRef.current !== 'santai') return;
    setFase(null);
    faseRef.current = null;
    pesertaSantai.current.forEach((n, i) => {
      timer.current[n] = setTimeout(() => keMeja(n), 600 + i * 500);
    });
    pesertaSantai.current = [];
  }, [keMeja]);

  const iceBreaking = useCallback(
    (semua: boolean) => {
      if (faseRef.current) return;
      const p = posRef.current;
      const calon = NAMA.filter((n) => n !== aktifRef.current && (semua || p[n].mode === 'duduk')).sort(() => Math.random() - 0.5);
      const peserta = calon.slice(0, semua ? 5 : 3 + Math.floor(Math.random() * 2));
      if (peserta.length < 2) return;
      setFase('santai');
      faseRef.current = 'santai';
      pesertaSantai.current = peserta;
      peserta.forEach((n, i) => {
        clearTimeout(timer.current[n]);
        bicara(n, null);
        const kursi = `i${i}`;
        jalanKe(n, kursi, () => {
          ubah(n, { mode: 'rapat', dur: 0, ...sikap(kursi) });
          if (i === 0) bicara(n, 'Ice breaking dulu yuk! 🎲', 3000);
        });
      });
      clearTimeout(timer.current.__santai);
      timer.current.__santai = setTimeout(selesaiSantai, semua ? 22_000 : 16_000);
    },
    [bicara, jalanKe, ubah, selesaiSantai],
  );

  useEffect(() => {
    if (rapat.santai) iceBreaking(true);
  }, [rapat.santai, iceBreaking]);

  // ---- Rapat ----
  const bubarkan = useCallback(() => {
    setFase(null);
    faseRef.current = null;
    bicara('Bima', acak(TUTUP_RAPAT), 2500);
    const urut = [...NAMA].sort((a, b) => (a === aktifRef.current ? -1 : b === aktifRef.current ? 1 : 0));
    urut.forEach((n, i) => {
      timer.current[n] = setTimeout(() => keMeja(n), 900 + i * 450);
    });
  }, [bicara, keMeja]);

  const cekBubar = useCallback(() => {
    if (faseRef.current !== 'rapat') return;
    if (rapatAktif.current) {
      setTimeout(cekBubar, 1500);
      return;
    }
    bubarkan();
  }, [bubarkan]);

  useEffect(() => {
    if (!rapat.ke) return;
    clearTimeout(timer.current.__santai);
    pesertaSantai.current = [];
    setFase('kumpul');
    faseRef.current = 'kumpul';
    tiba.current.clear();
    NAMA.forEach((n, i) => {
      clearTimeout(timer.current[n]);
      bicara(n, null);
      timer.current[n] = setTimeout(() => {
        const kursiRapat = KURSI_RAPAT[n];
        jalanKe(n, kursiRapat, () => {
          ubah(n, { mode: 'rapat', dur: 0, ...sikap(kursiRapat) });
          tiba.current.add(n);
          if (n === 'Bima') bicara(n, acak(BUKA_RAPAT), 3500);
          if (tiba.current.size === NAMA.length && faseRef.current === 'kumpul') {
            setFase('rapat');
            faseRef.current = 'rapat';
            setTimeout(cekBubar, LAMA_RAPAT_MIN);
          }
        });
      }, i * 150);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rapat.ke]);

  // ---- Siklus kantor: jalan-jalan & obrolan ----
  useEffect(() => {
    const jamTik = setInterval(() => setJam(new Date()), 30_000);
    if (kurangiGerak()) return () => clearInterval(jamTik);
    const jalan = setInterval(() => {
      if (document.hidden || faseRef.current) return;
      const p = posRef.current;
      const keluar = Object.values(p).filter((x) => x.mode !== 'duduk').length;
      if (keluar >= 2 || Math.random() > 0.55) return;
      const calon = Object.keys(p).filter((n) => p[n].mode === 'duduk' && n !== aktifRef.current);
      if (calon.length) jalanJalan(acak(calon));
    }, 2600);
    const ngobrol = setInterval(() => {
      if (document.hidden) return;
      if (faseRef.current === 'rapat') {
        const n = Math.random() < 0.35 ? 'Bima' : acak(NAMA.filter((x) => x !== 'Bima'));
        bicara(n, acak(n === 'Bima' ? BIMA_RAPAT : DALAM_RAPAT), 2600);
        return;
      }
      if (faseRef.current === 'santai') {
        const hadir = pesertaSantai.current.filter((n) => posRef.current[n]?.mode === 'rapat');
        if (hadir.length) bicara(acak(hadir), acak(ICE_BREAKING), 2600);
        return;
      }
      if (faseRef.current) return;
      const p = posRef.current;
      const calon = Object.keys(p).filter((n) => p[n].mode === 'duduk' && n !== aktifRef.current);
      if (calon.length && Math.random() < 0.7) {
        const n = acak(calon);
        bicara(n, acak(OBROLAN[n] ?? ['...']));
      }
    }, 3000);
    // Sesekali yang senggang berkumpul untuk ice breaking.
    const santai = setInterval(() => {
      if (!document.hidden && !faseRef.current && Math.random() < 0.25) iceBreaking(false);
    }, 20_000);
    const t = timer.current;
    const tg = timerGelembung.current;
    return () => {
      clearInterval(jamTik);
      clearInterval(jalan);
      clearInterval(ngobrol);
      clearInterval(santai);
      Object.values(t).forEach(clearTimeout);
      Object.values(tg).forEach(clearTimeout);
    };
  }, [jalanJalan, bicara, iceBreaking]);

  // Karyawan yang mendapat tugas (di luar rapat) segera kembali ke mejanya.
  useEffect(() => {
    if (!aktif || !posRef.current[aktif] || faseRef.current === 'kumpul' || faseRef.current === 'rapat') return;
    pesertaSantai.current = pesertaSantai.current.filter((n) => n !== aktif);
    bicara(aktif, null);
    if (posRef.current[aktif].mode !== 'duduk') keMeja(aktif);
  }, [aktif, keMeja, bicara]);

  return { pos, gelembung, jam, fase };
}
