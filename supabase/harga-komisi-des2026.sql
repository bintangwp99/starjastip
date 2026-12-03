-- =====================================================================
-- STARJASTIP — Harga umum & komisi referal baru (3 Des 2026)
-- Jalankan SETELAH website versi terbaru selesai deploy di Cloudflare
-- (agar harga di katalog = harga yang dibayar). Aman dijalankan ulang.
--
--   Biaya jastip umum : 27% (dari 25%), minimum Rp35.000/item (dari Rp30.000)
--   Komisi referal    : 5% (dari 3%) untuk semua kode
--   Diskon referal    : tetap (diskon SUNGGUHAN dari harga umum)
-- =====================================================================
update public.pengaturan set nilai = 27    where kunci = 'fee_persen';
update public.pengaturan set nilai = 35000 where kunci = 'fee_minimum';

alter table public.kode_referal alter column komisi_persen set default 5;
update public.kode_referal set komisi_persen = 5 where komisi_persen < 5;

-- Cek hasil
select kunci, nilai from public.pengaturan order by kunci;
select kode, nama_pemilik, diskon_persen, komisi_persen, aktif from public.kode_referal order by kode;
