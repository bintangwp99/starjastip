// =========================================================
// Edge Function: kelola-staf
// Tambah / hapus akun staf (admin atau kasir) dari menu admin.
//
// Membuat user Supabase butuh kunci server (service role), jadi harus lewat
// fungsi ini — kunci tidak pernah ada di browser.
// Hanya bisa dipanggil oleh ADMIN yang sudah verifikasi Google Authenticator.
//
// SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY otomatis tersedia di Edge Function.
// =========================================================
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (status: number, data: unknown) =>
  new Response(JSON.stringify(data), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

/** Baca isi JWT (setelah token divalidasi oleh auth.getUser). */
function isiJwt(token: string): Record<string, unknown> {
  try {
    const b64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(b64.padEnd(Math.ceil(b64.length / 4) * 4, '=')));
  } catch {
    return {};
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json(405, { error: 'Metode tidak didukung' });

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

  // ---- 1) Pastikan pemanggil = admin + sudah Google Authenticator ----
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: u, error: errUser } = await db.auth.getUser(token);
  if (errUser || !u.user) return json(401, { error: 'Sesi tidak valid, silakan login ulang' });
  if (isiJwt(token).aal !== 'aal2') return json(403, { error: 'Wajib verifikasi Google Authenticator' });

  const { data: saya } = await db.from('staf').select('peran').eq('user_id', u.user.id).maybeSingle();
  if (saya?.peran !== 'admin') return json(403, { error: 'Hanya admin yang boleh mengelola staf' });

  // ---- 2) Jalankan aksi ----
  let body: Record<string, string>;
  try {
    body = await req.json();
  } catch {
    return json(400, { error: 'Data tidak valid' });
  }

  if (body.aksi === 'tambah') {
    const nama = (body.nama ?? '').trim();
    const email = (body.email ?? '').trim().toLowerCase();
    const password = body.password ?? '';
    const peran = body.peran;
    if (!nama) return json(400, { error: 'Nama wajib diisi' });
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json(400, { error: 'Format email tidak valid' });
    if (password.length < 8) return json(400, { error: 'Password minimal 8 karakter' });
    if (peran !== 'admin' && peran !== 'kasir') return json(400, { error: 'Peran tidak valid' });

    const { data: baru, error } = await db.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { nama },
    });
    if (error || !baru.user) {
      const pesan = /already|registered|exists/i.test(error?.message ?? '')
        ? 'Email ini sudah terdaftar'
        : `Gagal membuat akun: ${error?.message}`;
      return json(400, { error: pesan });
    }
    const { error: errStaf } = await db.from('staf').insert({ user_id: baru.user.id, nama, email, peran });
    if (errStaf) {
      await db.auth.admin.deleteUser(baru.user.id); // batalkan agar tidak ada akun yatim
      return json(500, { error: `Gagal menyimpan staf: ${errStaf.message}` });
    }
    return json(200, { ok: true });
  }

  if (body.aksi === 'hapus') {
    if (!body.user_id) return json(400, { error: 'user_id wajib' });
    if (body.user_id === u.user.id) return json(400, { error: 'Tidak bisa menghapus akun sendiri' });
    const { error } = await db.auth.admin.deleteUser(body.user_id); // baris staf ikut terhapus (cascade)
    if (error) return json(500, { error: `Gagal menghapus: ${error.message}` });
    return json(200, { ok: true });
  }

  return json(400, { error: 'Aksi tidak dikenal' });
});
