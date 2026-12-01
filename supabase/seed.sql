-- =====================================================================
-- STARJASTIP — Data produk awal (contoh)
-- Harga AED adalah PERKIRAAN — cek harga toko terbaru sebelum go-live.
-- gambar_url sengaja kosong → website menampilkan placeholder emoji kategori.
-- =====================================================================
insert into public.produk (kategori, nama, deskripsi, harga_aed, berat_kg, stok, label) values
  ('Kurma',   'Kurma Medjool Premium 1 kg',          'Kurma Medjool besar, lembut, dan manis alami.',            45,  1.10, 99, null),
  ('Kurma',   'Kurma Ajwa 500 g',                    'Kurma Ajwa hitam khas, favorit untuk oleh-oleh.',          55,  0.60, 99, null),
  ('Kurma',   'Kurma Isi Kacang Almond 400 g',       'Kurma dengan isian almond panggang.',                      35,  0.50, 99, null),
  ('Kurma',   'Kurma Salut Coklat Bateel 250 g',     'Kurma premium berlapis coklat dalam kemasan elegan.',      95,  0.40, 99, null),
  ('Coklat',  'Coklat Susu Unta Al Nassma 70 g',     'Coklat unik dari susu unta, khas UAE.',                    25,  0.10, 99, null),
  ('Coklat',  'Coklat Patchi Box Kecil 250 g',       'Coklat premium dalam box cantik, cocok untuk hadiah.',     120, 0.40, 99, null),
  ('Coklat',  'Coklat Arab Mix (Oleh-oleh) 500 g',   'Aneka coklat Arab, pas untuk dibagi-bagi.',                30,  0.60, 99, null),
  ('Coklat',  'Coklat Dubai Kunafa Pistachio 200 g', 'Coklat viral isi kunafa renyah dan krim pistachio.',       65,  0.30, 99, 'BEST SELLER'),
  ('Coklat',  'Coklat Kunafa Pistachio Mini (isi 6)','Versi mini coklat kunafa pistachio, isi 6.',               45,  0.25, 99, null),
  ('Coklat',  'Coklat Kunafa Dark Chocolate 200 g',  'Coklat kunafa pistachio dengan dark chocolate.',           65,  0.30, 99, 'BARU'),
  ('Parfum',  'Parfum Arab Lattafa 100 ml',          'Parfum Arab tahan lama dengan aroma khas Timur Tengah.',   60,  0.40, 99, null),
  ('Parfum',  'Minyak Oud Roll-on 6 ml',             'Minyak wangi oud tanpa alkohol, praktis dibawa.',          40,  0.10, 99, null),
  ('Parfum',  'Bakhoor (Dupa Arab) + Tempat Bakar',  'Set bakhoor wangi lengkap dengan tempat bakarnya.',        45,  0.50, 99, null),
  ('Makanan', 'Saffron Asli 1 g',                    'Saffron asli untuk masakan dan minuman.',                  25,  0.05, 99, null),
  ('Makanan', 'Za''atar Bumbu Arab 200 g',           'Campuran rempah khas Arab untuk roti dan masakan.',        15,  0.25, 99, null),
  ('Makanan', 'Teh Karak Instan (10 sachet)',        'Teh susu rempah khas UAE, tinggal seduh.',                 18,  0.25, 99, null),
  ('Makanan', 'Madu Sidr Yaman 250 g',               'Madu Sidr premium yang terkenal kualitasnya.',             90,  0.40, 99, null),
  ('Suvenir', 'Magnet Kulkas Burj Khalifa',          'Magnet kulkas ikon Dubai.',                                10,  0.05, 99, null),
  ('Suvenir', 'Gantungan Kunci Dubai (isi 6)',       'Gantungan kunci aneka ikon Dubai, isi 6.',                 15,  0.10, 99, null),
  ('Suvenir', 'Miniatur Burj Al Arab',               'Miniatur hotel ikonik Burj Al Arab.',                      35,  0.30, 99, null),
  ('Suvenir', 'Tasbih Kayu Gaharu',                  'Tasbih kayu gaharu wangi alami.',                          30,  0.10, 99, null),
  ('Fashion', 'Sajadah Turki Premium',               'Sajadah tebal dan lembut dengan motif klasik.',            45,  0.80, 99, null),
  ('Fashion', 'Abaya Hitam Polos',                   'Abaya hitam polos model klasik, bahan adem.',              120, 0.60, 99, null);
