// =========================================================
// PENGATURAN HARGA — ubah di sini saja.
// PENTING: nilai di sini HARUS sama dengan tabel `pengaturan`
// di Supabase, karena harga final dihitung ulang di database.
// =========================================================
export const PRICING = {
  KURS_AED_KE_IDR: 5008.44, // 1 AED = Rp5.008,44 (kurs yang ditetapkan pemilik)
  FEE_JASTIP_PERSEN: 27, // biaya jastip 27% dari harga barang (harga umum, tanpa kode referal)
  FEE_JASTIP_MINIMUM: 35000, // biaya jastip minimum per item (Rp)
  PEMBULATAN: 1000, // harga final dibulatkan ke atas ke kelipatan Rp1.000
  BIAYA_ADMIN_PESANAN: 0, // opsional, biaya admin per pesanan
};
// TIDAK ADA ONGKIR: barang dibawa sendiri oleh pemilik jastip.

export type PengaturanHarga = typeof PRICING;
