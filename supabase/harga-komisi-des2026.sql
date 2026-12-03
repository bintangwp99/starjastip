-- =====================================================================
-- STARJASTIP — Harga umum & komisi referal baru (3 Des 2026)
-- Jalankan SETELAH website versi terbaru selesai deploy di Cloudflare
-- (agar harga di katalog = harga yang dibayar). Aman dijalankan ulang.
--
--   Biaya jastip umum : 30% (dari 25%), minimum Rp40.000/item (dari Rp30.000)
--   Komisi referal    : 5% (dari 3%) untuk semua kode
--   Diskon referal    : tetap (diskon SUNGGUHAN dari harga umum)
--   Pengaman anti-rugi: diskon% + komisi% satu kode maksimal 20%
--     (biaya jastip ≥ 30% modal = ≥ 23% dari harga jual → selalu masih untung)
-- =====================================================================
update public.pengaturan set nilai = 30    where kunci = 'fee_persen';
update public.pengaturan set nilai = 40000 where kunci = 'fee_minimum';

alter table public.kode_referal alter column komisi_persen set default 5;
update public.kode_referal set komisi_persen = 5 where komisi_persen < 5;

-- Kode yang terlanjur melebihi batas diturunkan komisinya dulu agar constraint bisa dipasang.
update public.kode_referal set komisi_persen = greatest(0, 20 - diskon_persen) where diskon_persen + komisi_persen > 20;
alter table public.kode_referal drop constraint if exists kode_referal_anti_rugi;
alter table public.kode_referal add constraint kode_referal_anti_rugi check (diskon_persen + komisi_persen <= 20);

-- Cek hasil
select kunci, nilai from public.pengaturan order by kunci;
select kode, nama_pemilik, diskon_persen, komisi_persen, aktif from public.kode_referal order by kode;
