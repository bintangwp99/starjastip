-- =========================================================
-- AKSES STAF (KASIR): KANTOR AI + REFERAL & KOMISI
-- Jalankan SETELAH staf-kasir.sql, referal.sql, kantor-ai.sql, wa-inbox.sql, wa-bot.sql.
-- Aman dijalankan ulang.
--
-- Kantor AI : staf boleh memakai penuh (konten, riset, CS, Kotak Masuk WA, pesanan, laporan).
--             Tetap KHUSUS ADMIN: tombol "Nadia balas otomatis" & reset model AI.
-- Referal   : staf boleh MELIHAT semua kode & komisi (tidak bisa mengubah).
--             Angka laba bersih toko tetap KHUSUS ADMIN.
-- =========================================================
do $$
begin
  if to_regprocedure('public.staf_terverifikasi()') is null then
    raise exception 'Jalankan supabase/staf-kasir.sql terlebih dahulu.';
  end if;
  if to_regclass('public.kode_referal') is null then
    raise exception 'Jalankan supabase/referal.sql terlebih dahulu.';
  end if;
  if to_regclass('public.riset_tren') is null then
    raise exception 'Jalankan supabase/kantor-ai.sql terlebih dahulu.';
  end if;
  if to_regclass('public.status_wa_bot') is null then
    raise exception 'Jalankan supabase/wa-inbox.sql lalu supabase/wa-bot.sql terlebih dahulu.';
  end if;
end $$;

-- ---------- Kantor AI ----------
drop policy if exists "staf kelola tugas konten" on public.tugas_konten;
create policy "staf kelola tugas konten" on public.tugas_konten
  for all to authenticated using (public.staf_terverifikasi()) with check (public.staf_terverifikasi());

drop policy if exists "staf lihat log kantor ai" on public.log_kantor_ai;
create policy "staf lihat log kantor ai" on public.log_kantor_ai
  for select to authenticated using (public.staf_terverifikasi());

drop policy if exists "staf lihat status model" on public.status_model_ai;
create policy "staf lihat status model" on public.status_model_ai
  for select to authenticated using (public.staf_terverifikasi());

drop policy if exists "staf lihat balasan cs" on public.balasan_cs;
drop policy if exists "staf hapus balasan cs" on public.balasan_cs;
create policy "staf lihat balasan cs" on public.balasan_cs
  for select to authenticated using (public.staf_terverifikasi());
create policy "staf hapus balasan cs" on public.balasan_cs
  for delete to authenticated using (public.staf_terverifikasi());

drop policy if exists "staf lihat laporan analis" on public.laporan_analis;
drop policy if exists "staf hapus laporan analis" on public.laporan_analis;
create policy "staf lihat laporan analis" on public.laporan_analis
  for select to authenticated using (public.staf_terverifikasi());
create policy "staf hapus laporan analis" on public.laporan_analis
  for delete to authenticated using (public.staf_terverifikasi());

drop policy if exists "staf lihat riset tren" on public.riset_tren;
drop policy if exists "staf hapus riset tren" on public.riset_tren;
create policy "staf lihat riset tren" on public.riset_tren
  for select to authenticated using (public.staf_terverifikasi());
create policy "staf hapus riset tren" on public.riset_tren
  for delete to authenticated using (public.staf_terverifikasi());

drop policy if exists "staf kelola pengingat" on public.pengingat_pesanan;
create policy "staf kelola pengingat" on public.pengingat_pesanan
  for all to authenticated using (public.staf_terverifikasi()) with check (public.staf_terverifikasi());

-- Kotak Masuk WhatsApp (lihat & tandai dibaca / draf). Hapus percakapan tetap khusus admin.
drop policy if exists "staf lihat percakapan wa" on public.percakapan_wa;
drop policy if exists "staf ubah percakapan wa" on public.percakapan_wa;
drop policy if exists "staf lihat pesan wa" on public.pesan_wa;
create policy "staf lihat percakapan wa" on public.percakapan_wa
  for select to authenticated using (public.staf_terverifikasi());
create policy "staf ubah percakapan wa" on public.percakapan_wa
  for update to authenticated using (public.staf_terverifikasi()) with check (public.staf_terverifikasi());
create policy "staf lihat pesan wa" on public.pesan_wa
  for select to authenticated using (public.staf_terverifikasi());

-- Status bot: staf boleh lihat (QR & status). Mengubah "balas otomatis" tetap khusus admin.
drop policy if exists "staf lihat status wa bot" on public.status_wa_bot;
create policy "staf lihat status wa bot" on public.status_wa_bot
  for select to authenticated using (public.staf_terverifikasi());

-- ---------- Referal & Komisi ----------
-- Staf melihat SEMUA kode (sebelumnya hanya kode miliknya). Ubah/tambah tetap khusus admin.
drop policy if exists "staf lihat referal sendiri" on public.kode_referal;
drop policy if exists "staf lihat semua referal" on public.kode_referal;
create policy "staf lihat semua referal" on public.kode_referal
  for select to authenticated using (public.staf_terverifikasi());

-- Rekap komisi: staf melihat semua kode; kolom laba_toko & baris "tanpa kode" tetap khusus admin.
create or replace function public.rekap_referal(p_dari timestamptz default null, p_sampai timestamptz default null)
returns table (
  kode           text,
  nama_pemilik   text,
  diskon_persen  numeric,
  komisi_persen  numeric,
  aktif          boolean,
  jumlah_pesanan bigint,
  omzet          bigint,
  total_diskon   bigint,
  total_komisi   bigint,
  laba_toko      bigint
)
language sql
stable
security definer
set search_path = public
as $$
  with lunas as (
    select p.id, p.kode_referal, p.total, p.diskon, p.komisi_referal,
           p.biaya_admin + coalesce((
             select sum((i.harga_jual - round(i.harga_aed * p.kurs_aed_idr)) * i.qty)
             from public.item_pesanan i where i.pesanan_id = p.id
           ), 0) as margin
    from public.pesanan p
    where p.status in ('dibayar', 'dibelikan', 'dikirim', 'selesai')
      and (p_dari is null or p.dibuat_pada >= p_dari)
      and (p_sampai is null or p.dibuat_pada < p_sampai)
  )
  select * from (
    select k.kode, k.nama_pemilik, k.diskon_persen, k.komisi_persen, k.aktif,
           count(l.id),
           coalesce(sum(l.total), 0)::bigint,
           coalesce(sum(l.diskon), 0)::bigint,
           coalesce(sum(l.komisi_referal), 0)::bigint,
           case when public.admin_terverifikasi()
                then coalesce(sum(l.margin - l.diskon - l.komisi_referal), 0)::bigint end
    from public.kode_referal k
    left join lunas l on l.kode_referal = k.kode
    where public.staf_terverifikasi()
    group by k.kode

    union all

    select null, 'Tanpa kode referal', 0, 0, true,
           count(l.id),
           coalesce(sum(l.total), 0)::bigint, 0, 0,
           coalesce(sum(l.margin), 0)::bigint
    from lunas l
    where l.kode_referal is null
    having public.admin_terverifikasi()
  ) r
  order by r.kode nulls last;
$$;
revoke all on function public.rekap_referal(timestamptz, timestamptz) from public, anon;
grant execute on function public.rekap_referal(timestamptz, timestamptz) to authenticated;
