-- =====================================================================
-- STARJASTIP — Produk baru: selai pistachio kunafa (17 Des 2026)
-- Harga AED = harga di Amazon.ae saat dicek (sudah termasuk VAT).
-- Harga jual Rupiah dihitung otomatis oleh database, sama seperti produk lain.
-- Foto belum ada (tampil placeholder) — unggah foto sendiri lewat
-- Admin → Produk → Edit. Jangan pakai foto dari toko lain.
-- Aman dijalankan ulang: tidak dimasukkan dua kali.
-- =====================================================================
insert into public.produk (kategori, nama, deskripsi, harga_aed, berat_kg, stok, label, gambar_url)
select v.kategori, v.nama, v.deskripsi, v.harga_aed, v.berat_kg, v.stok, v.label, v.gambar_url
from (values
  ('Makanan', 'Socacao Pistachio Kunafa Spread 220 g',
   'Selai krim pistachio dengan kunafa renyah, rasa khas Dubai chocolate. Buatan UAE. Enak dioles di roti, untuk isian kue, atau dimakan langsung.',
   33.00, 0.40, 99, 'BARU', null::text),
  ('Makanan', 'Le Damas Crunchy Pistachio Butter with Kunafa 250 g',
   'Selai krim pistachio premium isi kunafa renyah dari Le Damas (sejak 1957), dalam toples kaca + kotak hadiah. Halal. Oles di roti atau jadi isian dessert ala Dubai chocolate.',
   99.99, 0.50, 99, 'BARU', null::text)
) as v(kategori, nama, deskripsi, harga_aed, berat_kg, stok, label, gambar_url)
where not exists (select 1 from public.produk p where p.nama = v.nama);

-- Cek hasil
select id, nama, harga_aed, stok, aktif from public.produk where nama like 'Socacao%' or nama like 'Le Damas%';
