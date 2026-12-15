import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { cn } from '../lib/util';
import { PeringatanEnv } from './Layout';

// hanyaAdmin = tidak tampil untuk kasir
const MENU = [
  { ke: '/admin', teks: 'Pesanan', end: true, hanyaAdmin: false },
  { ke: '/admin/kantor-ai', teks: '🤖 Kantor AI', end: false, hanyaAdmin: false },
  { ke: '/admin/referal', teks: 'Referal & Komisi', end: false, hanyaAdmin: false },
  { ke: '/admin/pengunjung', teks: '📊 Pengunjung', end: false, hanyaAdmin: false },
  { ke: '/admin/rekap', teks: 'Rekap Belanja', end: false, hanyaAdmin: true },
  { ke: '/admin/produk', teks: 'Produk', end: false, hanyaAdmin: true },
  { ke: '/admin/harga', teks: '🧮 Rincian Harga', end: false, hanyaAdmin: true },
  { ke: '/admin/staf', teks: 'Staf', end: false, hanyaAdmin: true },
];

export default function AdminLayout() {
  const { session, peran, nama, keluar } = useAuth();
  const nav = useNavigate();
  const menu = MENU.filter((m) => peran === 'admin' || !m.hanyaAdmin);

  return (
    <div className="min-h-screen bg-krem">
      <PeringatanEnv />
      <header className="sticky top-0 z-40 bg-gradient-to-r from-navy-deeper to-navy text-white shadow-lg">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-3">
          <Link to="/admin" className="font-judul text-lg font-bold">
            <span className="text-emas">★</span> STAR<span className="text-emas">JASTIP</span>{' '}
            <span className="ml-1 rounded-md bg-emas/20 px-2 py-0.5 font-sans text-xs font-semibold text-emas-terang">
              {peran === 'kasir' ? 'Kasir' : 'Admin'}
            </span>
          </Link>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-white/50 sm:inline">{nama ?? session?.user.email}</span>
            <Link to="/" className="text-white/70 hover:text-emas-terang">
              Lihat toko ↗
            </Link>
            <button
              className="font-semibold text-red-300 hover:underline"
              onClick={async () => {
                await keluar();
                nav('/admin/login');
              }}
            >
              Keluar
            </button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4">
          {menu.map((m) => (
            <NavLink
              key={m.ke}
              to={m.ke}
              end={m.end}
              className={({ isActive }) =>
                cn(
                  'whitespace-nowrap border-b-[3px] px-3 py-2.5 text-sm font-semibold transition',
                  isActive ? 'border-emas text-white' : 'border-transparent text-white/60 hover:text-white',
                )
              }
            >
              {m.teks}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
