-- =====================================================================
-- STARJASTIP — Foto botol Parfumix untuk semua parfum Parfumix (15 Des 2026)
-- Foto ada di public/produk/parfumix-botol.webp (ikut ter-deploy).
-- Produk yang sudah punya foto sendiri tidak ditimpa. Aman dijalankan ulang.
-- =====================================================================
update public.produk
set gambar_url = '/produk/parfumix-botol.webp'
where nama like 'Parfumix %'
  and (gambar_url is null or gambar_url = '');

select nama, gambar_url from public.produk where nama like 'Parfumix %' order by nama;
