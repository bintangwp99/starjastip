-- =====================================================================
-- STARJASTIP — Parfum Parfumix (toko parfum UAE), 15 Des 2026
-- Parfumix menjual parfum "inspired by" dengan nama sendiri, BUKAN parfum
-- original merek yang disebut. Nama & deskripsi dibuat jujur soal itu.
-- Harga AED = harga "From" di parfumix.com (ukuran botol terkecil).
-- Ukuran botol belum terverifikasi -> dikonfirmasi admin via WhatsApp.
-- Foto: belum ada (tampil placeholder) — ganti dengan foto sendiri lewat
-- Admin > Produk. Jangan memakai foto dari website Parfumix.
-- Aman dijalankan ulang: produk dengan nama sama tidak dimasukkan dua kali.
-- =====================================================================
insert into public.produk (kategori, nama, deskripsi, harga_aed, berat_kg, stok, label, gambar_url)
select 'Parfum', v.nama,
       v.aroma || ' Parfum "inspired by" buatan Parfumix UAE, bukan parfum original merek yang disebut. Ukuran botol terkecil yang tersedia; ukuran pasti dikonfirmasi admin via WhatsApp.',
       v.harga_aed, 0.35, 99, null, null
from (values
  ('Parfumix IDOL — aroma terinspirasi Amouage Epic', 'Hangat berempah & kayu: pala dan geranium, lalu cendana dan cedar. Kalem dan elegan. Unisex/pria.', 90.00),
  ('Parfumix COATED MAN — aroma terinspirasi Amouage Honour Man', 'Pedas segar dari lada dengan geranium dan pala, dasar patchouli dan cedar. Maskulin, rapi, cocok ke kantor.', 90.00),
  ('Parfumix INTERRUPTED BOY — aroma terinspirasi Amouage Interlude Man', 'Berasap dan tegas: bergamot dan lada, lalu amber, kulit (leather), dan patchouli. Kuat, cocok untuk malam.', 90.00),
  ('Parfumix RHYTHM — aroma terinspirasi Amouage Lyric', 'Mawar mewah dengan jahe dan saffron, ditutup vanila lembut. Romantis dan hangat.', 90.00),
  ('Parfumix COATED WOMAN — aroma terinspirasi Amouage Honour Woman', 'Bunga putih bersih (gardenia, lily of the valley) dengan sedikit ketumbar, dasar kulit dan amber. Anggun.', 90.00),
  ('Parfumix INTERRUPTED GIRL — aroma terinspirasi Amouage Interlude Woman', 'Bunga oranye dan mawar dengan bergamot segar, dasar amber hangat. Ceria tapi berkelas.', 90.00),
  ('Parfumix MID JOURNEY — aroma terinspirasi Amouage Journey Woman', 'Bunga osmanthus beraroma aprikot, madu, pala, dan saffron. Manis-hangat dan lembut.', 90.00),
  ('Parfumix SECRET FIANCE — aroma terinspirasi Kilian Good Girl Gone Bad', 'Bunga manis-fruity: osmanthus, bunga jeruk, persik, dasar amber. Feminin dan playful.', 90.00),
  ('Parfumix SHADOW HIDE — aroma terinspirasi Tom Ford Ombre Leather', 'Aroma kulit (leather) dengan kapulaga dan melati, dasar amber. Maskulin dan tegas.', 90.00),
  ('Parfumix INFINITE SONG — aroma terinspirasi MFK Baccarat Rouge 540', 'Manis seperti gula bakar: saffron, melati, amberwood, dan cedar. Wangi "mahal" yang viral. Unisex.', 90.00),
  ('Parfumix SUMMERIN — aroma terinspirasi Amouage Guidance', 'Pir dan hazelnut dengan vanila dan saffron. Manis-creamy dan nyaman.', 90.00),
  ('Parfumix OPAL — aroma terinspirasi Amouage Opus V', 'Mawar dan oud (gaharu) dengan sentuhan rum. Pekat, khas Timur Tengah.', 90.00),
  ('Parfumix DESTINATION — aroma terinspirasi Amouage Purpose', 'Mawar berempah: lada, ketumbar, saffron, dasar cendana. Hangat dan dewasa.', 90.00),
  ('Parfumix EVOQUE — aroma terinspirasi Chanel Coromandel', 'Patchouli dan dupa dengan jeruk pahit dan sentuhan cokelat putih. Hangat, sedikit manis.', 90.00),
  ('Parfumix VALLEY TALES — aroma terinspirasi Gissah Imperial Valley', 'Bergamot dan lada merah muda, lalu oud, amber putih, dan kulit. Segar di awal, oud di akhir.', 70.00),
  ('Parfumix LUNAR ECLIPSE — aroma terinspirasi Gissah La Luna', 'Raspberry dan aprikot dengan dupa, cendana, dan amberwood. Buah-buahan yang hangat.', 70.00)
) as v(nama, aroma, harga_aed)
where not exists (select 1 from public.produk p where p.nama = v.nama);

-- Cek hasil
select id, nama, harga_aed, aktif from public.produk where nama like 'Parfumix %' order by nama;
