import { type ReactNode } from 'react';

/** Bendera UAE (SVG) — emoji bendera tidak tampil di Windows. */
export function BenderaUAE({ className = 'h-3.5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 12 6" className={`inline-block shrink-0 rounded-[2px] shadow-sm ${className}`} aria-label="Bendera UAE" role="img">
      <rect width="12" height="2" fill="#00732F" />
      <rect y="2" width="12" height="2" fill="#FFFFFF" />
      <rect y="4" width="12" height="2" fill="#000000" />
      <rect width="3" height="6" fill="#FF0000" />
    </svg>
  );
}

export function Spinner({ teks = 'Memuat...' }: { teks?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-gray-500">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-navy/10 border-t-emas" />
      <p className="text-sm">{teks}</p>
    </div>
  );
}

export function KotakError({ pesan, onUlang }: { pesan: string; onUlang?: () => void }) {
  return (
    <div className="mx-auto my-8 max-w-md rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
      <p className="text-3xl">😔</p>
      <p className="mt-2 text-sm text-red-800">{pesan}</p>
      {onUlang && (
        <button className="btn-halus mt-4" onClick={onUlang}>
          Coba lagi
        </button>
      )}
    </div>
  );
}

export function Kosong({ ikon, judul, children }: { ikon: string; judul: string; children?: ReactNode }) {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-navy-light text-5xl ring-8 ring-navy-soft">
        {ikon}
      </div>
      <h2 className="mt-6 text-2xl font-bold text-navy">{judul}</h2>
      <div className="mt-3 text-gray-600">{children}</div>
    </div>
  );
}

export function JudulHalaman({ judul, sub }: { judul: string; sub?: string }) {
  return (
    <div className="mb-8">
      <div className="garis-emas mb-3" />
      <h1 className="text-3xl font-bold text-navy sm:text-4xl">{judul}</h1>
      {sub && <p className="mt-2 text-gray-600">{sub}</p>}
    </div>
  );
}

/** Pita judul halaman berlatar navy dengan pola Arab. */
export function HeaderHalaman({ judul, sub, children }: { judul: string; sub?: string; children?: ReactNode }) {
  return (
    <section className="relative overflow-hidden bg-gradient-to-br from-navy-deeper via-navy-dark to-navy text-white">
      <div className="pola-arab pointer-events-none absolute inset-0 opacity-[0.07]" />
      <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-emas/20 blur-3xl" />
      <div className="wadah relative py-10 sm:py-14">
        <div className="garis-emas mb-3" />
        <h1 className="text-3xl font-bold sm:text-4xl">{judul}</h1>
        {sub && <p className="mt-2 text-white/70">{sub}</p>}
        {children}
      </div>
    </section>
  );
}

export function LabelTanpaOngkir() {
  return (
    <p className="flex items-center justify-center gap-2 rounded-xl border border-emas/30 bg-emas-light px-3 py-2.5 text-center text-sm font-semibold text-navy">
      Tanpa ongkir — dibawa langsung dari UAE ✈️
    </p>
  );
}
