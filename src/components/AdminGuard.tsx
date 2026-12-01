import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Spinner } from './Umum';

/**
 * Lindungi /admin/* — wajib login DAN sudah verifikasi Google Authenticator (aal2).
 * Database juga menolak akses tanpa aal2 (lihat supabase/mfa-wajib.sql).
 */
export default function AdminGuard() {
  const { session, aal, memuat } = useAuth();
  const lokasi = useLocation();
  if (memuat) return <Spinner teks="Memeriksa sesi..." />;
  if (!session || aal !== 'aal2') return <Navigate to="/admin/login" replace state={{ dari: lokasi.pathname }} />;
  return <Outlet />;
}
