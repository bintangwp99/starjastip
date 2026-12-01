import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase, supabaseSiap } from '../lib/supabase';

/**
 * Tingkat keamanan sesi (Supabase MFA):
 * - aal1 = baru login email + password
 * - aal2 = sudah verifikasi kode Google Authenticator (TOTP)
 * Halaman admin & data di database hanya bisa diakses dengan aal2.
 */
export type Aal = 'aal1' | 'aal2';

interface AuthValue {
  session: Session | null;
  aal: Aal | null;
  memuat: boolean;
  keluar: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [memuatSesi, setMemuatSesi] = useState(supabaseSiap);
  // null = belum diperiksa untuk sesi ini
  const [aal, setAal] = useState<Aal | null>(null);

  useEffect(() => {
    if (!supabaseSiap) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setMemuatSesi(false);
    });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  // Periksa ulang tingkat keamanan setiap sesi berubah
  // (login, verifikasi Google Authenticator, refresh token).
  useEffect(() => {
    if (!session) {
      setAal(null);
      return;
    }
    let batal = false;
    supabase.auth.mfa.getAuthenticatorAssuranceLevel().then(({ data }) => {
      if (!batal) setAal((data?.currentLevel as Aal | undefined) ?? 'aal1');
    });
    return () => {
      batal = true;
    };
  }, [session]);

  const keluar = async () => {
    await supabase.auth.signOut();
    setSession(null);
    setAal(null);
  };

  // Masih memuat jika sesi belum dibaca, atau sudah login tapi tingkat keamanan belum diketahui.
  const memuat = memuatSesi || (!!session && aal === null);

  return <AuthContext.Provider value={{ session, aal, memuat, keluar }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus dipakai di dalam AuthProvider');
  return ctx;
}
