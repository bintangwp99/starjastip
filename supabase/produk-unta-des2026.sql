-- =====================================================================
-- STARJASTIP — Produk baru: gantungan kunci boneka unta (15 Des 2026)
-- Harga AED = harga label toko (AED 12.00, "HANG K/CHAIN-CAMEL").
-- Harga jual Rupiah dihitung otomatis oleh database, sama seperti produk lain.
-- Foto ada di public/produk/gantungan-kunci-unta.webp (ikut ter-deploy).
-- Aman dijalankan ulang: tidak dimasukkan dua kali.
-- =====================================================================
insert into public.produk (kategori, nama, deskripsi, harga_aed, berat_kg, stok, label, gambar_url)
select v.kategori, v.nama, v.deskripsi, v.harga_aed, v.berat_kg, v.stok, v.label, v.gambar_url
from (values
  ('Suvenir', 'Gantungan Kunci Boneka Unta Dubai',
   'Boneka unta mini berbulu lembut dengan kalung pita merah & lonceng emas, plus gantungan kunci emas dan tag "Dubai". Pilihan warna: cokelat atau pink-putih — tulis pilihan warna di catatan pesanan.',
   12.00, 0.08, 99, 'BARU', '/produk/gantungan-kunci-unta.webp')
) as v(kategori, nama, deskripsi, harga_aed, berat_kg, stok, label, gambar_url)
where not exists (select 1 from public.produk p where p.nama = v.nama);

-- Cek hasil
select id, nama, harga_aed, stok, aktif, gambar_url from public.produk where nama = 'Gantungan Kunci Boneka Unta Dubai';
