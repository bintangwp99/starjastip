-- =====================================================================
-- STARJASTIP — Kantor AI: konten/poster dengan kode referal (4 Des 2026)
-- Aman dijalankan ulang.
--   • tugas_konten.kode_referal : kode yang dipromosikan konten itu
--   • tugas_konten.jumlah_slide : 1 = satu poster lengkap, 3-5 = story bersambung
--   • tugas_konten.video        : skenario video promosi buatan Raka (animator)
--   • kode DISKONIBIN (pemilik: Bintang) — diskon 5%, komisi 7%
-- =====================================================================
alter table public.tugas_konten add column if not exists kode_referal text
  references public.kode_referal(kode) on update cascade on delete set null;
alter table public.tugas_konten add column if not exists jumlah_slide smallint
  check (jumlah_slide between 1 and 6);
alter table public.tugas_konten add column if not exists video jsonb;

insert into public.kode_referal (kode, nama_pemilik, diskon_persen, komisi_persen)
values ('DISKONIBIN', 'Bintang', 5, 7)
on conflict (kode) do nothing;

select kode, nama_pemilik, diskon_persen, komisi_persen, aktif from public.kode_referal order by kode;
