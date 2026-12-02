import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { KARYAWAN_AI } from '../../../config/kantorAi';

// =========================================================
// Ruang kantor animasi: karyawan AI duduk, mengetik, dan sesekali
// berjalan-jalan. Koordinat x = % lebar, y = % tinggi adegan (1000×430).
// =========================================================

type Mode = 'duduk' | 'jalan' | 'singgah';
interface Posisi {
  x: number;
  y: number;
  dur: number; // detik transisi ke titik ini
  mode: Mode;
  hadap: 1 | -1;
}
interface Titik {
  x: number;
  y: number;
}

const MEJA: Titik[] = [
  { x: 12, y: 62 },
  { x: 29, y: 62 },
  { x: 46, y: 62 },
  { x: 63, y: 62 },
  { x: 12, y: 90 },
  { x: 29, y: 90 },
  { x: 46, y: 90 },
  { x: 63, y: 90 },
];
const kursi = (i: number): Titik => ({ x: MEJA[i].x + 3, y: MEJA[i].y - 6 });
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

/** Penampilan tiap karyawan (karakter kartun sederhana). */
const RUPA: Record<string, { kulit: string; rambut: string; baju: string; celana: string; hijab?: string; kacamata?: boolean }> = {
  Bima: { kulit: '#c68863', rambut: '#1f2937', baju: '#1e3a8a', celana: '#334155', kacamata: false },
  Sekar: { kulit: '#e0ac69', rambut: '#3f2a1d', baju: '#f472b6', celana: '#475569', hijab: '#be185d' },
  Arka: { kulit: '#d29b6c', rambut: '#111827', baju: '#f59e0b', celana: '#1f2937' },
  Laras: { kulit: '#f1c27d', rambut: '#4b2e1e', baju: '#14b8a6', celana: '#334155' },
  Nadia: { kulit: '#e8b98a', rambut: '#2d1b10', baju: '#8b5cf6', celana: '#475569', hijab: '#6d28d9' },
  Dimas: { kulit: '#b9805a', rambut: '#0f172a', baju: '#0ea5e9', celana: '#1e293b', kacamata: true },
  Putri: { kulit: '#f3c79b', rambut: '#3b2416', baju: '#22c55e', celana: '#334155', hijab: '#15803d' },
  Rani: { kulit: '#d9a273', rambut: '#2b1a10', baju: '#ef4444', celana: '#3f3f46', hijab: '#b91c1c' },
};

const NAMA = KARYAWAN_AI.map((k) => k.nama as string);
const acak = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const KECEPATAN = 12; // % per detik

function Orang({ nama }: { nama: string }) {
  const r = RUPA[nama] ?? RUPA.Bima;
  return (
    <svg viewBox="0 0 40 60" className="block h-full w-full overflow-visible" aria-hidden="true">
      <ellipse cx="20" cy="58.5" rx="11" ry="2" fill="#000" opacity=".12" />
      <g className="kt-tubuh">
        <rect className="kt-kaki-k" x="13" y="40" width="6" height="18" rx="3" fill={r.celana} />
        <rect className="kt-kaki-n" x="21" y="40" width="6" height="18" rx="3" fill={r.celana} />
        <rect className="kt-lengan-k" x="5" y="24" width="6" height="15" rx="3" fill={r.baju} />
        <rect className="kt-lengan-n" x="29" y="24" width="6" height="15" rx="3" fill={r.baju} />
        <rect x="9" y="22" width="22" height="22" rx="8" fill={r.baju} />
        {r.hijab ? (
          <>
            <path d="M9 15 Q8 28 13 29 L27 29 Q32 28 31 15 A11 11 0 0 0 9 15Z" fill={r.hijab} />
            <ellipse cx="20" cy="15" rx="6.3" ry="7.2" fill={r.kulit} />
          </>
        ) : (
          <>
            <circle cx="20" cy="12" r="8.6" fill={r.rambut} />
            <circle cx="20" cy="14.5" r="7.6" fill={r.kulit} />
          </>
        )}
        <circle className="kt-mata" cx="17.3" cy="14.5" r="1.05" fill="#1f2937" />
        <circle className="kt-mata" cx="22.7" cy="14.5" r="1.05" fill="#1f2937" />
        {r.kacamata && (
          <g fill="none" stroke="#1f2937" strokeWidth=".8">
            <circle cx="17.3" cy="14.5" r="2.4" />
            <circle cx="22.7" cy="14.5" r="2.4" />
            <path d="M19.7 14.5h0.6" />
          </g>
        )}
        <path d="M17.8 18 Q20 19.8 22.2 18" fill="none" stroke="#7c2d12" strokeWidth=".9" strokeLinecap="round" />
      </g>
    </svg>
  );
}

function Meja({ ikon, aktif }: { ikon: string; aktif: boolean }) {
  return (
    <svg viewBox="0 0 120 60" className="block h-full w-full overflow-visible" aria-hidden="true">
      <rect x="31" y="13" width="5" height="8" fill="#475569" />
      <rect x="14" y="0" width="38" height="16" rx="2" fill="#1f2937" />
      <rect x="16" y="2" width="34" height="12" rx="1" fill={aktif ? '#7dd3fc' : '#334155'} className={aktif ? 'kt-layar' : ''} />
      <text x="33" y="11.3" fontSize="8" textAnchor="middle">
        {ikon}
      </text>
      <rect x="62" y="17" width="22" height="3" rx="1" fill="#cbd5e1" />
      <rect x="104" y="12" width="7" height="8" rx="1.5" fill="#fff" stroke="#cbd5e1" />
      <rect x="0" y="20" width="120" height="6" rx="2" fill="#b08968" />
      <rect x="6" y="26" width="108" height="34" fill="#9c6644" />
      <rect x="6" y="26" width="108" height="3" fill="#7f5539" />
    </svg>
  );
}

/** Latar: dinding, jendela dengan pemandangan Dubai, papan, pantry, sofa, lantai. */
function Latar({ jam }: { jam: Date }) {
  const id = useId().replace(/:/g, '');
  const wib = ((jam.getUTCHours() + 7) % 24) + jam.getUTCMinutes() / 60;
  const malam = wib < 5.5 || wib >= 18.5;
  const senja = !malam && wib >= 16.5;
  const langit = malam ? ['#0f1b4d', '#1e3a8a'] : senja ? ['#fb923c', '#fde68a'] : ['#7dd3fc', '#e0f2fe'];
  const sudutJam = (wib % 12) * 30;
  const sudutMenit = jam.getUTCMinutes() * 6;
  const gedung = malam ? '#1e293b' : senja ? '#7c4a3a' : '#94a3b8';
  const gedung2 = malam ? '#0f172a' : senja ? '#5b3428' : '#64748b';

  return (
    <svg viewBox="0 0 1000 430" className="absolute inset-0 h-full w-full" aria-hidden="true">
      <defs>
        <linearGradient id={`langit${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={langit[0]} />
          <stop offset="1" stopColor={langit[1]} />
        </linearGradient>
        <clipPath id={`jendela${id}`}>
          <rect x="170" y="26" width="630" height="107" />
        </clipPath>
        <pattern id={`lantai${id}`} width="80" height="26" patternUnits="userSpaceOnUse">
          <rect width="80" height="26" fill="#eadcc2" />
          <path d="M0 25.5H80M40 0V26" stroke="#dccaa8" strokeWidth="1" />
        </pattern>
      </defs>

      {/* dinding & lantai */}
      <rect width="1000" height="166" fill="#f5efe2" />
      <rect y="160" width="1000" height="7" fill="#d6c7a8" />
      <rect y="167" width="1000" height="263" fill={`url(#lantai${id})`} />
      <ellipse cx="380" cy="330" rx="330" ry="95" fill="#1e3a8a" opacity=".05" />

      {/* papan nama */}
      <rect x="22" y="28" width="118" height="44" rx="8" fill="#13235b" />
      <text x="81" y="50" textAnchor="middle" fontSize="15" fontWeight="700" fill="#d4af37" fontFamily="Playfair Display, serif">
        ★ STARJASTIP
      </text>
      <text x="81" y="64" textAnchor="middle" fontSize="9" letterSpacing="3" fill="#e2e8f0">
        KANTOR AI
      </text>

      {/* jam dinding (WIB) */}
      <circle cx="81" cy="112" r="22" fill="#fff" stroke="#13235b" strokeWidth="3" />
      <line
        x1="81"
        y1="112"
        x2="81"
        y2="100"
        stroke="#13235b"
        strokeWidth="3"
        strokeLinecap="round"
        transform={`rotate(${sudutJam} 81 112)`}
      />
      <line
        x1="81"
        y1="112"
        x2="81"
        y2="95"
        stroke="#d4af37"
        strokeWidth="2"
        strokeLinecap="round"
        transform={`rotate(${sudutMenit} 81 112)`}
      />
      <circle cx="81" cy="112" r="2.5" fill="#13235b" />

      {/* jendela: langit Dubai */}
      <g clipPath={`url(#jendela${id})`}>
        <rect x="170" y="26" width="630" height="107" fill={`url(#langit${id})`} />
        {malam ? (
          <>
            <circle cx="730" cy="52" r="11" fill="#fef9c3" />
            {[210, 260, 330, 420, 520, 600, 660, 770].map((x, i) => (
              <circle
                key={x}
                cx={x}
                cy={36 + ((i * 13) % 30)}
                r="1.3"
                fill="#fff"
                className="kt-bintang"
                style={{ animationDelay: `${i * 0.4}s` }}
              />
            ))}
          </>
        ) : (
          <circle cx={senja ? 300 : 730} cy={senja ? 100 : 50} r="14" fill={senja ? '#f97316' : '#fde047'} opacity=".9" />
        )}
        <g className="kt-awan" fill="#fff" opacity={malam ? 0.15 : 0.8}>
          <ellipse cx="250" cy="48" rx="26" ry="8" />
          <ellipse cx="270" cy="42" rx="16" ry="8" />
          <ellipse cx="560" cy="60" rx="22" ry="6" />
        </g>
        <g className="kt-pesawat">
          <path
            d="M130 58 l22 -3 l6 -7 l3 0 l-3 8 l10 -1 l3 -3 l2 0 l-1 4 l-2 3 l-38 4z"
            fill={malam ? '#cbd5e1' : '#fff'}
            stroke="#64748b"
            strokeWidth=".6"
          />
        </g>
        {/* gedung-gedung */}
        <g fill={gedung}>
          <rect x="180" y="95" width="34" height="40" />
          <rect x="222" y="80" width="26" height="55" />
          <rect x="300" y="88" width="40" height="47" />
          <rect x="350" y="72" width="22" height="63" />
          <rect x="520" y="84" width="36" height="51" />
          <rect x="565" y="96" width="30" height="39" />
          <rect x="610" y="78" width="24" height="57" />
          <rect x="740" y="90" width="40" height="45" />
        </g>
        {/* Burj Khalifa */}
        <path
          d="M440 135 L446 98 L452 98 L455 70 L459 70 L461 44 L463 44 L464 30 L465 44 L467 44 L469 70 L473 70 L476 98 L482 98 L488 135Z"
          fill={gedung2}
        />
        {/* Burj Al Arab */}
        <path d="M672 135 L672 62 Q700 85 712 135Z" fill={gedung2} />
        <line x1="672" y1="62" x2="672" y2="54" stroke={gedung2} strokeWidth="2" />
        {malam &&
          [195, 230, 310, 358, 530, 575, 618, 752, 462].map((x, i) => (
            <rect key={x} x={x} y={100 + ((i * 7) % 20)} width="3" height="3" fill="#fde68a" opacity=".85" />
          ))}
      </g>
      <rect x="170" y="26" width="630" height="107" fill="none" stroke="#fff" strokeWidth="7" />
      <path d="M380 26V133M590 26V133" stroke="#fff" strokeWidth="5" />
      <rect x="164" y="133" width="642" height="8" rx="2" fill="#e7dcc6" />

      {/* papan rencana */}
      <rect x="830" y="28" width="140" height="100" rx="4" fill="#fff" stroke="#cbd5e1" strokeWidth="3" />
      <text x="842" y="46" fontSize="10" fontWeight="700" fill="#13235b">
        Rencana Minggu Ini
      </text>
      <path d="M842 60h60M842 74h80M842 88h50" stroke="#94a3b8" strokeWidth="3" strokeLinecap="round" />
      <path d="M908 57l4 4 7-8" stroke="#16a34a" strokeWidth="2.5" fill="none" />
      <rect x="930" y="84" width="28" height="26" fill="#fde68a" transform="rotate(6 944 97)" />
      <rect x="898" y="98" width="24" height="22" fill="#bae6fd" transform="rotate(-5 910 109)" />

      {/* pantry: meja & mesin kopi */}
      <rect x="860" y="190" width="132" height="46" fill="#cbd5e1" />
      <rect x="856" y="184" width="140" height="8" rx="2" fill="#94a3b8" />
      <rect x="905" y="146" width="40" height="40" rx="5" fill="#1f2937" />
      <rect x="913" y="155" width="24" height="8" rx="2" fill="#334155" />
      <circle cx="932" cy="159" r="2" fill="#22c55e" />
      <rect x="919" y="172" width="12" height="12" rx="2" fill="#fff" />
      <g className="kt-uap" stroke="#94a3b8" strokeWidth="2" fill="none" strokeLinecap="round">
        <path d="M922 168 q-3 -5 0 -10" />
        <path d="M928 168 q3 -5 0 -10" />
      </g>
      <rect x="962" y="164" width="18" height="22" rx="3" fill="#bfdbfe" />

      {/* sofa */}
      <rect x="842" y="330" width="140" height="52" rx="10" fill="#13235b" />
      <rect x="836" y="350" width="152" height="36" rx="10" fill="#1e3a8a" />
      <rect x="860" y="342" width="34" height="20" rx="6" fill="#d4af37" />

      {/* tanaman */}
      {[
        [26, 395],
        [988, 280],
      ].map(([x, y]) => (
        <g key={x}>
          <path d={`M${x} ${y - 20} q-14 -18 -6 -34 q4 16 6 20 q2 -22 12 -30 q2 20 -6 34 q14 -10 18 -8 q-8 14 -24 18z`} fill="#16a34a" />
          <rect x={x - 11} y={y - 20} width="22" height="22" rx="3" fill="#b45309" />
        </g>
      ))}
    </svg>
  );
}

export default function RuangKantor({ aktif, onPilih }: { aktif: string | null; onPilih: (nama: string) => void }) {
  const nama = NAMA;
  const awal = () => Object.fromEntries(nama.map((n, i) => [n, { ...kursi(i), dur: 0, mode: 'duduk', hadap: 1 } as Posisi]));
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
        const dur = Math.hypot(t.x - p.x, (t.y - p.y) * 0.43) / KECEPATAN;
        const hadap = t.x < p.x - 0.1 ? -1 : t.x > p.x + 0.1 ? 1 : p.hadap;
        ubah(n, { x: t.x, y: t.y, dur, mode: 'jalan', hadap });
        timer.current[n] = setTimeout(langkah, dur * 1000 + 40);
      };
      langkah();
    },
    [ubah],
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
      const i = nama.indexOf(n);
      const lain = nama.filter((x) => x !== n);
      let t: Titik & { via: number };
      let teks: string;
      let dikunjungi: string | null = null;
      if (Math.random() < 0.35) {
        dikunjungi = acak(lain);
        const j = nama.indexOf(dikunjungi);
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
    [nama, jalankanRute, ubah, bicara, pulang],
  );

  // Siklus kantor: jalan-jalan & obrolan. Dimatikan jika pengguna memilih "kurangi gerakan".
  useEffect(() => {
    const kurangi = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const jamTik = setInterval(() => setJam(new Date()), 30_000);
    if (kurangi) return () => clearInterval(jamTik);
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

  return (
    <div className="overflow-x-auto rounded-2xl">
      <style>{GAYA}</style>
      <div
        className="kt-adegan relative mx-auto aspect-[1000/430] w-full min-w-[720px] max-w-[1100px] select-none overflow-hidden rounded-2xl border border-navy/10 shadow-sm"
        style={{ containerType: 'inline-size' }}
      >
        <Latar jam={jam} />

        {KARYAWAN_AI.map((k, i) => {
          const sibuk = aktif === k.nama;
          return (
            <button
              key={`meja-${k.nama}`}
              type="button"
              onClick={() => onPilih(k.nama)}
              title={`${k.nama} — ${k.peran}: ${k.tugas}`}
              className="absolute"
              style={{
                left: `${MEJA[i].x}%`,
                top: `${MEJA[i].y}%`,
                width: '12cqw',
                height: '6cqw',
                transform: 'translate(-50%, -100%)',
                zIndex: MEJA[i].y,
              }}
            >
              <Meja ikon={k.ikon} aktif={sibuk} />
              <span
                className={`absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded px-[0.5cqw] font-semibold leading-tight ${
                  sibuk ? 'bg-emas text-navy' : 'bg-navy/85 text-white'
                }`}
                style={{ bottom: '0.9cqw', fontSize: 'max(9px, 1.05cqw)' }}
              >
                {k.nama}
              </span>
            </button>
          );
        })}

        {KARYAWAN_AI.map((k) => {
          const p = pos[k.nama];
          const sibuk = aktif === k.nama;
          const teks = sibuk ? '⏳ Sedang bekerja...' : gelembung[k.nama];
          return (
            <button
              key={`orang-${k.nama}`}
              type="button"
              onClick={() => onPilih(k.nama)}
              aria-label={`${k.nama}, ${k.peran}`}
              title={`${k.nama} — ${k.peran}`}
              className={`kt-orang absolute ${p.mode === 'jalan' ? 'kt-jalan' : p.mode === 'duduk' ? 'kt-duduk' : ''} ${sibuk ? 'kt-sibuk' : ''}`}
              style={{
                left: `${p.x}%`,
                top: `${p.y}%`,
                width: '4cqw',
                height: '6cqw',
                transitionDuration: `${p.dur}s`,
                zIndex: Math.round(p.y) - (p.mode === 'duduk' ? 1 : 0),
              }}
            >
              <div style={{ transform: `scaleX(${p.hadap})` }} className="h-full w-full">
                <Orang nama={k.nama} />
              </div>
              {teks && (
                <span
                  className={`kt-gelembung absolute bottom-full left-1/2 mb-[0.4cqw] -translate-x-1/2 whitespace-nowrap rounded-full px-[0.8cqw] py-[0.25cqw] font-medium shadow ${
                    sibuk ? 'bg-emas text-navy' : 'bg-white text-gray-700'
                  }`}
                  style={{ fontSize: 'max(9px, 1.05cqw)' }}
                >
                  {teks}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const GAYA = `
.kt-orang { transform: translate(-50%, -100%); transition-property: left, top; transition-timing-function: linear; }
.kt-orang:focus-visible { outline: 2px solid #d4af37; outline-offset: 2px; border-radius: 6px; }
.kt-tubuh { animation: kt-napas 3.4s ease-in-out infinite; transform-box: fill-box; transform-origin: bottom center; }
.kt-jalan .kt-tubuh { animation: kt-langkah .42s ease-in-out infinite; }
.kt-kaki-k, .kt-kaki-n, .kt-lengan-k, .kt-lengan-n { transform-box: fill-box; transform-origin: top center; }
.kt-jalan .kt-kaki-k, .kt-jalan .kt-lengan-n { animation: kt-ayun .42s ease-in-out infinite alternate; }
.kt-jalan .kt-kaki-n, .kt-jalan .kt-lengan-k { animation: kt-ayun .42s ease-in-out infinite alternate-reverse; }
.kt-duduk .kt-lengan-k { animation: kt-ketik .55s ease-in-out infinite alternate; }
.kt-duduk .kt-lengan-n { animation: kt-ketik .55s ease-in-out infinite alternate-reverse; }
.kt-sibuk .kt-lengan-k, .kt-sibuk .kt-lengan-n { animation-duration: .16s; }
.kt-sibuk .kt-tubuh { animation-duration: 1.2s; }
.kt-mata { transform-box: fill-box; transform-origin: center; animation: kt-kedip 4.5s infinite; }
.kt-layar { animation: kt-layar 1.1s ease-in-out infinite; }
.kt-gelembung { animation: kt-muncul .25s ease-out; }
.kt-pesawat { animation: kt-terbang 24s linear infinite; }
.kt-awan { animation: kt-awan 40s ease-in-out infinite alternate; }
.kt-uap { animation: kt-uap 2.6s ease-out infinite; }
.kt-bintang { animation: kt-kelip 2.4s ease-in-out infinite; }
@keyframes kt-napas { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-1px) } }
@keyframes kt-langkah { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-2px) } }
@keyframes kt-ayun { from { transform: rotate(22deg) } to { transform: rotate(-22deg) } }
@keyframes kt-ketik { from { transform: rotate(-10deg) } to { transform: rotate(6deg) } }
@keyframes kt-kedip { 0%,93%,100% { transform: scaleY(1) } 96% { transform: scaleY(.1) } }
@keyframes kt-layar { 0%,100% { opacity: 1 } 50% { opacity: .65 } }
@keyframes kt-muncul { from { opacity: 0; transform: translate(-50%, 4px) scale(.9) } to { opacity: 1; transform: translate(-50%, 0) scale(1) } }
@keyframes kt-terbang { 0% { transform: translateX(0) } 100% { transform: translateX(760px) } }
@keyframes kt-awan { from { transform: translateX(-20px) } to { transform: translateX(40px) } }
@keyframes kt-uap { 0% { opacity: 0; transform: translateY(4px) } 40% { opacity: .8 } 100% { opacity: 0; transform: translateY(-8px) } }
@keyframes kt-kelip { 0%,100% { opacity: 1 } 50% { opacity: .3 } }
@media (prefers-reduced-motion: reduce) { .kt-adegan *, .kt-adegan *::before { animation: none !important; transition: none !important; } }
`;
