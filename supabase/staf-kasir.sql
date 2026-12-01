-- =========================================================
-- PERAN STAF: ADMIN & KASIR
-- Jalankan SEKALI di SQL Editor Supabase (setelah mfa-wajib.sql).
--
-- admin : akses penuh (pesanan, produk, rekap, kelola staf)
-- kasir : hanya lihat pesanan, ubah status & konfirmasi pembayaran
-- Keduanya tetap WAJIB Google Authenticator (aal2).
-- =========================================================

-- Pengaman: aturan MFA (mfa-wajib.sql) harus sudah terpasang dulu,
-- kalau tidak, kasir bisa mendapat akses penuh dari policy lama.
do $$
begin
  if to_regprocedure('public.admin_terverifikasi()') is null then
    raise exception 'Jalankan supabase/mfa-wajib.sql terlebih dahulu, lalu ulangi file ini.';
  end if;
end $$;

create table if not exists public.staf (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  nama         text not null,
  email        text not null,
  peran        text not null check (peran in ('admin', 'kasir')),
  dibuat_pada  timestamptz not null default now()
);
alter table public.staf enable row level security;

-- Semua akun yang SUDAH ada saat ini = admin (pemilik).
insert into public.staf (user_id, nama, email, peran)
select id, coalesce(raw_user_meta_data ->> 'nama', split_part(email, '@', 1)), email, 'admin'
from auth.users
on conflict (user_id) do nothing;

-- Catat siapa & kapan pembayaran dikonfirmasi.
alter table public.pesanan add column if not exists dikonfirmasi_oleh text;
alter table public.pesanan add column if not exists dikonfirmasi_pada timestamptz;

-- ---------- Fungsi peran ----------
-- Peran user yang login, HANYA jika sudah verifikasi Google Authenticator.
create or replace function public.peran_saya()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select s.peran
  from public.staf s
  where s.user_id = auth.uid()
    and coalesce((auth.jwt() ->> 'aal') = 'aal2', false);
$$;

-- Dipakai semua policy "admin kelola ..." → sekarang hanya peran admin.
create or replace function public.admin_terverifikasi()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.peran_saya() = 'admin', false);
$$;

create or replace function public.staf_terverifikasi()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.peran_saya() in ('admin', 'kasir'), false);
$$;

-- ---------- RLS ----------
drop policy if exists "staf lihat diri sendiri" on public.staf;
create policy "staf lihat diri sendiri" on public.staf
  for select to authenticated using (user_id = auth.uid() or public.admin_terverifikasi());
-- Tambah/hapus staf hanya lewat Edge Function "kelola-staf" (kunci server).

-- Kasir boleh MELIHAT pesanan (tanpa ubah langsung).
drop policy if exists "staf lihat pesanan" on public.pesanan;
drop policy if exists "staf lihat pemesan" on public.pemesan;
drop policy if exists "staf lihat item"    on public.item_pesanan;
create policy "staf lihat pesanan" on public.pesanan      for select to authenticated using (public.staf_terverifikasi());
create policy "staf lihat pemesan" on public.pemesan      for select to authenticated using (public.staf_terverifikasi());
create policy "staf lihat item"    on public.item_pesanan for select to authenticated using (public.staf_terverifikasi());

-- ---------- Ubah status (admin & kasir) ----------
create or replace function public.ubah_status_pesanan(p_id uuid, p_status public.status_pesanan)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lama public.status_pesanan;
  v_nama text;
begin
  if not public.staf_terverifikasi() then
    raise exception 'Anda tidak punya akses untuk mengubah status pesanan';
  end if;

  select status into v_lama from public.pesanan where id = p_id for update;
  if not found then
    raise exception 'Pesanan tidak ditemukan';
  end if;
  if v_lama = p_status then
    return;
  end if;

  select nama into v_nama from public.staf where user_id = auth.uid();

  update public.pesanan
     set status            = p_status,
         dikonfirmasi_oleh = case when v_lama = 'menunggu_pembayaran' and p_status = 'dibayar'
                                  then v_nama else dikonfirmasi_oleh end,
         dikonfirmasi_pada = case when v_lama = 'menunggu_pembayaran' and p_status = 'dibayar'
                                  then now() else dikonfirmasi_pada end
   where id = p_id;
end;
$$;

revoke all on function public.ubah_status_pesanan(uuid, public.status_pesanan) from public, anon;
grant execute on function public.ubah_status_pesanan(uuid, public.status_pesanan) to authenticated;
