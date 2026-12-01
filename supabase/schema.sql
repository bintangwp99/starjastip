-- =====================================================================
-- STARJASTIP — Skema database Supabase
-- Cara pakai: buka Supabase → SQL Editor → tempel seluruh isi file ini → Run.
-- Setelah itu jalankan supabase/seed.sql untuk data produk awal.
-- =====================================================================

-- =========================================
-- TABEL
-- =========================================

create table public.produk (
  id           bigint generated always as identity primary key,
  nama         text not null,
  kategori     text not null check (kategori in ('Kurma','Coklat','Parfum','Makanan','Suvenir','Fashion')),
  deskripsi    text,
  harga_aed    numeric(10,2) not null check (harga_aed > 0),
  berat_kg     numeric(6,2)  not null default 0.5 check (berat_kg > 0),
  stok         int not null default 99 check (stok >= 0),
  gambar_url   text,
  label        text,                 -- mis. 'BEST SELLER', 'BARU' (opsional)
  aktif        boolean not null default true,
  dibuat_pada  timestamptz not null default now()
);

create table public.pemesan (
  id           uuid primary key default gen_random_uuid(),
  nama         text not null,
  no_wa        text not null,
  email        text,
  alamat       text not null,
  kota         text not null,
  provinsi     text not null,
  kode_pos     text not null,
  dibuat_pada  timestamptz not null default now()
);

create type public.status_pesanan as enum
  ('menunggu_pembayaran','dibayar','dibelikan','dikirim','selesai','dibatalkan');

create table public.pesanan (
  id                 uuid primary key default gen_random_uuid(),
  kode               text unique not null,
  pemesan_id         uuid not null references public.pemesan(id) on delete restrict,
  status             public.status_pesanan not null default 'menunggu_pembayaran',
  metode_bayar       text not null,
  catatan            text,
  catatan_admin      text,
  kurs_aed_idr       numeric(10,2) not null,
  subtotal           bigint not null,
  total_berat_kg     numeric(8,2) not null,   -- info bagasi untuk admin, bukan biaya
  biaya_admin        bigint not null default 0,
  total              bigint not null,
  dibuat_pada        timestamptz not null default now(),
  diperbarui_pada    timestamptz not null default now()
);

create table public.item_pesanan (
  id             bigint generated always as identity primary key,
  pesanan_id     uuid not null references public.pesanan(id) on delete cascade,
  produk_id      bigint references public.produk(id) on delete set null,
  nama_produk    text not null,          -- snapshot
  harga_aed      numeric(10,2) not null, -- snapshot
  fee_jastip     bigint not null,        -- snapshot (Rp per item)
  harga_jual     bigint not null,        -- snapshot (Rp per item)
  berat_kg       numeric(6,2) not null,
  qty            int not null check (qty > 0 and qty <= 50)
);

create table public.pengaturan (
  kunci  text primary key,
  nilai  numeric not null
);
-- Nilai pengaturan harga juga disimpan di DB, agar fungsi buat_pesanan
-- menghitung ulang harga di server (pembeli tidak bisa memanipulasi harga).
-- WAJIB sama dengan src/config/pricing.ts
insert into public.pengaturan (kunci, nilai) values
  ('kurs_aed_idr', 5008.44),
  ('fee_persen', 15),
  ('fee_minimum', 25000),
  ('pembulatan', 1000),
  ('biaya_admin', 0);

create table public.batch (
  id          bigint generated always as identity primary key,
  nama        text not null,
  tutup_pada  timestamptz not null,
  aktif       boolean not null default true
);
insert into public.batch (nama, tutup_pada)
values ('PO Batch Desember–Januari', '2027-01-05 23:59:59+07');

create index on public.pesanan (status);
create index on public.pesanan (dibuat_pada desc);
create index on public.item_pesanan (pesanan_id);
create index on public.item_pesanan (produk_id);

-- =========================================
-- KEAMANAN: ROW LEVEL SECURITY
-- =========================================
alter table public.produk        enable row level security;
alter table public.pemesan       enable row level security;
alter table public.pesanan       enable row level security;
alter table public.item_pesanan  enable row level security;
alter table public.pengaturan    enable row level security;
alter table public.batch         enable row level security;

-- Admin = user login yang SUDAH verifikasi Google Authenticator (MFA TOTP, aal2).
create or replace function public.admin_terverifikasi()
returns boolean
language sql
stable
as $$
  select coalesce((auth.jwt() ->> 'aal') = 'aal2', false);
$$;

create policy "publik lihat batch" on public.batch
  for select to anon, authenticated using (true);
create policy "admin kelola batch" on public.batch
  for all to authenticated using (public.admin_terverifikasi()) with check (public.admin_terverifikasi());

-- Publik hanya boleh MELIHAT produk aktif & pengaturan harga
create policy "publik lihat produk aktif" on public.produk
  for select to anon, authenticated using (aktif = true or public.admin_terverifikasi());
create policy "publik lihat pengaturan" on public.pengaturan
  for select to anon, authenticated using (true);

-- Admin (login + Google Authenticator) boleh semua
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

-- Publik TIDAK punya akses langsung ke pemesan/pesanan/item_pesanan.
-- Pembuatan pesanan & cek status hanya lewat fungsi di bawah.

-- =========================================
-- FUNGSI: buat_pesanan
-- Harga TIDAK diterima dari browser — dihitung ulang di sini.
-- Rumus HARUS sama dengan src/lib/harga.ts:
--   harga_modal = round(harga_aed × kurs, 2)
--   fee         = greatest(harga_modal × fee_persen / 100, fee_minimum)
--   harga_jual  = ceil(round(harga_modal + fee, 2) / pembulatan) × pembulatan
-- =========================================
create or replace function public.buat_pesanan(
  data_pemesan jsonb,
  items        jsonb,
  metode_bayar text,
  catatan      text default null
) returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_batch       public.batch;
  v_kurs        numeric;
  v_fee_persen  numeric;
  v_fee_min     numeric;
  v_bulat       numeric;
  v_biaya_admin numeric;

  v_nama     text := nullif(btrim(data_pemesan->>'nama'), '');
  v_wa       text := regexp_replace(coalesce(data_pemesan->>'no_wa', ''), '[\s\-\.()]', '', 'g');
  v_email    text := nullif(btrim(data_pemesan->>'email'), '');
  v_alamat   text := nullif(btrim(data_pemesan->>'alamat'), '');
  v_kota     text := nullif(btrim(data_pemesan->>'kota'), '');
  v_provinsi text := nullif(btrim(data_pemesan->>'provinsi'), '');
  v_kode_pos text := btrim(coalesce(data_pemesan->>'kode_pos', ''));

  r            record;
  v_produk     public.produk;
  v_modal      numeric;
  v_fee        numeric;
  v_jual       bigint;
  v_subtotal   bigint := 0;
  v_berat      numeric := 0;
  v_pemesan_id uuid;
  v_pesanan_id uuid;
  v_kode       text;
  v_chars      constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  i            int;
begin
  -- 1) Batch PO harus masih buka
  select * into v_batch from public.batch where aktif order by tutup_pada desc limit 1;
  if not found or now() > v_batch.tutup_pada then
    raise exception 'PO batch ini sudah ditutup';
  end if;

  -- 2) Validasi data pemesan
  if v_nama is null or v_alamat is null or v_kota is null or v_provinsi is null then
    raise exception 'Data pemesan belum lengkap';
  end if;
  if length(v_nama) > 100 or length(v_alamat) > 500 or length(v_kota) > 100 then
    raise exception 'Data pemesan terlalu panjang';
  end if;
  if v_wa !~ '^(08[0-9]{8,12}|\+62[0-9]{8,12})$' then
    raise exception 'Nomor WhatsApp tidak valid';
  end if;
  if v_kode_pos !~ '^[0-9]{5}$' then
    raise exception 'Kode pos harus 5 digit';
  end if;
  if v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Format email tidak valid';
  end if;
  if metode_bayar is null or metode_bayar not in ('QRIS', 'Transfer Bank', 'E-Wallet') then
    raise exception 'Metode pembayaran tidak valid';
  end if;
  if catatan is not null and length(catatan) > 1000 then
    raise exception 'Catatan terlalu panjang';
  end if;

  -- 3) Validasi items
  if items is null or jsonb_typeof(items) <> 'array' or jsonb_array_length(items) = 0 then
    raise exception 'Keranjang masih kosong';
  end if;
  if jsonb_array_length(items) > 100 then
    raise exception 'Terlalu banyak item dalam satu pesanan';
  end if;

  -- 4) Ambil pengaturan harga
  select nilai into v_kurs        from public.pengaturan where kunci = 'kurs_aed_idr';
  select nilai into v_fee_persen  from public.pengaturan where kunci = 'fee_persen';
  select nilai into v_fee_min     from public.pengaturan where kunci = 'fee_minimum';
  select nilai into v_bulat       from public.pengaturan where kunci = 'pembulatan';
  select nilai into v_biaya_admin from public.pengaturan where kunci = 'biaya_admin';
  if v_kurs is null or v_fee_persen is null or v_fee_min is null or v_bulat is null or v_bulat <= 0 then
    raise exception 'Pengaturan harga belum lengkap, hubungi admin';
  end if;
  v_biaya_admin := coalesce(v_biaya_admin, 0);

  -- 5) Simpan pemesan
  insert into public.pemesan (nama, no_wa, email, alamat, kota, provinsi, kode_pos)
  values (v_nama, v_wa, v_email, v_alamat, v_kota, v_provinsi, v_kode_pos)
  returning id into v_pemesan_id;

  -- 6) Kode unik STJ-YYMMDD-XXXX (tanggal WIB)
  loop
    v_kode := 'STJ-' || to_char(now() at time zone 'Asia/Jakarta', 'YYMMDD') || '-';
    for i in 1..4 loop
      v_kode := v_kode || substr(v_chars, 1 + floor(random() * length(v_chars))::int, 1);
    end loop;
    exit when not exists (select 1 from public.pesanan where kode = v_kode);
  end loop;

  insert into public.pesanan (kode, pemesan_id, metode_bayar, catatan, kurs_aed_idr,
                              subtotal, total_berat_kg, biaya_admin, total)
  values (v_kode, v_pemesan_id, metode_bayar, nullif(btrim(catatan), ''), v_kurs, 0, 0, 0, 0)
  returning id into v_pesanan_id;

  -- 7) Item: gabungkan produk_id yang sama, hitung harga, kurangi stok
  for r in
    select (e->>'produk_id')::bigint as produk_id, sum((e->>'qty')::int) as qty
    from jsonb_array_elements(items) e
    group by 1
  loop
    if r.produk_id is null or r.qty is null or r.qty < 1 or r.qty > 50 then
      raise exception 'Jumlah item harus 1–50';
    end if;

    select * into v_produk from public.produk where id = r.produk_id for update;
    if not found or not v_produk.aktif then
      raise exception 'Produk tidak tersedia (id %)', r.produk_id;
    end if;
    if v_produk.stok < r.qty then
      raise exception 'Stok "%" tidak cukup (sisa %)', v_produk.nama, v_produk.stok;
    end if;

    -- Rumus harga per item (sama dengan src/lib/harga.ts)
    v_modal := round(v_produk.harga_aed * v_kurs, 2);
    v_fee   := greatest(v_modal * v_fee_persen / 100, v_fee_min);
    v_jual  := (ceil(round(v_modal + v_fee, 2) / v_bulat) * v_bulat)::bigint;

    insert into public.item_pesanan (pesanan_id, produk_id, nama_produk, harga_aed,
                                     fee_jastip, harga_jual, berat_kg, qty)
    values (v_pesanan_id, v_produk.id, v_produk.nama, v_produk.harga_aed,
            round(v_fee)::bigint, v_jual, v_produk.berat_kg, r.qty);

    update public.produk set stok = stok - r.qty where id = v_produk.id;

    v_subtotal := v_subtotal + v_jual * r.qty;
    v_berat    := v_berat + v_produk.berat_kg * r.qty;
  end loop;

  -- 8) Total (TANPA ongkir)
  update public.pesanan
     set subtotal       = v_subtotal,
         biaya_admin    = v_biaya_admin::bigint,
         total          = v_subtotal + v_biaya_admin::bigint,
         total_berat_kg = round(v_berat, 2)
   where id = v_pesanan_id;

  return v_kode;
end;
$$;

revoke execute on function public.buat_pesanan(jsonb, jsonb, text, text) from public;
grant execute on function public.buat_pesanan(jsonb, jsonb, text, text) to anon, authenticated;

-- =========================================
-- FUNGSI: cek_status_pesanan (publik, butuh 4 digit terakhir WA)
-- =========================================
create or replace function public.cek_status_pesanan(p_kode text, p_4digit_wa text)
returns table (kode text, status public.status_pesanan, total bigint, dibuat_pada timestamptz)
language sql
security definer
set search_path = public
stable
as $$
  select p.kode, p.status, p.total, p.dibuat_pada
  from public.pesanan p
  join public.pemesan m on m.id = p.pemesan_id
  where p.kode = upper(btrim(p_kode))
    and p_4digit_wa ~ '^[0-9]{4}$'
    and right(regexp_replace(m.no_wa, '[^0-9]', '', 'g'), 4) = p_4digit_wa;
$$;

revoke execute on function public.cek_status_pesanan(text, text) from public;
grant execute on function public.cek_status_pesanan(text, text) to anon, authenticated;

-- =========================================
-- FUNGSI: ringkasan_pesanan (halaman sukses)
-- Hanya untuk pesanan < 1 jam, ATAU jika 4 digit terakhir WA cocok.
-- Tidak mengembalikan alamat / nomor WA.
-- =========================================
create or replace function public.ringkasan_pesanan(p_kode text, p_4digit_wa text default null)
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  select jsonb_build_object(
    'kode', p.kode,
    'nama', m.nama,
    'status', p.status,
    'metode_bayar', p.metode_bayar,
    'subtotal', p.subtotal,
    'biaya_admin', p.biaya_admin,
    'total', p.total,
    'dibuat_pada', p.dibuat_pada,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
               'nama_produk', i.nama_produk,
               'qty', i.qty,
               'harga_jual', i.harga_jual) order by i.id)
      from public.item_pesanan i where i.pesanan_id = p.id
    ), '[]'::jsonb)
  )
  from public.pesanan p
  join public.pemesan m on m.id = p.pemesan_id
  where p.kode = upper(btrim(p_kode))
    and (
      p.dibuat_pada > now() - interval '1 hour'
      or (p_4digit_wa ~ '^[0-9]{4}$'
          and right(regexp_replace(m.no_wa, '[^0-9]', '', 'g'), 4) = p_4digit_wa)
    );
$$;

revoke execute on function public.ringkasan_pesanan(text, text) from public;
grant execute on function public.ringkasan_pesanan(text, text) to anon, authenticated;

-- =========================================
-- TRIGGER: diperbarui_pada otomatis
-- =========================================
create or replace function public.set_diperbarui_pada()
returns trigger
language plpgsql
as $$
begin
  new.diperbarui_pada := now();
  return new;
end;
$$;

create trigger trg_pesanan_diperbarui
before update on public.pesanan
for each row execute function public.set_diperbarui_pada();

-- =========================================
-- TRIGGER: kembalikan stok saat pesanan dibatalkan
-- (dan kurangi lagi jika pembatalan dianulir)
-- =========================================
create or replace function public.sesuaikan_stok_pembatalan()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'dibatalkan' and old.status <> 'dibatalkan' then
    update public.produk pr
       set stok = pr.stok + i.qty
      from public.item_pesanan i
     where i.pesanan_id = new.id and i.produk_id = pr.id;
  elsif old.status = 'dibatalkan' and new.status <> 'dibatalkan' then
    update public.produk pr
       set stok = greatest(pr.stok - i.qty, 0)
      from public.item_pesanan i
     where i.pesanan_id = new.id and i.produk_id = pr.id;
  end if;
  return new;
end;
$$;

create trigger trg_pesanan_stok_batal
after update of status on public.pesanan
for each row execute function public.sesuaikan_stok_pembatalan();

-- =========================================
-- STORAGE: bucket foto produk (publik baca, admin tulis)
-- (Boleh juga dibuat manual lewat menu Storage — lihat README.)
-- =========================================
insert into storage.buckets (id, name, public)
values ('produk', 'produk', true)
on conflict (id) do nothing;

create policy "publik lihat foto" on storage.objects
  for select to anon, authenticated using (bucket_id = 'produk');
create policy "admin upload foto" on storage.objects
  for insert to authenticated with check (bucket_id = 'produk' and public.admin_terverifikasi());
create policy "admin ubah foto" on storage.objects
  for update to authenticated using (bucket_id = 'produk' and public.admin_terverifikasi());
create policy "admin hapus foto" on storage.objects
  for delete to authenticated using (bucket_id = 'produk' and public.admin_terverifikasi());
