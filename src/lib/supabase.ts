import { createClient } from '@supabase/supabase-js';

// Hanya ANON key di frontend. JANGAN pernah menaruh service_role key di sini.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** false jika .env belum diisi — UI akan menampilkan peringatan, bukan crash. */
export const supabaseSiap = Boolean(url && anonKey);

export const supabase = createClient(
  url || 'https://belum-diatur.supabase.co',
  anonKey || 'belum-diatur',
);

export const BUCKET_PRODUK = 'produk';

/** Ubah error Supabase/Postgres menjadi pesan ramah Bahasa Indonesia. */
export function pesanError(err: unknown): string {
  if (!supabaseSiap) return 'Koneksi database belum diatur. Isi file .env terlebih dahulu.';
  const msg =
    typeof err === 'object' && err && 'message' in err ? String((err as { message: string }).message) : String(err);
  if (/failed to fetch|network/i.test(msg)) return 'Gagal terhubung ke server. Periksa koneksi internet Anda.';
  if (/invalid login credentials/i.test(msg)) return 'Email atau password salah.';
  if (/JWT|not authorized|permission denied/i.test(msg)) return 'Sesi berakhir atau akses ditolak. Silakan login ulang.';
  return msg || 'Terjadi kesalahan. Silakan coba lagi.';
}
