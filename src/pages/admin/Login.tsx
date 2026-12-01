import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Logo } from '../../components/Navbar';
import { PeringatanEnv } from '../../components/Layout';
import { useAuth } from '../../context/AuthContext';
import { pesanError, supabase } from '../../lib/supabase';

export default function Login() {
  const { session } = useAuth();
  const nav = useNavigate();
  const lokasi = useLocation();
  const tujuan = (lokasi.state as { dari?: string } | null)?.dari ?? '/admin';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [memuat, setMemuat] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (session) return <Navigate to={tujuan} replace />;

  async function masuk(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMemuat(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setMemuat(false);
    if (error) setError(pesanError(error));
    else nav(tujuan, { replace: true });
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-gradient-to-br from-navy-deeper via-navy-dark to-navy">
      <div className="pola-arab pointer-events-none absolute inset-0 opacity-[0.07]" />
      <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-emas/20 blur-3xl" />
      <PeringatanEnv />
      <div className="relative flex min-h-[90vh] items-center justify-center px-4">
        <form onSubmit={masuk} className="kartu w-full max-w-sm space-y-4 p-7 shadow-angkat">
          <div className="text-center">
            <div className="flex justify-center">
              <Logo />
            </div>
            <p className="mt-1 text-sm text-gray-500">Login Admin</p>
          </div>
          <div>
            <label className="label">Email</label>
            <input className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div>
            <label className="label">Password</label>
            <input
              className="input"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          <button className="btn-utama w-full" disabled={memuat}>
            {memuat ? 'Masuk...' : 'Masuk'}
          </button>
          <p className="text-center text-xs text-gray-500">Akun admin dibuat manual di dashboard Supabase.</p>
        </form>
      </div>
    </div>
  );
}
