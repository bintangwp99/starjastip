import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Kosong, Spinner } from './Umum';

/**
 * Lindungi /admin/* — wajib login, sudah verifikasi Google Authenticator (aal2),
 * dan terdaftar sebagai staf (admin/kasir).
 * Database juga menolak akses tanpa syarat ini (lihat supabase/staf-kasir.sql).
 */
export default function AdminGuard() {
  const { session, aal, peran, memuat, keluar } = useAuth();
  const lokasi = useLocation();
  if (memuat) return <Spinner teks="Memeriksa sesi..." />;
  if (!session || aal !== 'aal2') return <Navigate to="/admin/login" replace state={{ dari: lokasi.pathname }} />;
  if (!peran) {
    return (
      <Kosong ikon="⛔" judul="Akun belum terdaftar sebagai staf">
        <p>Minta admin menambahkan akun Anda di menu Staf.</p>
        <button className="btn-utama mt-6" onClick={keluar}>
          Keluar
        </button>
      </Kosong>
    );
  }
  return <Outlet />;
}

/** Halaman khusus admin (produk, rekap, staf). Kasir diarahkan ke daftar pesanan. */
export function HanyaAdmin() {
  const { peran } = useAuth();
  if (peran !== 'admin') return <Navigate to="/admin" replace />;
  return <Outlet />;
}
