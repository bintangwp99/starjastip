-- =====================================================================
-- STARJASTIP — Pembaruan harga produk lama (riset harga online UAE, 3 Des 2026)
-- Jalankan SETELAH supabase/produk-lulu-des2026.sql. Aman dijalankan ulang.
-- Harga AED dari listing toko UAE (Lulu, Carrefour, Spinneys, dll.) — harga di toko
-- bisa berbeda; cek lagi saat belanja. Harga jual Rupiah dihitung otomatis.
-- =====================================================================

-- 1) Harga terbaru
update public.produk set harga_aed = 39.90 where nama = 'Kurma Medjool Premium 1 kg';         -- Lulu (Madjoul 1 kg)
update public.produk set harga_aed = 26.99 where nama = 'Kurma Isi Kacang Almond 400 g';      -- Carrefour (Kingdom Dates with Almond)
update public.produk set harga_aed = 32.25 where nama = 'Coklat Susu Unta Al Nassma 70 g';    -- Spinneys
update public.produk set harga_aed = 84.00 where nama = 'Parfum Arab Lattafa 100 ml';         -- Lattafa Khamrah 100 ml (harga termurah UAE)
update public.produk set harga_aed = 19.00 where nama = 'Minyak Oud Roll-on 6 ml';            -- Al Rehab roll-on 6 ml
update public.produk set harga_aed = 49.00 where nama = 'Bakhoor (Dupa Arab) + Tempat Bakar'; -- Centrepoint set 3 pcs
update public.produk set harga_aed = 30.49 where nama = 'Saffron Asli 1 g';                   -- Carrefour (Bayara 1 g)
update public.produk set harga_aed = 12.29 where nama = 'Za''atar Bumbu Arab 200 g';          -- Carrefour (Bayara 200 g)
update public.produk set harga_aed = 155.00 where nama = 'Madu Sidr Yaman 250 g';             -- Carrefour (Yemeni Sidr Do'ani 250 g)
update public.produk set harga_aed = 6.99 where nama = 'Magnet Kulkas Burj Khalifa';          -- Carrefour

-- 2) Produk contoh yang sudah digantikan produk asli dari Lulu → disembunyikan dari katalog
--    (riwayat pesanan tetap aman; bisa diaktifkan lagi di Admin → Produk)
update public.produk set aktif = false where nama in (
  'Kurma Ajwa 500 g',                     -- diganti Kurma Ajwa Al Barakah 500 g
  'Coklat Arab Mix (Oleh-oleh) 500 g',    -- diganti Lulu Sweet Fantasy Praline 500 g
  'Coklat Dubai Kunafa Pistachio 200 g',  -- diganti Lucca / Galaxy / Choco Lake kunafa
  'Coklat Kunafa Pistachio Mini (isi 6)', -- diganti Cocoa Melts Mini (isi 10)
  'Coklat Kunafa Dark Chocolate 200 g'    -- diganti Galaxy Pistachio Kunafa Dark / Lucca Dark
);

-- 3) Produk baru (harga Lulu UAE; foto belum ada → tampil placeholder sampai diunggah)
insert into public.produk (kategori, nama, deskripsi, harga_aed, berat_kg, stok, label)
select 'Coklat', 'Galaxy Minis Smooth Milk (isi 17) 212,5 g',
       'Galaxy mini batangan dibungkus satuan, 17 pcs dalam satu kantong — pas untuk dibagi.', 24.95, 0.25, 99, null
where not exists (select 1 from public.produk where nama = 'Galaxy Minis Smooth Milk (isi 17) 212,5 g');

-- 4) Foto ilustrasi (buatan AI, tanpa merek) untuk produk tanpa foto
update public.produk set gambar_url = '/produk/ilustrasi-kurma-medjool.webp' where nama = 'Kurma Medjool Premium 1 kg';
update public.produk set gambar_url = '/produk/ilustrasi-kurma-almond.webp' where nama = 'Kurma Isi Kacang Almond 400 g';
update public.produk set gambar_url = '/produk/ilustrasi-minyak-oud.webp' where nama = 'Minyak Oud Roll-on 6 ml';
update public.produk set gambar_url = '/produk/ilustrasi-bakhoor.webp' where nama = 'Bakhoor (Dupa Arab) + Tempat Bakar';
update public.produk set deskripsi = deskripsi || ' (Foto ilustrasi — kemasan asli bisa berbeda.)'
where nama in ('Kurma Medjool Premium 1 kg', 'Kurma Isi Kacang Almond 400 g', 'Minyak Oud Roll-on 6 ml', 'Bakhoor (Dupa Arab) + Tempat Bakar')
  and deskripsi not like '%Foto ilustrasi%';
