-- =====================================================================
-- STARJASTIP — Produk baru dari foto belanja di Lulu Hypermarket (3 Des 2026)
-- Harga AED = harga rak / harga promo "NOW ONLY" pada foto. Harga jual Rupiah
-- dihitung otomatis oleh database (kurs + biaya jastip), sama seperti produk lain.
-- Foto produk ada di folder public/produk/ (ikut ter-deploy ke Cloudflare).
-- Aman dijalankan ulang: produk dengan nama yang sama tidak dimasukkan dua kali.
-- =====================================================================
insert into public.produk (kategori, nama, deskripsi, harga_aed, berat_kg, stok, label, gambar_url)
select v.kategori, v.nama, v.deskripsi, v.harga_aed, v.berat_kg, v.stok, v.label, v.gambar_url
from (values
  ('Coklat', 'Lucca Crunchy Kunafa Bites Dark Pistachio 500 g', 'Coklat bulat isi kunafa renyah & krim pistachio, lapis dark chocolate. Dibungkus satuan, pas untuk dibagi.', 18.50, 0.55, 99, null, '/produk/lucca-bites-dark-pistachio.webp'),
  ('Coklat', 'Lucca Crunchy Kunafa Bites Choco Hazelnut 500 g', 'Coklat bulat isi kunafa renyah & krim coklat hazelnut. Dibungkus satuan.', 18.50, 0.55, 99, null, '/produk/lucca-bites-choco-hazelnut.webp'),
  ('Coklat', 'Lucca Crunchy Kunafa Bites Pistachio 500 g', 'Coklat bulat isi kunafa renyah & krim pistachio. Dibungkus satuan.', 18.50, 0.55, 99, null, '/produk/lucca-bites-pistachio.webp'),
  ('Coklat', 'Lucca Kunafa Chocobar Pistachio 170 g', 'Coklat batang isi kunafa pistachio ala Dubai chocolate.', 17.50, 0.22, 99, null, '/produk/lucca-bar-pistachio.webp'),
  ('Coklat', 'Lucca Kunafa Chocobar Dark Pistachio 170 g', 'Coklat batang dark chocolate isi kunafa pistachio.', 17.50, 0.22, 99, null, '/produk/lucca-bar-dark-pistachio.webp'),
  ('Coklat', 'Choco Lake Dubai Style Kunafa Pistachio 80 g', 'Coklat susu isi pasta pistachio & kunafa, gaya Dubai chocolate.', 6.95, 0.12, 99, null, '/produk/chocolake-kunafa-pistachio.webp'),
  ('Coklat', 'Choco Lake Diamond Twist Pistachio Kunafa 450 g', 'Coklat susu isi pistachio kunafa, dibungkus satuan. Isi banyak, cocok untuk oleh-oleh.', 27.95, 0.50, 99, null, '/produk/diamond-twist-pistachio.webp'),
  ('Coklat', 'Cocoa Melts Mini Pistachio Kunafa (isi 10) 120 g', 'Coklat mini isi kunafa pistachio, 10 pcs dalam satu kotak.', 15.95, 0.20, 99, null, '/produk/cocoa-melts-mini.webp'),
  ('Coklat', 'Galaxy Pistachio Kunafa Dark 90 g', 'Galaxy edisi terbatas: dark chocolate isi kunafa pistachio, 8 pcs.', 29.95, 0.13, 99, 'BARU', '/produk/galaxy-kunafa-dark.webp'),
  ('Coklat', 'Galaxy Pistachio Kunafa Milk 90 g', 'Galaxy edisi terbatas: milk chocolate isi kunafa pistachio, 8 pcs.', 29.95, 0.13, 99, 'BARU', '/produk/galaxy-kunafa-milk.webp'),
  ('Coklat', 'Galaxy Kunafa Collection 135 g (isi 12)', 'Kotak isi 12 coklat Galaxy kunafa: rasa pistachio & peanut butter. Cocok untuk hadiah.', 44.50, 0.22, 99, null, '/produk/galaxy-kunafa-collection.webp'),
  ('Coklat', 'Galaxy Mixed Berries 80 g', 'Coklat susu Galaxy dengan potongan buah beri. Varian baru.', 8.75, 0.10, 99, 'BARU', '/produk/galaxy-mixed-berries.webp'),
  ('Coklat', 'KitKat Salted Caramel 99 g', 'KitKat versi blok dengan krim salted caramel.', 11.50, 0.12, 99, null, '/produk/kitkat-salted-caramel.webp'),
  ('Coklat', 'KitKat Double Chocolate 99 g', 'KitKat versi blok dengan krim double chocolate.', 11.50, 0.12, 99, null, '/produk/kitkat-double-chocolate.webp'),
  ('Coklat', 'KitKat Hazelnut 99 g', 'KitKat versi blok dengan krim hazelnut.', 11.50, 0.12, 99, null, '/produk/kitkat-hazelnut.webp'),
  ('Coklat', 'Lulu Sweet Fantasy Praline Assorted 500 g', 'Aneka coklat praline campur dalam satu kantong besar, pas untuk dibagi-bagi.', 8.95, 0.55, 99, null, '/produk/sweet-fantasy-praline.webp'),
  ('Kurma', 'Kurma Ajwa Al Barakah 500 g', 'Kurma Ajwa asli, 100% natural, kemasan zip.', 32.95, 0.55, 99, null, '/produk/albarakah-ajwa.webp'),
  ('Kurma', 'Quality Street Dates (isi 12)', 'Kurma salut coklat Mackintosh''s Quality Street: praline hazelnut, caramel hazelnut, toffee almond. 12 × 17 g dalam kotak.', 40.20, 0.35, 99, null, '/produk/quality-street-dates.webp'),
  ('Kurma', 'Galaxy Dates Milk 144 g', 'Kurma isi almond renyah berlapis milk chocolate Galaxy.', 18.75, 0.20, 99, null, '/produk/galaxy-dates-milk.webp'),
  ('Kurma', 'Galaxy Dates Dark 144 g', 'Kurma isi almond renyah berlapis dark chocolate Galaxy.', 18.75, 0.20, 99, null, '/produk/galaxy-dates-dark.webp'),
  ('Makanan', 'Teh Karak Just Chill 3in1 (1 pack isi 10 sachet)', 'Teh karak instan khas UAE, tinggal seduh air panas. Varian Chai atau Zafran (saffron) — tulis pilihan varian di catatan pesanan.', 30.00, 0.30, 99, null, '/produk/karak-just-chill.webp'),
  ('Makanan', 'KIFA Arabic Coffee Cardamom 30 g', 'Kopi Arab instan dengan kapulaga, khas sajian tamu di UAE.', 6.85, 0.06, 99, null, '/produk/kifa-arab-coffee.webp')
) as v(kategori, nama, deskripsi, harga_aed, berat_kg, stok, label, gambar_url)
where not exists (select 1 from public.produk p where p.nama = v.nama);

-- Produk contoh lama "Teh Karak Instan (10 sachet)" (18 AED) digantikan Teh Karak Just Chill (30 AED):
update public.produk set aktif = false where nama = 'Teh Karak Instan (10 sachet)';
