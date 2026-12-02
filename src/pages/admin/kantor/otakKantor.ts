import { useCallback, useEffect, useRef, useState } from 'react';
import { KARYAWAN_AI } from '../../../config/kantorAi';

// =========================================================
// "Otak" ruang kantor: siapa duduk, siapa berjalan ke mana, siapa bicara.
// Dipakai tampilan 2D (RuangKantor) maupun 3D (Kantor3D).
// Koordinat denah: x = 0..100 (kiri→kanan), y = 38..100 (dinding belakang→depan).
// =========================================================

export type Mode = 'duduk' | 'jalan' | 'singgah';
export interface Posisi {
  x: number;
  y: number;
  dur: number; // detik untuk berjalan ke titik ini
  mode: Mode;
  hadap: 1 | -1;
}
export interface Titik {
  x: number;
  y: number;
}

export const NAMA = KARYAWAN_AI.map((k) => k.nama as string);

export const MEJA: Titik[] = [
  { x: 12, y: 62 },
  { x: 29, y: 62 },
  { x: 46, y: 62 },
  { x: 63, y: 62 },
  { x: 12, y: 90 },
  { x: 29, y: 90 },
  { x: 46, y: 90 },
  { x: 63, y: 90 },
];
export const kursi = (i: number): Titik => ({ x: MEJA[i].x + 3, y: MEJA[i].y - 6 });
const celah = (i: number) => MEJA[i].x + 8.5; // lorong di kanan meja
const lorongY = (i: number) => MEJA[i].y + 5;

const TUJUAN: (Titik & { via: number; teks: string[] })[] = [
  { x: 91, y: 58, via: 76, teks: ['☕ Ngopi dulu', '☕ Kopi Arab enak nih'] },
  { x: 81, y: 47, via: 76, teks: ['📝 Cek papan rencana', '📌 Tempel ide baru'] },
  { x: 37.5, y: 45, via: 37.5, teks: ['🏙️ Burj Khalifa cerah hari ini', '✈️ Pesawat jastip lewat!'] },
  { x: 54.5, y: 45, via: 54.5, teks: ['🌇 Pemandangannya bagus', '🛫 Kapan terbang lagi ya'] },
  { x: 90, y: 88, via: 76, teks: ['😌 Rehat sebentar', '🧘 Tarik napas dulu'] },
];

const OBROLAN: Record<string, string[]> = {
  Bima: ['Target minggu ini 7 story 💪', 'Tim, cek rencana ya!', 'Harga wajib sesuai katalog ✅'],
  Sekar: ['Hook-nya harus nendang ✍️', 'Caption pendek aja', 'Kata-kata yang hangat 🤍'],
  Arka: ['Aksen emas biar mewah 🎨', 'Font-nya pas nih', 'Ruang kosong itu penting'],
  Laras: ['Jam 19:00 paling ramai 📱', 'Jangan lupa stiker link!', 'Story siap tayang'],
  Nadia: ['Siap bantu, Kak! 💬', 'Balas yang ramah ya', 'Sapa pakai "Kak" 😊'],
  Dimas: ['Cek data dulu... 📈', 'Angka tidak bohong', 'Grafiknya menarik'],
  Putri: ['Momen apa minggu depan? 🔎', 'Catat ide dulu 💡', 'Kalender sudah dicek'],
  Rani: ['Cek pesanan belum bayar 📦', 'Resi sudah dikabari?', 'Pembeli harus tenang'],
};
const BALASAN = ['Oke, siap! 👍', 'Boleh, sini lihat 👀', 'Mantap 🔥', 'Nanti aku kabari ya'];
const KUNJUNGAN = ['Diskusi bentar ya 🗣️', 'Lihat hasilnya dong 👀', 'Mau titip kopi? ☕'];

/** Penampilan tiap karyawan. */
export const RUPA: Record<string, { kulit: string; rambut: string; baju: string; celana: string; hijab?: string; kacamata?: boolean }> = {
  Bima: { kulit: '#c68863', rambut: '#1f2937', baju: '#1e3a8a', celana: '#334155' },
  Sekar: { kulit: '#e0ac69', rambut: '#3f2a1d', baju: '#f472b6', celana: '#475569', hijab: '#be185d' },
  Arka: { kulit: '#d29b6c', rambut: '#111827', baju: '#f59e0b', celana: '#1f2937' },
  Laras: { kulit: '#f1c27d', rambut: '#4b2e1e', baju: '#14b8a6', celana: '#334155' },
  Nadia: { kulit: '#e8b98a', rambut: '#2d1b10', baju: '#8b5cf6', celana: '#475569', hijab: '#6d28d9' },
  Dimas: { kulit: '#b9805a', rambut: '#0f172a', baju: '#0ea5e9', celana: '#1e293b', kacamata: true },
  Putri: { kulit: '#f3c79b', rambut: '#3b2416', baju: '#22c55e', celana: '#334155', hijab: '#15803d' },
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

const acak = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const KECEPATAN = 12; // satuan denah per detik

/**
 * @param skalaY bobot sumbu depan-belakang saat menghitung lama berjalan
 *               (2D: 0.43 karena perspektif, 3D: 1.25 sesuai skala dunia).
 */
export function useKantorHidup(aktif: string | null, skalaY: number) {
  const awal = () => Object.fromEntries(NAMA.map((n, i) => [n, { ...kursi(i), dur: 0, mode: 'duduk', hadap: 1 } as Posisi]));
  const [pos, setPos] = useState<Record<string, Posisi>>(awal);
  const [gelembung, setGelembung] = useState<Record<string, string | null>>({});
  const [jam, setJam] = useState(() => new Date());
  const posRef = useRef(pos);
  const timer = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const timerGelembung = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const kembali = useRef<Record<string, Titik[]>>({});
  const aktifRef = useRef(aktif);
  aktifRef.current = aktif;

  const ubah = useCallback((n: string, p: Partial<Posisi>) => {
    posRef.current = { ...posRef.current, [n]: { ...posRef.current[n], ...p } };
    setPos(posRef.current);
  }, []);

  const bicara = useCallback((n: string, teks: string | null, lama = 3200) => {
    clearTimeout(timerGelembung.current[n]);
    setGelembung((g) => ({ ...g, [n]: teks }));
    if (teks) timerGelembung.current[n] = setTimeout(() => setGelembung((g) => ({ ...g, [n]: null })), lama);
  }, []);

  const jalankanRute = useCallback(
    (n: string, rute: Titik[], selesai: () => void) => {
      clearTimeout(timer.current[n]);
      let i = 0;
      const langkah = () => {
        if (i >= rute.length) return selesai();
        const t = rute[i++];
        const p = posRef.current[n];
        const dur = Math.hypot(t.x - p.x, (t.y - p.y) * skalaY) / KECEPATAN;
        const hadap = t.x < p.x - 0.1 ? -1 : t.x > p.x + 0.1 ? 1 : p.hadap;
        ubah(n, { x: t.x, y: t.y, dur, mode: 'jalan', hadap });
        timer.current[n] = setTimeout(langkah, dur * 1000 + 40);
      };
      langkah();
    },
    [ubah, skalaY],
  );

  const pulang = useCallback(
    (n: string) => {
      const rute = kembali.current[n];
      if (!rute) return;
      jalankanRute(n, rute, () => {
        delete kembali.current[n];
        ubah(n, { mode: 'duduk', hadap: 1, dur: 0 });
      });
    },
    [jalankanRute, ubah],
  );

  const jalanJalan = useCallback(
    (n: string) => {
      const i = NAMA.indexOf(n);
      let t: Titik & { via: number };
      let teks: string;
      let dikunjungi: string | null = null;
      if (Math.random() < 0.35) {
        dikunjungi = acak(NAMA.filter((x) => x !== n));
        const j = NAMA.indexOf(dikunjungi);
        t = { x: MEJA[j].x + 0.5, y: lorongY(j) - 0.5, via: celah(j) };
        teks = acak(KUNJUNGAN);
      } else {
        const tj = acak(TUJUAN);
        t = tj;
        teks = acak(tj.teks);
      }
      const ly = lorongY(i);
      const gx = celah(i);
      const pergi = [
        { x: gx, y: kursi(i).y },
        { x: gx, y: ly },
        { x: t.via, y: ly },
        { x: t.via, y: t.y },
        { x: t.x, y: t.y },
      ];
      kembali.current[n] = [...pergi.slice(0, -1).reverse(), kursi(i)];
      jalankanRute(n, pergi, () => {
        ubah(n, { mode: 'singgah', dur: 0 });
        bicara(n, teks, 3000);
        if (dikunjungi && posRef.current[dikunjungi].mode === 'duduk' && aktifRef.current !== dikunjungi) {
          const d = dikunjungi;
          setTimeout(() => bicara(d, acak(BALASAN), 2400), 1300);
        }
        timer.current[n] = setTimeout(() => pulang(n), 3600 + Math.random() * 2400);
      });
    },
    [jalankanRute, ubah, bicara, pulang],
  );

  // Siklus kantor: jalan-jalan & obrolan. Mati jika pengguna memilih "kurangi gerakan".
  useEffect(() => {
    const jamTik = setInterval(() => setJam(new Date()), 30_000);
    if (kurangiGerak()) return () => clearInterval(jamTik);
    const jalan = setInterval(() => {
      if (document.hidden) return;
      const p = posRef.current;
      const keluar = Object.values(p).filter((x) => x.mode !== 'duduk').length;
      if (keluar >= 2 || Math.random() > 0.55) return;
      const calon = Object.keys(p).filter((n) => p[n].mode === 'duduk' && n !== aktifRef.current);
      if (calon.length) jalanJalan(acak(calon));
    }, 2600);
    const ngobrol = setInterval(() => {
      if (document.hidden) return;
      const p = posRef.current;
      const calon = Object.keys(p).filter((n) => p[n].mode === 'duduk' && n !== aktifRef.current);
      if (calon.length && Math.random() < 0.7) {
        const n = acak(calon);
        bicara(n, acak(OBROLAN[n] ?? ['...']));
      }
    }, 4200);
    const t = timer.current;
    const tg = timerGelembung.current;
    return () => {
      clearInterval(jamTik);
      clearInterval(jalan);
      clearInterval(ngobrol);
      Object.values(t).forEach(clearTimeout);
      Object.values(tg).forEach(clearTimeout);
    };
  }, [jalanJalan, bicara]);

  // Karyawan yang mendapat tugas segera kembali ke mejanya.
  useEffect(() => {
    if (!aktif || !posRef.current[aktif]) return;
    bicara(aktif, null);
    if (posRef.current[aktif].mode !== 'duduk') {
      clearTimeout(timer.current[aktif]);
      pulang(aktif);
    }
  }, [aktif, pulang, bicara]);

  return { pos, gelembung, jam };
}
