import { Outlet } from 'react-router-dom';
import { supabaseSiap } from '../lib/supabase';
import Footer from './Footer';
import Navbar from './Navbar';
import TombolWaMelayang from './TombolWaMelayang';

export function PeringatanEnv() {
  if (supabaseSiap) return null;
  return (
    <div className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900">
      ⚠️ Database belum terhubung. Salin <code>.env.example</code> menjadi <code>.env</code> lalu isi
      URL &amp; anon key Supabase (lihat README).
    </div>
  );
}

export default function Layout() {
  return (
    <div className="flex min-h-screen flex-col">
      <PeringatanEnv />
      <Navbar />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
      <TombolWaMelayang />
    </div>
  );
}
