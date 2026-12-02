-- =========================================================
-- KANTOR AI — Tahap 1 (Manajer, Penulis, Desainer, Admin Sosmed) + Tahap 2 (CS, Analis) + Tahap 3 (Riset Tren, Admin Pesanan)
-- Jalankan di SQL Editor Supabase (setelah staf-kasir.sql). Aman dijalankan ulang.
-- Hanya ADMIN (sudah Google Authenticator) yang bisa melihat & mengubah.
-- Karyawan AI bekerja lewat Edge Function "kantor-ai" (kunci server).
-- =========================================================

do $$
begin
  if to_regprocedure('public.admin_terverifikasi()') is null then
    raise exception 'Jalankan supabase/mfa-wajib.sql & staf-kasir.sql terlebih dahulu.';
  end if;
end $$;

-- Satu baris = satu konten IG Story yang dikerjakan tim AI.
-- Alur status:
--   direncanakan / revisi → (Penulis) → mendesain → (Desainer) → menjadwalkan
--   → (Admin Sosmed) → memeriksa → (Manajer) → menunggu_persetujuan
--   → disetujui (oleh Anda) → diposting (oleh Anda, setelah upload ke IG)
create table if not exists public.tugas_konten (
  id              uuid primary key default gen_random_uuid(),
  tanggal_tayang  date not null,
  jam_tayang      text not null default '19:00',
  tema            text not null,
  tujuan          text not null default 'jualan',
  produk_ids      bigint[] not null default '{}',
  brief           text,
  status          text not null default 'direncanakan' check (status in (
                    'direncanakan', 'mendesain', 'menjadwalkan', 'memeriksa',
                    'menunggu_persetujuan', 'revisi', 'disetujui', 'diposting')),
  naskah          jsonb,
  desain          jsonb,
  jadwal          jsonb,
  pemeriksaan     jsonb,
  catatan_revisi  text,
  error           text,
  dibuat_pada     timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now()
);
create index if not exists tugas_konten_tanggal_idx on public.tugas_konten (tanggal_tayang);

create table if not exists public.log_kantor_ai (
  id          bigint generated always as identity primary key,
  tugas_id    uuid references public.tugas_konten(id) on delete cascade,
  karyawan    text not null,
  pesan       text not null,
  dibuat_pada timestamptz not null default now()
);
create index if not exists log_kantor_ai_waktu_idx on public.log_kantor_ai (dibuat_pada desc);

alter table public.tugas_konten  enable row level security;
alter table public.log_kantor_ai enable row level security;

drop policy if exists "admin kelola tugas konten" on public.tugas_konten;
drop policy if exists "admin lihat log kantor ai" on public.log_kantor_ai;
create policy "admin kelola tugas konten" on public.tugas_konten
  for all to authenticated using (public.admin_terverifikasi()) with check (public.admin_terverifikasi());
create policy "admin lihat log kantor ai" on public.log_kantor_ai
  for select to authenticated using (public.admin_terverifikasi());

drop trigger if exists trg_tugas_konten_diperbarui on public.tugas_konten;
create trigger trg_tugas_konten_diperbarui
before update on public.tugas_konten
for each row execute function public.set_diperbarui_pada();

-- ---------------------------------------------------------
-- Status model AI (rotasi otomatis model OpenRouter).
-- Diisi oleh Edge Function: model yang kena limit/error diistirahatkan
-- sementara (istirahat_sampai), lalu pekerjaan pindah ke model lain.
-- ---------------------------------------------------------
create table if not exists public.status_model_ai (
  model             text primary key,
  istirahat_sampai  timestamptz,
  alasan            text,
  sukses            int not null default 0,
  gagal             int not null default 0,
  terakhir_dipakai  timestamptz
);
alter table public.status_model_ai enable row level security;
drop policy if exists "admin lihat status model" on public.status_model_ai;
create policy "admin lihat status model" on public.status_model_ai
  for select to authenticated using (public.admin_terverifikasi());

-- =========================================================
-- TAHAP 2 — Nadia (CS Chat) & Dimas (Analis)
-- =========================================================

-- Draf balasan chat pembeli yang disiapkan Nadia (dikirim manual oleh admin).
create table if not exists public.balasan_cs (
  id            bigint generated always as identity primary key,
  pesan         text not null,
  kode_pesanan  text,
  balasan       text not null,
  niat          text not null default 'lainnya',
  perlu_admin   boolean not null default false,
  alasan        text,
  peringatan    text[] not null default '{}',
  dibuat_pada   timestamptz not null default now()
);
create index if not exists balasan_cs_waktu_idx on public.balasan_cs (dibuat_pada desc);

-- Laporan penjualan Dimas: data = angka resmi dari database, analisis = tafsiran AI.
create table if not exists public.laporan_analis (
  id           bigint generated always as identity primary key,
  dari         date not null,
  sampai       date not null,
  data         jsonb not null,
  analisis     jsonb not null,
  dibuat_pada  timestamptz not null default now()
);
create index if not exists laporan_analis_waktu_idx on public.laporan_analis (dibuat_pada desc);

alter table public.balasan_cs     enable row level security;
alter table public.laporan_analis enable row level security;

drop policy if exists "admin lihat balasan cs" on public.balasan_cs;
drop policy if exists "admin hapus balasan cs" on public.balasan_cs;
drop policy if exists "admin lihat laporan analis" on public.laporan_analis;
drop policy if exists "admin hapus laporan analis" on public.laporan_analis;
create policy "admin lihat balasan cs" on public.balasan_cs
  for select to authenticated using (public.admin_terverifikasi());
create policy "admin hapus balasan cs" on public.balasan_cs
  for delete to authenticated using (public.admin_terverifikasi());
create policy "admin lihat laporan analis" on public.laporan_analis
  for select to authenticated using (public.admin_terverifikasi());
create policy "admin hapus laporan analis" on public.laporan_analis
  for delete to authenticated using (public.admin_terverifikasi());

-- =========================================================
-- TAHAP 3 — Putri (Riset Tren) & Rani (Admin Pesanan)
-- =========================================================

-- Hasil riset Putri: kalender momen + ide konten.
create table if not exists public.riset_tren (
  id           bigint generated always as identity primary key,
  catatan      text,
  kalender     jsonb not null default '[]',
  hasil        jsonb not null,
  dibuat_pada  timestamptz not null default now()
);
create index if not exists riset_tren_waktu_idx on public.riset_tren (dibuat_pada desc);

-- Catatan pesan WA yang sudah dikirim admin lewat Rani (pengingat bayar, kabar status).
create table if not exists public.pengingat_pesanan (
  id           bigint generated always as identity primary key,
  pesanan_id   uuid not null references public.pesanan(id) on delete cascade,
  jenis        text not null,
  dikirim_pada timestamptz not null default now()
);
create index if not exists pengingat_pesanan_idx on public.pengingat_pesanan (pesanan_id);

alter table public.riset_tren        enable row level security;
alter table public.pengingat_pesanan enable row level security;

drop policy if exists "admin lihat riset tren" on public.riset_tren;
drop policy if exists "admin hapus riset tren" on public.riset_tren;
drop policy if exists "admin kelola pengingat" on public.pengingat_pesanan;
create policy "admin lihat riset tren" on public.riset_tren
  for select to authenticated using (public.admin_terverifikasi());
create policy "admin hapus riset tren" on public.riset_tren
  for delete to authenticated using (public.admin_terverifikasi());
create policy "admin kelola pengingat" on public.pengingat_pesanan
  for all to authenticated using (public.admin_terverifikasi()) with check (public.admin_terverifikasi());
