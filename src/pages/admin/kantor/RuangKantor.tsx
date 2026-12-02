import { useId } from 'react';
import { KARYAWAN_AI } from '../../../config/kantorAi';
import {
  BAR_KOPI,
  ICE,
  KURSI_KERJA,
  MEJA_MANAJER,
  MEJA_MEETING,
  MEJA_SHARING,
  RUANG_MANAJER,
  RUANG_MEETING,
  RUPA,
  type Ruang,
  SIMPUL_DENAH,
  SOFA,
  suasana,
  useKantorHidup,
  type SinyalRapat,
} from './otakKantor';

// =========================================================
// Ruang kantor animasi 2D (cadangan tampilan 3D): ruang manajer, meja sharing,
// ruang meeting. Koordinat x = % lebar, y = % tinggi adegan (1000×430).
// =========================================================

function Orang({ nama, belakang, duduk }: { nama: string; belakang: boolean; duduk: boolean }) {
  const r = RUPA[nama] ?? RUPA.Bima;
  return (
    <svg viewBox="0 0 40 60" className="block h-full w-full overflow-visible" aria-hidden="true">
      {!duduk && <ellipse cx="20" cy="58.5" rx="11" ry="2" fill="#000" opacity=".12" />}
      <g className="kt-tubuh">
        {!duduk && (
          <>
            <rect className="kt-kaki-k" x="13" y="40" width="6" height="18" rx="3" fill={r.celana} />
            <rect className="kt-kaki-n" x="21" y="40" width="6" height="18" rx="3" fill={r.celana} />
          </>
        )}
        <rect className="kt-lengan-k" x="5" y="24" width="6" height="15" rx="3" fill={r.baju} />
        <rect className="kt-lengan-n" x="29" y="24" width="6" height="15" rx="3" fill={r.baju} />
        <rect x="9" y="22" width="22" height="22" rx="8" fill={r.baju} />
        {belakang ? (
          // tampak punggung: rambut/hijab menutup kepala, tanpa wajah
          r.hijab ? (
            <path d="M9 15 Q8 28 13 29 L27 29 Q32 28 31 15 A11 11 0 0 0 9 15Z" fill={r.hijab} />
          ) : (
            <>
              <circle cx="20" cy="14" r="8" fill={r.kulit} />
              <circle cx="20" cy="13" r="8.4" fill={r.rambut} />
            </>
          )
        ) : (
          <>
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
          </>
        )}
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
  const { wib, malam, senja } = suasana(jam);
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

      {/* karpet di bawah meja sharing */}
      <ellipse cx="480" cy="268" rx="230" ry="48" fill="#1e3a8a" opacity=".07" />

      {/* lantai ruang kaca */}
      <rect x="0" y="167" width={RUANG_MANAJER.x2 * 10} height={(RUANG_MANAJER.y2 - 38.8) * 4.3} fill="#dbe4f0" opacity=".55" />
      <rect
        x={RUANG_MEETING.x1 * 10}
        y="167"
        width={1000 - RUANG_MEETING.x1 * 10}
        height={(RUANG_MEETING.y2 - 38.8) * 4.3}
        fill="#e9dcc0"
      />
      {/* dinding kaca samping (tegak lurus ke kamera) */}
      {[RUANG_MANAJER.x2 * 10, RUANG_MEETING.x1 * 10].map((x) => (
        <g key={x}>
          <path d={`M${x} 150 L${x} 284`} stroke="#13235b" strokeWidth="3" />
          <path d={`M${x - 3} 150 L${x + 3} 150`} stroke="#13235b" strokeWidth="3" />
        </g>
      ))}

      {/* ===== Area santai (depan) ===== */}
      {/* sofa (tampak samping, menghadap pojok ice breaking) */}
      <rect x={SOFA.x1 * 10} y={SOFA.y1 * 4.3 - 12} width="16" height={(SOFA.y2 - SOFA.y1) * 4.3 + 12} rx="6" fill="#13235b" />
      <rect
        x={SOFA.x1 * 10}
        y={SOFA.y1 * 4.3 + 6}
        width={(SOFA.x2 - SOFA.x1) * 10 + 4}
        height={(SOFA.y2 - SOFA.y1) * 4.3 - 4}
        rx="7"
        fill="#1e3a8a"
      />
      <rect x={SOFA.x1 * 10 + 10} y={SOFA.y1 * 4.3 + 2} width="12" height="16" rx="4" fill="#d4af37" />

      {/* pojok ice breaking: karpet, meja kecil, bean bag */}
      <ellipse cx={ICE.x * 10} cy={ICE.y * 4.3} rx="86" ry="30" fill="#fde68a" stroke="#d4af37" strokeWidth="3" />
      <ellipse cx={ICE.x * 10} cy={ICE.y * 4.3 + 4} rx="20" ry="7" fill="#cbd5e1" />
      <ellipse cx={ICE.x * 10} cy={ICE.y * 4.3} rx="20" ry="7" fill="#fff" />
      <rect
        x={ICE.x * 10 - 10}
        y={ICE.y * 4.3 - 3}
        width="6"
        height="8"
        fill="#ef4444"
        transform={`rotate(-15 ${ICE.x * 10} ${ICE.y * 4.3})`}
      />
      <rect
        x={ICE.x * 10 + 3}
        y={ICE.y * 4.3 - 4}
        width="6"
        height="8"
        fill="#3b82f6"
        transform={`rotate(12 ${ICE.x * 10} ${ICE.y * 4.3})`}
      />
      {['#f59e0b', '#ef4444', '#14b8a6', '#8b5cf6', '#ec4899'].map((w, i) => {
        const k = SIMPUL_DENAH[`i${i}`];
        return <ellipse key={w} cx={k.x * 10} cy={k.y * 4.3 + 2} rx="17" ry="8" fill={w} />;
      })}

      {/* bar kopi */}
      <rect x={BAR_KOPI.x1 * 10} y={BAR_KOPI.y1 * 4.3 + 6} width={(BAR_KOPI.x2 - BAR_KOPI.x1) * 10} height="26" fill="#7f5539" />
      <rect x={BAR_KOPI.x1 * 10 - 3} y={BAR_KOPI.y1 * 4.3} width={(BAR_KOPI.x2 - BAR_KOPI.x1) * 10 + 6} height="8" rx="2" fill="#f1f5f9" />
      <rect x={BAR_KOPI.x1 * 10} y={BAR_KOPI.y1 * 4.3 + 16} width={(BAR_KOPI.x2 - BAR_KOPI.x1) * 10} height="2.5" fill="#d4af37" />
      <rect x={BAR_KOPI.x2 * 10 - 44} y={BAR_KOPI.y1 * 4.3 - 30} width="30" height="30" rx="4" fill="#1f2937" />
      <circle cx={BAR_KOPI.x2 * 10 - 20} cy={BAR_KOPI.y1 * 4.3 - 21} r="2" fill="#22c55e" />
      <g className="kt-uap" stroke="#94a3b8" strokeWidth="2" fill="none" strokeLinecap="round">
        <path d={`M${BAR_KOPI.x2 * 10 - 33} ${BAR_KOPI.y1 * 4.3 - 33} q-3 -5 0 -10`} />
        <path d={`M${BAR_KOPI.x2 * 10 - 27} ${BAR_KOPI.y1 * 4.3 - 33} q3 -5 0 -10`} />
      </g>
      {[0, 14, 28].map((dx, i) => (
        <rect
          key={dx}
          x={BAR_KOPI.x1 * 10 + 12 + dx}
          y={BAR_KOPI.y1 * 4.3 - 9}
          width="8"
          height="9"
          rx="2"
          fill={i === 1 ? '#d4af37' : '#fff'}
        />
      ))}

      {/* label area */}
      {(
        [
          [SOFA.x1 * 10 + 20, SOFA.y2 * 4.3 + 16, '🛋️ Sofa'],
          [ICE.x * 10, ICE.y * 4.3 + 44, '🎲 Pojok Ice Breaking'],
          [((BAR_KOPI.x1 + BAR_KOPI.x2) / 2) * 10, BAR_KOPI.y2 * 4.3 + 18, '☕ Bar Kopi'],
        ] as const
      ).map(([x, y, t]) => (
        <g key={t}>
          <rect x={x - t.length * 3.4} y={y - 11} width={t.length * 6.8} height="16" rx="8" fill="#fff" opacity=".92" />
          <text x={x} y={y + 1} textAnchor="middle" fontSize="10" fontWeight="600" fill="#13235b">
            {t}
          </text>
        </g>
      ))}

      {/* tanaman */}
      {[
        [26, 425],
        [978, 425],
      ].map(([x, y]) => (
        <g key={x}>
          <path d={`M${x} ${y - 20} q-14 -18 -6 -34 q4 16 6 20 q2 -22 12 -30 q2 20 -6 34 q14 -10 18 -8 q-8 14 -24 18z`} fill="#16a34a" />
          <rect x={x - 11} y={y - 20} width="22" height="22" rx="3" fill="#b45309" />
        </g>
      ))}
    </svg>
  );
}

/** Dinding kaca depan sebuah ruang (digambar di depan orang di dalamnya), dengan celah pintu. */
function KacaDepan({ r, label }: { r: Ruang; label: string }) {
  const kiri = Math.max(0, r.x1);
  const kanan = Math.min(100, r.x2);
  const bagian = [
    [kiri, r.pintu[0]],
    [r.pintu[1], kanan],
  ];
  return (
    <>
      {bagian.map(([a, b]) => (
        <div
          key={a}
          className="pointer-events-none absolute border-x-2 border-b-[3px] border-t-[3px] border-navy/80 bg-sky-200/20"
          style={{ left: `${a}%`, width: `${b - a}%`, top: `${r.y2 - 14}%`, height: '14%', zIndex: r.y2 }}
        />
      ))}
      <span
        className="pointer-events-none absolute -translate-x-1/2 whitespace-nowrap rounded-full bg-white/90 px-[0.6cqw] font-semibold text-navy shadow-sm"
        style={{ left: `${(r.pintu[0] + r.pintu[1]) / 2}%`, top: `${r.y2 + 0.8}%`, zIndex: r.y2 + 1, fontSize: 'max(9px, 1cqw)' }}
      >
        {label}
      </span>
    </>
  );
}

/** Meja sharing (tampak depan-atas) dengan laptop setiap kursi. */
function MejaSharing2D({ aktif }: { aktif: string | null }) {
  const m = MEJA_SHARING;
  return (
    <div
      className="pointer-events-none absolute"
      style={{ left: `${m.x1}%`, width: `${m.x2 - m.x1}%`, top: '53%', height: '13%', zIndex: 62 }}
    >
      <svg viewBox="0 0 280 56" preserveAspectRatio="none" className="h-full w-full overflow-visible" aria-hidden="true">
        <path d="M6 0 H274 L280 30 H0 Z" fill="#c49a6c" />
        <rect x="0" y="30" width="280" height="7" fill="#8b5e3c" />
        <rect x="14" y="37" width="7" height="19" fill="#8b5e3c" />
        <rect x="259" y="37" width="7" height="19" fill="#8b5e3c" />
        <ellipse cx="140" cy="15" rx="7" ry="4" fill="#e2e8f0" />
        <circle cx="140" cy="9" r="6" fill="#16a34a" />
      </svg>
      {KARYAWAN_AI.filter((k) => k.nama !== 'Bima').map((k) => {
        const s = SIMPUL_DENAH[KURSI_KERJA[k.nama]];
        const sisiBelakang = s.y < m.y1;
        const sibuk = aktif === k.nama;
        return (
          <div
            key={k.nama}
            className="absolute -translate-x-1/2"
            style={{
              left: `${((s.x - m.x1) / (m.x2 - m.x1)) * 100}%`,
              top: sisiBelakang ? '2%' : '22%',
              width: '2.6cqw',
              height: '1.7cqw',
            }}
          >
            {sisiBelakang ? (
              // punggung laptop (layar menghadap pemakai di belakang meja)
              <div className="h-full w-full rounded-sm bg-slate-400 shadow-sm" />
            ) : (
              <div
                className={`flex h-full w-full items-center justify-center rounded-sm border-2 border-slate-500 text-[0.9cqw] ${sibuk ? 'kt-layar bg-sky-300' : 'bg-slate-700'}`}
              >
                {k.ikon}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function MejaManajer2D({ ikon, aktif }: { ikon: string; aktif: boolean }) {
  return (
    <div
      className="pointer-events-none absolute"
      style={{ left: `${MEJA_MANAJER.x}%`, top: '55.5%', width: '12cqw', height: '6cqw', transform: 'translate(-50%, -100%)', zIndex: 55 }}
    >
      <Meja ikon={ikon} aktif={aktif} />
    </div>
  );
}

function MejaMeeting2D() {
  const { x, y, rx, ry } = MEJA_MEETING;
  return (
    <div
      className="pointer-events-none absolute"
      style={{ left: `${x - rx}%`, width: `${rx * 2}%`, top: `${y - ry - 1}%`, height: `${(ry + 1) * 2 + 2}%`, zIndex: y }}
    >
      <svg viewBox="0 0 100 60" preserveAspectRatio="none" className="h-full w-full" aria-hidden="true">
        <ellipse cx="50" cy="33" rx="49" ry="24" fill="#94a3b8" />
        <ellipse cx="50" cy="28" rx="49" ry="24" fill="#f8fafc" stroke="#cbd5e1" />
        <rect x="30" y="20" width="16" height="10" rx="1" fill="#fde68a" transform="rotate(-8 38 25)" />
      </svg>
    </div>
  );
}

export default function RuangKantor({
  aktif,
  onPilih,
  rapat,
}: {
  aktif: string | null;
  onPilih: (nama: string) => void;
  rapat: SinyalRapat;
}) {
  const { pos, gelembung, jam } = useKantorHidup(aktif, 0.43, rapat);

  return (
    <div className="overflow-x-auto rounded-2xl">
      <style>{GAYA}</style>
      <div
        className="kt-adegan relative mx-auto aspect-[1000/430] w-full min-w-[720px] max-w-[1100px] select-none overflow-hidden rounded-2xl border border-navy/10 shadow-sm"
        style={{ containerType: 'inline-size' }}
      >
        <Latar jam={jam} />
        <KacaDepan r={RUANG_MANAJER} label="🧑‍💼 Ruang Manajer" />
        <KacaDepan r={RUANG_MEETING} label="🤝 Ruang Meeting" />
        <MejaManajer2D ikon={KARYAWAN_AI[0].ikon} aktif={aktif === 'Bima'} />
        <MejaSharing2D aktif={aktif} />
        <MejaMeeting2D />

        {KARYAWAN_AI.map((k) => {
          const p = pos[k.nama];
          const sibuk = aktif === k.nama;
          const duduk = p.mode === 'duduk' || p.mode === 'rapat';
          const tampilSibuk = sibuk && p.mode === 'duduk';
          const teks = tampilSibuk ? '⏳ Sedang bekerja...' : gelembung[k.nama];
          return (
            <button
              key={`orang-${k.nama}`}
              type="button"
              onClick={() => onPilih(k.nama)}
              aria-label={`${k.nama}, ${k.peran}`}
              title={`${k.nama} — ${k.peran}: ${k.tugas}`}
              className={`kt-orang absolute ${p.mode === 'jalan' ? 'kt-jalan' : p.mode === 'duduk' ? 'kt-duduk' : ''} ${sibuk ? 'kt-sibuk' : ''}`}
              style={{
                left: `${p.x}%`,
                top: `${p.y + (duduk ? 3 : 0)}%`,
                width: '4cqw',
                height: '6cqw',
                transitionDuration: `${p.dur}s`,
                zIndex: Math.round(p.y),
              }}
            >
              <div style={{ transform: `scaleX(${p.hadap})` }} className="h-full w-full">
                <Orang nama={k.nama} belakang={p.belakang} duduk={duduk} />
              </div>
              <span className="absolute bottom-full left-1/2 mb-[0.3cqw] flex -translate-x-1/2 flex-col items-center gap-[0.3cqw]">
                {teks && (
                  <span
                    className={`kt-gelembung whitespace-nowrap rounded-full px-[0.8cqw] py-[0.25cqw] font-medium shadow ${
                      tampilSibuk ? 'bg-emas text-navy' : 'bg-white text-gray-700'
                    }`}
                    style={{ fontSize: 'max(9px, 1.05cqw)' }}
                  >
                    {teks}
                  </span>
                )}
                <span
                  className={`whitespace-nowrap rounded px-[0.5cqw] font-bold leading-tight shadow-sm ${sibuk ? 'bg-emas text-navy' : 'bg-navy/85 text-white'}`}
                  style={{ fontSize: 'max(8px, 0.95cqw)' }}
                >
                  {k.nama}
                </span>
              </span>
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
