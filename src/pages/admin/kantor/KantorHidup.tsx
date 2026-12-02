import { Component, lazy, Suspense, useState, type ReactNode } from 'react';
import { kurangiGerak, type SinyalRapat } from './otakKantor';
import RuangKantor from './RuangKantor';

// Kode 3D (Three.js) hanya diunduh saat tampilan 3D dibuka.
const Kantor3D = lazy(() => import('./Kantor3D'));

const KUNCI = 'starjastip_kantor_tampilan';

function dukungWebGl() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

/** Jika 3D gagal (driver grafis, memori), kembali ke 2D tanpa merusak halaman. */
class Pengaman extends Component<{ cadangan: ReactNode; children: ReactNode }, { gagal: boolean }> {
  state = { gagal: false };
  static getDerivedStateFromError() {
    return { gagal: true };
  }
  render() {
    return this.state.gagal ? this.props.cadangan : this.props.children;
  }
}

/** Ruang kantor: 3D (bawaan) atau 2D (ringan / perangkat lama / "kurangi gerakan"). */
export default function KantorHidup({
  aktif,
  onPilih,
  rapat,
}: {
  aktif: string | null;
  onPilih: (nama: string) => void;
  rapat: SinyalRapat;
}) {
  const [bisa3d] = useState(() => dukungWebGl() && !kurangiGerak());
  const [mode, setMode] = useState<'3d' | '2d'>(() => (bisa3d && localStorage.getItem(KUNCI) !== '2d' ? '3d' : '2d'));

  // Tombol ice breaking: semua yang senggang berkumpul di pojok ice breaking.
  const [santai, setSantai] = useState(0);
  const sinyal = { ...rapat, santai };

  function ganti(m: '3d' | '2d') {
    setMode(m);
    localStorage.setItem(KUNCI, m);
  }

  const dua = <RuangKantor aktif={aktif} onPilih={onPilih} rapat={sinyal} />;

  return (
    <div className="relative">
      {mode === '3d' ? (
        <Pengaman cadangan={dua}>
          <Suspense
            fallback={
              <div className="flex h-[380px] items-center justify-center rounded-2xl border border-navy/10 bg-[#f5efe2] text-sm text-gray-500 sm:h-[460px] lg:h-[520px]">
                🏗️ Menyiapkan kantor 3D...
              </div>
            }
          >
            <Kantor3D aktif={aktif} onPilih={onPilih} rapat={sinyal} />
          </Suspense>
        </Pengaman>
      ) : (
        dua
      )}
      <div className="absolute right-3 top-3 z-[60] flex gap-2">
        <button
          type="button"
          onClick={() => setSantai((n) => n + 1)}
          className="rounded-full border border-navy/15 bg-white/85 px-3 py-1 text-xs font-semibold text-navy shadow-sm backdrop-blur hover:bg-emas-light"
        >
          🎲 Ice breaking
        </button>
        {bisa3d && (
          <div className="flex overflow-hidden rounded-full border border-navy/15 bg-white/85 text-xs font-semibold shadow-sm backdrop-blur">
            {(['3d', '2d'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => ganti(m)}
                className={`px-3 py-1 ${mode === m ? 'bg-navy text-white' : 'text-navy hover:bg-navy-soft'}`}
              >
                {m === '3d' ? '🧊 3D' : '🖼️ 2D'}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
