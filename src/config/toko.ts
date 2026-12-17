// =========================================================
// DATA TOKO — ganti dengan data asli sebelum go-live.
// =========================================================
export const NAMA_TOKO = 'STARJASTIP';

/** Alamat resmi website. Dipakai untuk semua link yang dibagikan (AI, WA, link referal, konten). */
export const SITUS = 'https://starjastip.my.id';
/** Domain tanpa https, untuk ditampilkan di poster/video. */
export const DOMAIN = new URL(SITUS).host;

/** Nomor WA admin dalam format internasional TANPA "+" (contoh: 6281234567890). */
export const WA_ADMIN = '6281510315099';
/** Nomor WA admin untuk ditampilkan ke pembeli. */
export const WA_ADMIN_TAMPIL = '0815-1031-5099';

/**
 * Pembayaran via QRIS (bisa dibayar dari semua m-banking & e-wallet).
 * Gambar QR ada di public/qris.png — ganti file itu jika QRIS berubah.
 */
export const QRIS = {
  gambar: '/qris.png',
  namaMerchant: 'STAR CELL',
  nmid: 'ID1026493966745',
};
export const METODE_BAYAR = 'QRIS';

/**
 * Batas penutupan PO batch saat ini (WIB = UTC+7).
 * Untuk tampilan saja — database juga menolak pesanan setelah tanggal di tabel `batch`.
 */
export const PO_TUTUP = new Date('2027-01-05T23:59:59+07:00');
export const PO_TUTUP_TEKS = '5 Januari 2027';

export const KATEGORI = ['Kurma', 'Coklat', 'Parfum', 'Makanan', 'Suvenir', 'Fashion'] as const;
export type Kategori = (typeof KATEGORI)[number];

export const EMOJI_KATEGORI: Record<string, string> = {
  Kurma: '🌴',
  Coklat: '🍫',
  Parfum: '🧴',
  Makanan: '🍯',
  Suvenir: '🕌',
  Fashion: '🧕',
};

export const PROVINSI = [
  'Aceh', 'Sumatera Utara', 'Sumatera Barat', 'Riau', 'Kepulauan Riau', 'Jambi',
  'Sumatera Selatan', 'Kepulauan Bangka Belitung', 'Bengkulu', 'Lampung',
  'DKI Jakarta', 'Jawa Barat', 'Banten', 'Jawa Tengah', 'DI Yogyakarta', 'Jawa Timur',
  'Bali', 'Nusa Tenggara Barat', 'Nusa Tenggara Timur',
  'Kalimantan Barat', 'Kalimantan Tengah', 'Kalimantan Selatan', 'Kalimantan Timur', 'Kalimantan Utara',
  'Sulawesi Utara', 'Gorontalo', 'Sulawesi Tengah', 'Sulawesi Barat', 'Sulawesi Selatan', 'Sulawesi Tenggara',
  'Maluku', 'Maluku Utara',
  'Papua', 'Papua Barat', 'Papua Barat Daya', 'Papua Tengah', 'Papua Pegunungan', 'Papua Selatan',
];
