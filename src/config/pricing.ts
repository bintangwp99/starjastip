// =========================================================
// PENGATURAN HARGA — ubah di sini saja.
// PENTING: nilai di sini HARUS sama dengan tabel `pengaturan`
// di Supabase, karena harga final dihitung ulang di database.
// =========================================================
export const PRICING = {
  KURS_AED_KE_IDR: 5008.44, // 1 AED = Rp5.008,44 (kurs yang ditetapkan pemilik)
  FEE_JASTIP_PERSEN: 30, // biaya jastip 30% dari harga barang (harga umum, tanpa kode referal)
  FEE_JASTIP_MINIMUM: 40000, // biaya jastip minimum per item (Rp)
  PEMBULATAN: 1000, // harga final dibulatkan ke atas ke kelipatan Rp1.000
  BIAYA_ADMIN_PESANAN: 0, // opsional, biaya admin per pesanan
};
// TIDAK ADA ONGKIR: barang dibawa sendiri oleh pemilik jastip.

/**
 * Pengaman anti-rugi: diskon% + komisi% satu kode referal maksimal segini.
 * Biaya jastip ≥ 30% modal = ≥ 23% dari harga jual, jadi 20% masih menyisakan untung.
 * HARUS sama dengan constraint di supabase/harga-komisi-des2026.sql.
 */
export const MAKS_DISKON_PLUS_KOMISI = 20;

export type PengaturanHarga = typeof PRICING;
