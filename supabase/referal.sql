-- =========================================================
-- KODE REFERAL + KOMISI + HARGA JASTIP BARU
-- Jalankan SEKALI di SQL Editor Supabase (setelah staf-kasir.sql).
--
-- Cara kerja (diskon SUNGGUHAN, bukan harga coret palsu):
--   • Harga umum (tanpa kode) memakai fee jastip baru 25%, min Rp30.000.
--   • Pembeli yang memakai kode mendapat potongan diskon_persen dari subtotal.
--   • Pemilik kode (mis. kasir Obi/Gitan) mendapat komisi_persen dari
--     (subtotal − diskon), dihitung hanya untuk pesanan yang sudah dibayar.
-- Semua angka dihitung di database — browser tidak bisa memanipulasi.
-- =========================================================

do $$
begin
  if to_regprocedure('public.staf_terverifikasi()') is null then
    raise exception 'Jalankan supabase/staf-kasir.sql terlebih dahulu, lalu ulangi file ini.';
  end if;
end $$;

-- 1) Harga jastip baru — HARUS sama dengan src/config/pricing.ts
update public.pengaturan set nilai = 25    where kunci = 'fee_persen';
update public.pengaturan set nilai = 30000 where kunci = 'fee_minimum';

-- 2) Tabel kode referal
create table if not exists public.kode_referal (
  kode           text primary key check (kode ~ '^[A-Z0-9]{3,20}$'),
  nama_pemilik   text not null,
  staf_id        uuid references public.staf(user_id) on delete set null, -- agar kasir bisa lihat komisinya
  diskon_persen  numeric(5,2) not null default 5 check (diskon_persen between 0 and 50),
  komisi_persen  numeric(5,2) not null default 3 check (komisi_persen between 0 and 50),
  aktif          boolean not null default true,
  dibuat_pada    timestamptz not null default now()
);
alter table public.kode_referal enable row level security;

drop policy if exists "admin kelola referal" on public.kode_referal;
drop policy if exists "staf lihat referal sendiri" on public.kode_referal;
create policy "admin kelola referal" on public.kode_referal
  for all to authenticated using (public.admin_terverifikasi()) with check (public.admin_terverifikasi());
create policy "staf lihat referal sendiri" on public.kode_referal
  for select to authenticated using (public.staf_terverifikasi() and staf_id = auth.uid());

insert into public.kode_referal (kode, nama_pemilik) values
  ('DISKONOBI', 'Obi'),
  ('DISKONGITAN', 'Gitan')
on conflict (kode) do nothing;

-- 3) Kolom baru di pesanan (snapshot, tidak berubah walau persen kode diubah)
alter table public.pesanan add column if not exists kode_referal text
  references public.kode_referal(kode) on update cascade on delete set null;
alter table public.pesanan add column if not exists diskon bigint not null default 0;
alter table public.pesanan add column if not exists komisi_referal bigint not null default 0;
create index if not exists pesanan_kode_referal_idx on public.pesanan (kode_referal);

-- 4) Cek kode (publik) — hanya mengembalikan kode & persen diskon
create or replace function public.cek_kode_referal(p_kode text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('kode', k.kode, 'diskon_persen', k.diskon_persen)
  from public.kode_referal k
  where k.kode = upper(btrim(p_kode)) and k.aktif;
$$;
revoke all on function public.cek_kode_referal(text) from public;
grant execute on function public.cek_kode_referal(text) to anon, authenticated;

-- 5) Buat pesanan + kode referal
--    Memanggil buat_pesanan (harga dihitung di sana), lalu menerapkan diskon.
--    diskon = dibulatkan KE BAWAH ke kelipatan pembulatan (Rp1.000)
--    komisi = (subtotal − diskon) × komisi_persen / 100
create or replace function public.buat_pesanan_referal(
  data_pemesan    jsonb,
  items           jsonb,
  metode_bayar    text,
  catatan         text,
  p_kode_referal  text
) returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ref    public.kode_referal;
  v_kode   text;
  v_p      public.pesanan;
  v_bulat  numeric;
  v_diskon bigint;
  v_komisi bigint;
begin
  if nullif(btrim(p_kode_referal), '') is not null then
    select * into v_ref from public.kode_referal k
     where k.kode = upper(btrim(p_kode_referal)) and k.aktif;
    if not found then
      raise exception 'Kode referal tidak valid atau sudah tidak berlaku';
    end if;
  end if;

  v_kode := public.buat_pesanan(data_pemesan, items, metode_bayar, catatan);
  if v_ref.kode is null then
    return v_kode;
  end if;

  select nilai into v_bulat from public.pengaturan where kunci = 'pembulatan';
  v_bulat := coalesce(nullif(v_bulat, 0), 1000);
  select * into v_p from public.pesanan where kode = v_kode;

  v_diskon := (floor(v_p.subtotal * v_ref.diskon_persen / 100 / v_bulat) * v_bulat)::bigint;
  v_komisi := round((v_p.subtotal - v_diskon) * v_ref.komisi_persen / 100)::bigint;

  update public.pesanan
     set kode_referal   = v_ref.kode,
         diskon         = v_diskon,
         komisi_referal = v_komisi,
         total          = v_p.subtotal + v_p.biaya_admin - v_diskon
   where id = v_p.id;

  return v_kode;
end;
$$;
revoke all on function public.buat_pesanan_referal(jsonb, jsonb, text, text, text) from public;
grant execute on function public.buat_pesanan_referal(jsonb, jsonb, text, text, text) to anon, authenticated;

-- 6) Ringkasan pesanan (halaman sukses) — tambah diskon & kode referal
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
    'diskon', p.diskon,
    'kode_referal', p.kode_referal,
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

-- 7) Rekap komisi & keuntungan (hanya pesanan yang SUDAH DIBAYAR)
--    admin : semua kode + baris "tanpa kode" + laba toko
--    kasir : hanya kode miliknya, tanpa angka laba toko
--    laba_toko = (harga jual − modal AED×kurs) + biaya admin − diskon − komisi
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
    where public.admin_terverifikasi() or (public.staf_terverifikasi() and k.staf_id = auth.uid())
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
