import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { PO_TUTUP_TEKS } from '../config/toko';
import { useCart } from '../context/CartContext';
import { usePoStatus } from '../hooks/usePoStatus';
import { cn } from '../lib/util';

const MENU = [
  { ke: '/', teks: 'Beranda' },
  { ke: '/katalog', teks: 'Katalog' },
  { ke: '/cek-pesanan', teks: 'Cek Pesanan' },
  { ke: '/syarat', teks: 'Syarat' },
];

export function BannerPo() {
  const { tutup } = usePoStatus();
  return (
    <div
      className={cn(
        'py-1.5 text-center text-xs font-semibold tracking-wide',
        tutup ? 'bg-red-600 text-white' : 'bg-gradient-to-r from-emas via-emas-terang to-emas text-navy-deeper',
      )}
    >
      {tutup ? '⛔ PO ditutup' : `✦ PO ditutup ${PO_TUTUP_TEKS} · Tanpa ongkir ✈️ ✦`}
    </div>
  );
}

/** Logo teks STARJASTIP dengan ikon bintang emas. */
export function Logo({ terang = false }: { terang?: boolean }) {
  return (
    <Link to="/" className="group flex items-center gap-2">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-navy to-navy-deeper shadow-md ring-1 ring-emas/40 transition group-hover:rotate-6">
        <svg viewBox="0 0 24 24" className="h-5 w-5 text-emas-terang" fill="currentColor" aria-hidden>
          <path d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7L12 17.3 5.8 20.9l1.6-7L2 9.2l7.1-.6z" />
        </svg>
      </span>
      <span className={cn('font-judul text-xl font-bold tracking-wide', terang ? 'text-white' : 'text-navy')}>
        STAR<span className="text-emas">JASTIP</span>
      </span>
    </Link>
  );
}

export default function Navbar() {
  const { jumlahItem } = useCart();
  const [buka, setBuka] = useState(false);

  return (
    <header className="sticky top-0 z-40">
      <BannerPo />
      <nav className="border-b border-navy/10 bg-white/90 backdrop-blur-md">
        <div className="wadah flex h-16 items-center justify-between gap-4">
          <Logo />

          <div className="hidden items-center gap-1 md:flex">
            {MENU.map((m) => (
              <NavLink
                key={m.ke}
                to={m.ke}
                end
                className={({ isActive }) =>
                  cn(
                    'relative rounded-lg px-3 py-2 text-sm font-semibold transition',
                    isActive ? 'text-navy' : 'text-gray-500 hover:text-navy',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    {m.teks}
                    <span
                      className={cn(
                        'absolute inset-x-3 -bottom-[13px] h-[3px] rounded-full bg-emas transition',
                        isActive ? 'opacity-100' : 'opacity-0',
                      )}
                    />
                  </>
                )}
              </NavLink>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <Link
              to="/keranjang"
              className="relative flex h-11 items-center gap-2 rounded-full bg-navy px-4 text-white shadow-md shadow-navy/25 transition hover:bg-navy-dark"
              aria-label={`Keranjang, ${jumlahItem} item`}
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 7h12l-1 13H7L6 7zm3 0V5a3 3 0 016 0v2" />
              </svg>
              <span className="hidden text-sm font-semibold sm:inline">Keranjang</span>
              {jumlahItem > 0 && (
                <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-emas px-1.5 text-xs font-bold text-navy-deeper">
                  {jumlahItem > 99 ? '99+' : jumlahItem}
                </span>
              )}
            </Link>
            <button
              className="flex h-11 w-11 items-center justify-center rounded-full text-navy hover:bg-navy-light md:hidden"
              onClick={() => setBuka((b) => !b)}
              aria-label="Menu"
              aria-expanded={buka}
            >
              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2}>
                {buka ? (
                  <path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" />
                ) : (
                  <path strokeLinecap="round" d="M4 7h16M4 12h16M4 17h10" />
                )}
              </svg>
            </button>
          </div>
        </div>

        {buka && (
          <div className="border-t border-navy/10 bg-white px-2 pb-3 pt-1 md:hidden">
            {MENU.map((m) => (
              <NavLink
                key={m.ke}
                to={m.ke}
                end
                onClick={() => setBuka(false)}
                className={({ isActive }) =>
                  cn(
                    'mt-1 block rounded-xl px-4 py-3 text-base font-semibold',
                    isActive ? 'bg-navy text-white' : 'text-gray-700 hover:bg-navy-soft',
                  )
                }
              >
                {m.teks}
              </NavLink>
            ))}
          </div>
        )}
      </nav>
    </header>
  );
}
