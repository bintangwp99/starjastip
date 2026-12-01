import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase, supabaseSiap } from '../lib/supabase';
import type { Peran } from '../lib/types';

/**
 * Tingkat keamanan sesi (Supabase MFA):
 * - aal1 = baru login email + password
 * - aal2 = sudah verifikasi kode Google Authenticator (TOTP)
 * Halaman admin & data di database hanya bisa diakses dengan aal2.
 */
export type Aal = 'aal1' | 'aal2';

interface InfoStaf {
  aal: Aal;
  peran: Peran | null; // null = akun bukan staf
  nama: string | null;
}

interface AuthValue {
  session: Session | null;
  aal: Aal | null;
  peran: Peran | null;
  nama: string | null;
  memuat: boolean;
  keluar: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

async function muatInfo(userId: string): Promise<InfoStaf> {
  const [{ data: a }, { data: s, error }] = await Promise.all([
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    supabase.from('staf').select('peran, nama').eq('user_id', userId).maybeSingle(),
  ]);
  const aal = ((a?.currentLevel as Aal | undefined) ?? 'aal1') as Aal;
  // Tabel staf belum dibuat (staf-kasir.sql belum dijalankan) → semua akun dianggap admin seperti sebelumnya.
  if (error && /staf|does not exist|schema cache/i.test(error.message)) return { aal, peran: 'admin', nama: null };
  return { aal, peran: (s?.peran as Peran | undefined) ?? null, nama: s?.nama ?? null };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [memuatSesi, setMemuatSesi] = useState(supabaseSiap);
  // null = belum diperiksa untuk sesi ini
  const [info, setInfo] = useState<InfoStaf | null>(null);

  useEffect(() => {
    if (!supabaseSiap) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setMemuatSesi(false);
    });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  // Periksa ulang tingkat keamanan & peran setiap sesi berubah
  // (login, verifikasi Google Authenticator, refresh token).
  const userId = session?.user.id;
  const token = session?.access_token;
  useEffect(() => {
    if (!userId) {
      setInfo(null);
      return;
    }
    let batal = false;
    muatInfo(userId).then((i) => {
      if (!batal) setInfo(i);
    });
    return () => {
      batal = true;
    };
  }, [userId, token]);

  const keluar = async () => {
    await supabase.auth.signOut();
    setSession(null);
    setInfo(null);
  };

  // Masih memuat jika sesi belum dibaca, atau sudah login tapi info keamanan belum diketahui.
  const memuat = memuatSesi || (!!session && info === null);

  return (
    <AuthContext.Provider
      value={{ session, aal: info?.aal ?? null, peran: info?.peran ?? null, nama: info?.nama ?? null, memuat, keluar }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus dipakai di dalam AuthProvider');
  return ctx;
}
