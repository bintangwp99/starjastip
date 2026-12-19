-- =====================================================================
-- STARJASTIP — Produk baru: Katrina Dubai Chocolate 45 g x 5 (19 Des 2026)
-- Harga di rak 9,99 AED, dicatat 10 AED sesuai arahan pemilik.
-- Harga jual Rupiah dihitung otomatis oleh database (10 AED → ±Rp76.000,
-- karena kena biaya jastip minimum Rp25.000).
-- Foto ada di public/produk/ (ikut ter-deploy), dari foto yang dikirim pemilik.
-- Aman dijalankan ulang: tidak dimasukkan dua kali.
-- =====================================================================
insert into public.produk (kategori, nama, deskripsi, harga_aed, berat_kg, stok, label, gambar_url)
select v.kategori, v.nama, v.deskripsi, v.harga_aed, v.berat_kg, v.stok, v.label, v.gambar_url
from (values
  ('Coklat', 'Katrina Dubai Chocolate Dark (5 x 45 g)',
   'Coklat Dubai "made in Dubai" isi pistachio kunafa renyah, lapisan dark chocolate. Isi 5 batang @45 g dalam kotak hadiah — pas untuk dibagi-bagi sebagai oleh-oleh.',
   10.00, 0.30, 99, 'REKOMENDASI', '/produk/katrina-dubai-chocolate-dark.webp'),
  ('Coklat', 'Katrina Dubai Chocolate Milk (5 x 45 g)',
   'Coklat Dubai "made in Dubai" isi pistachio kunafa renyah, lapisan milk chocolate yang lembut. Isi 5 batang @45 g dalam kotak hadiah — pas untuk dibagi-bagi sebagai oleh-oleh.',
   10.00, 0.30, 99, 'BARU', '/produk/katrina-dubai-chocolate-milk.webp'),
  ('Coklat', 'Katrina Dubai Chocolate White (5 x 45 g)',
   'Coklat Dubai "made in Dubai" isi pistachio kunafa renyah, lapisan white chocolate yang manis. Isi 5 batang @45 g dalam kotak hadiah — pas untuk dibagi-bagi sebagai oleh-oleh.',
   10.00, 0.30, 99, 'BARU', '/produk/katrina-dubai-chocolate-white.webp')
) as v(kategori, nama, deskripsi, harga_aed, berat_kg, stok, label, gambar_url)
where not exists (select 1 from public.produk p where p.nama = v.nama);

-- Varian dark = rekomendasi pemilik (juga berlaku bila file ini sudah pernah dijalankan)
update public.produk set label = 'REKOMENDASI' where nama = 'Katrina Dubai Chocolate Dark (5 x 45 g)';

-- Cek hasil
select id, nama, harga_aed, label, stok, aktif, gambar_url from public.produk where nama like 'Katrina Dubai Chocolate%' order by nama;
