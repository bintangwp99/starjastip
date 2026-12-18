-- =====================================================================
-- STARJASTIP — Produk baru: kacang pistachio 1 kg (18 Des 2026)
-- Harga AED dari pemilik (80 AED per kg). Harga jual Rupiah dihitung otomatis
-- oleh database seperti produk lain (80 AED → ±Rp461.000).
-- Foto ada di public/produk/ (ikut ter-deploy), dari foto yang dikirim pemilik.
-- Aman dijalankan ulang: tidak dimasukkan dua kali.
-- =====================================================================
insert into public.produk (kategori, nama, deskripsi, harga_aed, berat_kg, stok, label, gambar_url)
select v.kategori, v.nama, v.deskripsi, v.harga_aed, v.berat_kg, v.stok, v.label, v.gambar_url
from (values
  ('Makanan', 'Kacang Pistachio 1 kg',
   'Kacang pistachio panggang bercangkang, kemasan 1 kg, dibeli langsung di UAE. Gurih dan renyah — cocok untuk camilan keluarga, suguhan tamu, atau oleh-oleh.',
   80.00, 1.10, 99, 'BARU', '/produk/kacang-pistachio-1kg.webp')
) as v(kategori, nama, deskripsi, harga_aed, berat_kg, stok, label, gambar_url)
where not exists (select 1 from public.produk p where p.nama = v.nama);

-- Cek hasil
select id, nama, harga_aed, stok, aktif, gambar_url from public.produk where nama = 'Kacang Pistachio 1 kg';
