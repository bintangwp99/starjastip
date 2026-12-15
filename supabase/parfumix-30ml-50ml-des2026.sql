-- =====================================================================
-- STARJASTIP — Parfum Parfumix: pilihan ukuran 30 ml (AED 90) & 50 ml (AED 120)
-- 15 Des 2026. Jalankan SETELAH website versi terbaru selesai deploy.
--
-- Cara kerja: tiap ukuran = 1 produk tersendiri (harga tetap dihitung ulang
-- di database). Kolom baru `grup` menyatukan ukuran-ukuran itu jadi 1 kartu
-- di katalog, dengan tombol pilihan "30 ml" / "50 ml".
-- Sudah termasuk isi file parfumix-50ml-des2026.sql — tidak perlu menjalankan
-- file itu lagi. Aman dijalankan ulang.
-- =====================================================================

alter table public.produk add column if not exists grup   text;
alter table public.produk add column if not exists varian text;

-- 1) Ukuran 50 ml (AED 120) — sama dengan file sebelumnya; dilewati jika sudah.
update public.produk
set harga_aed = 120.00,
    berat_kg  = 0.25,
    nama      = replace(nama, ' — aroma', ' 50 ml — aroma'),
    deskripsi = replace(deskripsi, 'Ukuran botol terkecil yang tersedia; ukuran pasti dikonfirmasi admin via WhatsApp.', 'Ukuran botol 50 ml.')
where nama like 'Parfumix %'
  and nama not like '% ml — %'
  and harga_aed = 90.00;

-- 2) Ukuran 30 ml (AED 90): salinan dari tiap parfum 50 ml AED 120.
insert into public.produk (kategori, nama, deskripsi, harga_aed, berat_kg, stok, label, gambar_url, aktif)
select p.kategori,
       replace(p.nama, ' 50 ml — ', ' 30 ml — '),
       replace(p.deskripsi, 'Ukuran botol 50 ml.', 'Ukuran botol 30 ml.'),
       90.00, 0.18, p.stok, p.label, p.gambar_url, p.aktif
from public.produk p
where p.nama like 'Parfumix % 50 ml — %'
  and p.harga_aed = 120.00
  and not exists (select 1 from public.produk q where q.nama = replace(p.nama, ' 50 ml — ', ' 30 ml — '));

-- 3) Satukan per parfum: grup = nama tanpa ukuran, varian = '30 ml' / '50 ml'.
update public.produk
set grup   = regexp_replace(nama, ' (\d+) ml — ', ' — '),
    varian = substring(nama from ' (\d+ ml) — ')
where nama ~ '^Parfumix .* \d+ ml — ';

-- Cek hasil
select grup, varian, harga_aed, aktif from public.produk where grup is not null order by grup, harga_aed;
