import { useState } from 'react';
import { EMOJI_KATEGORI } from '../config/toko';
import { cn } from '../lib/util';

// Gradien placeholder per kategori — selaras dengan tema navy & emas.
const WARNA_KATEGORI: Record<string, string> = {
  Kurma: 'from-amber-50 via-orange-100 to-amber-200',
  Coklat: 'from-orange-50 via-amber-100 to-yellow-200',
  Parfum: 'from-indigo-50 via-violet-100 to-purple-200',
  Makanan: 'from-yellow-50 via-amber-50 to-emas-light',
  Suvenir: 'from-sky-50 via-blue-100 to-indigo-200',
  Fashion: 'from-slate-50 via-slate-100 to-blue-200',
};

/** Foto produk, atau placeholder gradien + emoji kategori jika belum ada foto. */
export default function GambarProduk({
  url,
  kategori,
  alt,
  className,
  kecil = false,
}: {
  url: string | null;
  kategori: string;
  alt: string;
  className?: string;
  kecil?: boolean;
}) {
  const [gagal, setGagal] = useState(false);

  if (url && !gagal) {
    return (
      <img
        src={url}
        alt={alt}
        loading="lazy"
        onError={() => setGagal(true)}
        className={cn('object-cover', className)}
      />
    );
  }
  return (
    <div
      className={cn(
        'relative flex items-center justify-center overflow-hidden bg-gradient-to-br',
        WARNA_KATEGORI[kategori] ?? 'from-gray-50 to-gray-200',
        className,
      )}
      role="img"
      aria-label={alt}
    >
      {!kecil && <div className="pola-arab-gelap pointer-events-none absolute inset-0 opacity-[0.06]" />}
      <span
        className={cn(
          'relative flex items-center justify-center rounded-full bg-white/70 shadow-sm ring-1 ring-white',
          kecil ? 'h-10 w-10 text-xl' : 'h-24 w-24 text-5xl',
        )}
      >
        {EMOJI_KATEGORI[kategori] ?? '🎁'}
      </span>
    </div>
  );
}
