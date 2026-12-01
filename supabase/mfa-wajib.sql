-- =========================================================
-- WAJIB GOOGLE AUTHENTICATOR (MFA TOTP) UNTUK AKSES ADMIN
-- Jalankan SEKALI di SQL Editor Supabase (database yang sudah ada).
-- (schema.sql versi terbaru sudah berisi aturan yang sama.)
--
-- Admin yang baru login email+password (aal1) TIDAK bisa membaca/mengubah
-- data apa pun. Harus verifikasi kode Google Authenticator dulu (aal2).
-- =========================================================

-- true hanya jika sesi sudah lolos verifikasi 2 langkah
create or replace function public.admin_terverifikasi()
returns boolean
language sql
stable
as $$
  select coalesce((auth.jwt() ->> 'aal') = 'aal2', false);
$$;

-- ---------- Tabel ----------
drop policy if exists "admin kelola batch"      on public.batch;
drop policy if exists "admin kelola produk"     on public.produk;
drop policy if exists "admin kelola pengaturan" on public.pengaturan;
drop policy if exists "admin kelola pemesan"    on public.pemesan;
drop policy if exists "admin kelola pesanan"    on public.pesanan;
drop policy if exists "admin kelola item"       on public.item_pesanan;
drop policy if exists "publik lihat produk aktif" on public.produk;

create policy "publik lihat produk aktif" on public.produk
  for select to anon, authenticated using (aktif = true or public.admin_terverifikasi());

create policy "admin kelola batch"      on public.batch        for all to authenticated
  using (public.admin_terverifikasi()) with check (public.admin_terverifikasi());
create policy "admin kelola produk"     on public.produk       for all to authenticated
  using (public.admin_terverifikasi()) with check (public.admin_terverifikasi());
create policy "admin kelola pengaturan" on public.pengaturan   for all to authenticated
  using (public.admin_terverifikasi()) with check (public.admin_terverifikasi());
create policy "admin kelola pemesan"    on public.pemesan      for all to authenticated
  using (public.admin_terverifikasi()) with check (public.admin_terverifikasi());
create policy "admin kelola pesanan"    on public.pesanan      for all to authenticated
  using (public.admin_terverifikasi()) with check (public.admin_terverifikasi());
create policy "admin kelola item"       on public.item_pesanan for all to authenticated
  using (public.admin_terverifikasi()) with check (public.admin_terverifikasi());

-- ---------- Foto produk (Storage) ----------
drop policy if exists "admin upload foto" on storage.objects;
drop policy if exists "admin ubah foto"   on storage.objects;
drop policy if exists "admin hapus foto"  on storage.objects;

create policy "admin upload foto" on storage.objects
  for insert to authenticated with check (bucket_id = 'produk' and public.admin_terverifikasi());
create policy "admin ubah foto" on storage.objects
  for update to authenticated using (bucket_id = 'produk' and public.admin_terverifikasi());
create policy "admin hapus foto" on storage.objects
  for delete to authenticated using (bucket_id = 'produk' and public.admin_terverifikasi());

-- =========================================================
-- RESET jika HP admin hilang / ganti HP (jalankan manual, ganti email):
--
-- delete from auth.mfa_factors
-- where user_id = (select id from auth.users where email = 'email-admin@contoh.com');
--
-- Setelah itu, login lagi di /admin → muncul QR baru untuk didaftarkan.
-- =========================================================
