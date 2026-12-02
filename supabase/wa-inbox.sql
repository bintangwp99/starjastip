-- =========================================================
-- KOTAK MASUK WHATSAPP (WhatsApp Cloud API resmi)
-- Jalankan di SQL Editor Supabase (setelah kantor-ai.sql). Aman dijalankan ulang.
--
-- Pesan masuk ditulis oleh Edge Function "wa-webhook" (kunci server).
-- Admin (Google Authenticator) membaca, mengedit draf, dan mengirim balasan
-- lewat Edge Function "kantor-ai" (aksi wa_draf / wa_kirim).
-- =========================================================

do $$
begin
  if to_regprocedure('public.admin_terverifikasi()') is null then
    raise exception 'Jalankan supabase/mfa-wajib.sql & staf-kasir.sql terlebih dahulu.';
  end if;
end $$;

-- Satu baris = satu nomor pembeli.
create table if not exists public.percakapan_wa (
  id                   uuid primary key default gen_random_uuid(),
  no_wa                text not null unique,           -- format 62xxxx
  nama                 text,                           -- nama profil WhatsApp
  pesan_terakhir       text,
  terakhir_pada        timestamptz not null default now(),
  terakhir_masuk_pada  timestamptz,                    -- untuk aturan 24 jam
  belum_dibaca         int not null default 0,
  -- draf balasan dari Nadia (AI) — dikirim manual oleh admin
  draf                 text,
  draf_niat            text,
  draf_perlu_admin     boolean not null default false,
  draf_catatan         text,
  draf_peringatan      text[] not null default '{}',
  draf_untuk           text,                           -- wa_message_id pesan yang dibalas draf ini
  dibuat_pada          timestamptz not null default now()
);
create index if not exists percakapan_wa_terakhir_idx on public.percakapan_wa (terakhir_pada desc);

create table if not exists public.pesan_wa (
  id              bigint generated always as identity primary key,
  percakapan_id   uuid not null references public.percakapan_wa(id) on delete cascade,
  arah            text not null check (arah in ('masuk', 'keluar')),
  wa_message_id   text unique,
  tipe            text not null default 'text',
  isi             text not null default '',
  status          text,                                -- terkirim / diterima / dibaca / gagal
  sumber          text not null default 'api',         -- api / aplikasi (dikirim dari HP) / template
  error           text,
  dibuat_pada     timestamptz not null default now()
);
create index if not exists pesan_wa_percakapan_idx on public.pesan_wa (percakapan_id, dibuat_pada);

alter table public.percakapan_wa enable row level security;
alter table public.pesan_wa      enable row level security;

drop policy if exists "admin lihat percakapan wa" on public.percakapan_wa;
drop policy if exists "admin ubah percakapan wa" on public.percakapan_wa;
drop policy if exists "admin hapus percakapan wa" on public.percakapan_wa;
drop policy if exists "admin lihat pesan wa" on public.pesan_wa;
create policy "admin lihat percakapan wa" on public.percakapan_wa
  for select to authenticated using (public.admin_terverifikasi());
create policy "admin ubah percakapan wa" on public.percakapan_wa
  for update to authenticated using (public.admin_terverifikasi()) with check (public.admin_terverifikasi());
create policy "admin hapus percakapan wa" on public.percakapan_wa
  for delete to authenticated using (public.admin_terverifikasi());
create policy "admin lihat pesan wa" on public.pesan_wa
  for select to authenticated using (public.admin_terverifikasi());

-- Update langsung di halaman (Supabase Realtime). RLS tetap berlaku.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'percakapan_wa') then
      alter publication supabase_realtime add table public.percakapan_wa;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'pesan_wa') then
      alter publication supabase_realtime add table public.pesan_wa;
    end if;
  end if;
end $$;
