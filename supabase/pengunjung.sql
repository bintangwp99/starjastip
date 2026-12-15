-- =========================================================
-- DASHBOARD PENGUNJUNG WEB
-- Jalankan SEKALI di SQL Editor Supabase (setelah staf-kasir.sql).
--
-- Privasi: TIDAK menyimpan IP, nama, atau user-agent lengkap.
-- Pengunjung dikenali dari ID acak di browser (localStorage).
-- Data lebih dari 180 hari dihapus otomatis.
-- =========================================================

create table if not exists public.kunjungan (
  id           bigint generated always as identity primary key,
  pengunjung   text not null,          -- ID acak per browser
  sesi         text not null,          -- ID acak per tab/sesi
  halaman      text not null,          -- mis. /katalog
  sumber       text,                   -- domain asal (google.com, instagram.com) / null = langsung
  utm          text,                   -- utm_source jika ada
  ref          text,                   -- kode referal di link (?ref=)
  perangkat    text not null default 'desktop' check (perangkat in ('hp', 'tablet', 'desktop')),
  dibuat_pada  timestamptz not null default now()
);
create index if not exists kunjungan_waktu_idx on public.kunjungan (dibuat_pada desc);
create index if not exists kunjungan_pengunjung_idx on public.kunjungan (pengunjung, dibuat_pada desc);

-- RLS aktif tanpa policy = tidak ada yang bisa baca/tulis langsung.
-- Tulis hanya lewat catat_kunjungan(), baca hanya lewat statistik_pengunjung().
alter table public.kunjungan enable row level security;

-- ---------- Catat 1 kunjungan halaman (dipanggil browser pengunjung) ----------
create or replace function public.catat_kunjungan(
  p_pengunjung text,
  p_sesi text,
  p_halaman text,
  p_sumber text default null,
  p_utm text default null,
  p_ref text default null,
  p_perangkat text default 'desktop'
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pengunjung text := left(regexp_replace(coalesce(p_pengunjung, ''), '[^a-zA-Z0-9-]', '', 'g'), 40);
  v_sesi text := left(regexp_replace(coalesce(p_sesi, ''), '[^a-zA-Z0-9-]', '', 'g'), 40);
  v_halaman text := left(coalesce(p_halaman, '/'), 120);
begin
  if length(v_pengunjung) < 8 or length(v_sesi) < 8 or v_halaman not like '/%' or v_halaman like '/admin%' then
    return;
  end if;

  -- Pengaman spam: maks 300 catatan per pengunjung per hari.
  if (select count(*) from public.kunjungan
      where pengunjung = v_pengunjung and dibuat_pada > now() - interval '1 day') >= 300 then
    return;
  end if;

  insert into public.kunjungan (pengunjung, sesi, halaman, sumber, utm, ref, perangkat)
  values (
    v_pengunjung,
    v_sesi,
    v_halaman,
    nullif(left(lower(regexp_replace(coalesce(p_sumber, ''), '[^a-zA-Z0-9.-]', '', 'g')), 80), ''),
    nullif(left(lower(regexp_replace(coalesce(p_utm, ''), '[^a-zA-Z0-9._-]', '', 'g')), 40), ''),
    nullif(left(upper(regexp_replace(coalesce(p_ref, ''), '[^a-zA-Z0-9]', '', 'g')), 20), ''),
    case when p_perangkat in ('hp', 'tablet', 'desktop') then p_perangkat else 'desktop' end
  );

  -- Bersih-bersih data lama sesekali (±1% panggilan).
  if random() < 0.01 then
    delete from public.kunjungan where dibuat_pada < now() - interval '180 days';
  end if;
end;
$$;

revoke all on function public.catat_kunjungan(text, text, text, text, text, text, text) from public;
grant execute on function public.catat_kunjungan(text, text, text, text, text, text, text) to anon, authenticated;

-- ---------- Statistik untuk dashboard staf (admin & kasir) ----------
-- p_hari: rentang hari terakhir (1–180). Tanggal dihitung dalam WIB.
create or replace function public.statistik_pengunjung(p_hari int default 7)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_hari int := least(greatest(coalesce(p_hari, 7), 1), 180);
  v_hari_ini date := (now() at time zone 'Asia/Jakarta')::date;
  v_mulai timestamptz := ((v_hari_ini - (v_hari - 1))::timestamp at time zone 'Asia/Jakarta');
  v_hasil jsonb;
begin
  -- Admin & kasir boleh melihat statistik pengunjung.
  if not public.staf_terverifikasi() then
    raise exception 'Akses ditolak';
  end if;

  with k as (
    select * from public.kunjungan where dibuat_pada >= v_mulai
  ),
  sesi_awal as (
    -- Sumber & perangkat dihitung per sesi (halaman pertama sesi itu).
    select distinct on (sesi) sesi, pengunjung, sumber, utm, ref, perangkat
    from k order by sesi, dibuat_pada
  )
  select jsonb_build_object(
    'hari', v_hari,
    'tampilan', (select count(*) from k),
    'pengunjung', (select count(distinct pengunjung) from k),
    'sesi', (select count(distinct sesi) from k),
    'online', (select count(distinct pengunjung) from public.kunjungan
               where dibuat_pada > now() - interval '5 minutes'),
    'pengunjung_baru', (
      select count(*) from (
        select pengunjung from public.kunjungan group by pengunjung having min(dibuat_pada) >= v_mulai
      ) x
    ),
    'pesanan', (select count(*) from public.pesanan where dibuat_pada >= v_mulai and status <> 'dibatalkan'),
    'harian', coalesce((
      select jsonb_agg(jsonb_build_object('tanggal', h.tgl::date, 'pengunjung', coalesce(d.pengunjung, 0), 'tampilan', coalesce(d.tampilan, 0)) order by h.tgl)
      from generate_series(v_hari_ini - (v_hari - 1), v_hari_ini, interval '1 day') as h(tgl)
      left join (
        select (dibuat_pada at time zone 'Asia/Jakarta')::date as tgl,
               count(distinct pengunjung) as pengunjung, count(*) as tampilan
        from k group by 1
      ) d on d.tgl = h.tgl::date
    ), '[]'::jsonb),
    'jam', coalesce((
      select jsonb_agg(jsonb_build_object('jam', j, 'tampilan', coalesce(d.n, 0)) order by j)
      from generate_series(0, 23) as j
      left join (
        select extract(hour from dibuat_pada at time zone 'Asia/Jakarta')::int as jam, count(*) as n
        from k group by 1
      ) d on d.jam = j
    ), '[]'::jsonb),
    'halaman', coalesce((
      select jsonb_agg(x order by x.tampilan desc) from (
        select halaman as nama, count(*) as tampilan, count(distinct pengunjung) as pengunjung
        from k group by halaman order by count(*) desc limit 10
      ) x
    ), '[]'::jsonb),
    'sumber', coalesce((
      select jsonb_agg(x order by x.sesi desc) from (
        select coalesce(utm, sumber, 'langsung') as nama, count(*) as sesi
        from sesi_awal group by 1 order by count(*) desc limit 10
      ) x
    ), '[]'::jsonb),
    'perangkat', coalesce((
      select jsonb_agg(x order by x.sesi desc) from (
        select perangkat as nama, count(*) as sesi from sesi_awal group by 1
      ) x
    ), '[]'::jsonb),
    'referal', coalesce((
      select jsonb_agg(x order by x.sesi desc) from (
        select ref as nama, count(*) as sesi from sesi_awal where ref is not null group by 1 order by count(*) desc limit 10
      ) x
    ), '[]'::jsonb)
  ) into v_hasil;

  return v_hasil;
end;
$$;

revoke all on function public.statistik_pengunjung(int) from public, anon;
grant execute on function public.statistik_pengunjung(int) to authenticated;
