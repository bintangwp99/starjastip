-- =====================================================================
-- STARJASTIP — Parfum Parfumix dijual ukuran 50 ml saja (15 Des 2026)
-- Harga 50 ml = AED 120 (dicek dari halaman produk MID JOURNEY).
-- Seri yang harga "From"-nya AED 90 diasumsikan sama-sama AED 120 untuk 50 ml.
-- Harga jual Rupiah dihitung otomatis oleh database. Pesanan lama tidak berubah
-- (menyimpan snapshot harga). Aman dijalankan ulang.
-- =====================================================================

-- 14 parfum seri AED 90 -> 50 ml AED 120
update public.produk
set harga_aed = 120.00,
    berat_kg  = 0.25,
    nama      = replace(nama, ' — aroma', ' 50 ml — aroma'),
    deskripsi = replace(deskripsi, 'Ukuran botol terkecil yang tersedia; ukuran pasti dikonfirmasi admin via WhatsApp.', 'Ukuran botol 50 ml.')
where nama like 'Parfumix %'
  and nama not like '% 50 ml — %'
  and harga_aed = 90.00;

-- 2 parfum Gissah (VALLEY TALES & LUNAR ECLIPSE): harga 50 ml BELUM dicek.
-- Isi harga 50 ml-nya (AED) lalu hapus tanda "--" di 6 baris berikut sebelum Run:
-- update public.produk
-- set harga_aed = 0.00,   -- <- ganti dengan harga 50 ml
--     berat_kg  = 0.25,
--     nama      = replace(nama, ' — aroma', ' 50 ml — aroma'),
--     deskripsi = replace(deskripsi, 'Ukuran botol terkecil yang tersedia; ukuran pasti dikonfirmasi admin via WhatsApp.', 'Ukuran botol 50 ml.')
-- where nama like 'Parfumix %Gissah%' and nama not like '% 50 ml — %';

-- Cek hasil
select id, nama, harga_aed, aktif from public.produk where nama like 'Parfumix %' order by nama;
