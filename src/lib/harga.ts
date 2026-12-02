import { PRICING, type PengaturanHarga } from '../config/pricing';

export interface RincianHarga {
  hargaModalIdr: number; // harga_aed × kurs (belum dibulatkan)
  feeJastip: number; // Rp, dibulatkan ke rupiah terdekat (untuk snapshot)
  hargaJual: number; // Rp, sudah dibulatkan ke atas
}

/** Bulatkan ke atas ke kelipatan `kelipatan` (mis. 1000). */
export function bulatkanKeAtas(nilai: number, kelipatan: number): number {
  // Bulatkan dulu ke 2 desimal untuk membuang galat floating point
  // (di SQL tipe numeric sudah eksak, jadi hasilnya identik).
  const bersih = Math.round(nilai * 100) / 100;
  return Math.ceil(bersih / kelipatan) * kelipatan;
}

/**
 * Rumus per item (bagian 3 CLAUDE.md) — HARUS sama dengan fungsi SQL `buat_pesanan`.
 *   harga_modal_idr = harga_aed × kurs
 *   fee_jastip      = max(harga_modal_idr × fee% / 100, fee_minimum)
 *   harga_jual      = bulatkanKeAtas(harga_modal_idr + fee_jastip, pembulatan)
 */
export function hitungHarga(hargaAed: number, p: PengaturanHarga = PRICING): RincianHarga {
  const hargaModalIdr = Math.round(hargaAed * p.KURS_AED_KE_IDR * 100) / 100;
  const fee = Math.max((hargaModalIdr * p.FEE_JASTIP_PERSEN) / 100, p.FEE_JASTIP_MINIMUM);
  const hargaJual = bulatkanKeAtas(hargaModalIdr + fee, p.PEMBULATAN);
  return { hargaModalIdr, feeJastip: Math.round(fee), hargaJual };
}

export function hitungHargaJual(hargaAed: number, p: PengaturanHarga = PRICING): number {
  return hitungHarga(hargaAed, p).hargaJual;
}

export interface ItemHitung {
  harga_aed: number;
  qty: number;
}

/** Rumus total pesanan — tanpa ongkir. */
export function hitungTotal(items: ItemHitung[], p: PengaturanHarga = PRICING) {
  const subtotal = items.reduce((s, it) => s + hitungHargaJual(it.harga_aed, p) * it.qty, 0);
  const biayaAdmin = items.length > 0 ? p.BIAYA_ADMIN_PESANAN : 0;
  return { subtotal, biayaAdmin, total: subtotal + biayaAdmin };
}

/**
 * Diskon kode referal — HARUS sama dengan fungsi SQL `buat_pesanan_referal`.
 *   diskon = bulatkanKeBawah(subtotal × diskon% / 100, pembulatan)
 */
export function hitungDiskonReferal(subtotal: number, diskonPersen: number, p: PengaturanHarga = PRICING): number {
  return Math.floor((subtotal * diskonPersen) / 100 / p.PEMBULATAN) * p.PEMBULATAN;
}

/** Total berat (kg) — hanya info bagasi untuk admin, TIDAK dipakai untuk harga. */
export function hitungTotalBerat(items: { berat_kg: number; qty: number }[]): number {
  return Math.round(items.reduce((s, it) => s + it.berat_kg * it.qty, 0) * 100) / 100;
}

const formatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});

export function formatRupiah(nilai: number): string {
  return formatter.format(nilai);
}

export function formatAed(nilai: number): string {
  return `AED ${Number(nilai).toLocaleString('id-ID', { maximumFractionDigits: 2 })}`;
}
