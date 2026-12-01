import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Spinner } from './Umum';

/** Lindungi /admin/* — jika belum login, arahkan ke /admin/login. */
export default function AdminGuard() {
  const { session, memuat } = useAuth();
  const lokasi = useLocation();
  if (memuat) return <Spinner teks="Memeriksa sesi..." />;
  if (!session) return <Navigate to="/admin/login" replace state={{ dari: lokasi.pathname }} />;
  return <Outlet />;
}
