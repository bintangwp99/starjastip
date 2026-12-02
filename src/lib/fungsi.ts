import { supabase } from './supabase';

/** Panggil Supabase Edge Function dan ambil pesan error yang jelas (Bahasa Indonesia). */
export async function panggilFungsi<T = unknown>(
  nama: string,
  body: Record<string, unknown>,
): Promise<{ data: T | null; error: string | null }> {
  const { data, error } = await supabase.functions.invoke(nama, { body });
  if (!error) return { data: data as T, error: null };
  try {
    const isi = await (error as { context?: Response }).context?.json();
    if (isi?.error) return { data: null, error: String(isi.error) };
  } catch {
    /* abaikan */
  }
  return {
    data: null,
    error: /Failed to send|fetch/i.test(error.message)
      ? `Fungsi ${nama} belum di-deploy di Supabase (lihat README).`
      : error.message,
  };
}
