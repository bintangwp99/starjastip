export interface Produk {
  id: number;
  nama: string;
  kategori: string;
  deskripsi: string | null;
  harga_aed: number;
  berat_kg: number;
  stok: number;
  gambar_url: string | null;
  label: string | null;
  aktif: boolean;
  dibuat_pada: string;
}

export type StatusPesanan =
  | 'menunggu_pembayaran'
  | 'dibayar'
  | 'dibelikan'
  | 'dikirim'
  | 'selesai'
  | 'dibatalkan';

export const DAFTAR_STATUS: StatusPesanan[] = [
  'menunggu_pembayaran',
  'dibayar',
  'dibelikan',
  'dikirim',
  'selesai',
  'dibatalkan',
];

export const LABEL_STATUS: Record<StatusPesanan, string> = {
  menunggu_pembayaran: 'Menunggu Pembayaran',
  dibayar: 'Dibayar',
  dibelikan: 'Sudah Dibelikan',
  dikirim: 'Dikirim',
  selesai: 'Selesai',
  dibatalkan: 'Dibatalkan',
};

export interface Pemesan {
  id: string;
  nama: string;
  no_wa: string;
  email: string | null;
  alamat: string;
  kota: string;
  provinsi: string;
  kode_pos: string;
}

export interface ItemPesanan {
  id: number;
  produk_id: number | null;
  nama_produk: string;
  harga_aed: number;
  fee_jastip: number;
  harga_jual: number;
  berat_kg: number;
  qty: number;
}

export interface Pesanan {
  id: string;
  kode: string;
  status: StatusPesanan;
  metode_bayar: string;
  catatan: string | null;
  catatan_admin: string | null;
  kurs_aed_idr: number;
  subtotal: number;
  total_berat_kg: number;
  biaya_admin: number;
  total: number;
  dibuat_pada: string;
  diperbarui_pada: string;
  dikonfirmasi_oleh?: string | null;
  dikonfirmasi_pada?: string | null;
  kode_referal?: string | null;
  diskon?: number;
  komisi_referal?: number;
  pemesan: Pemesan;
  item_pesanan?: ItemPesanan[];
}

/** admin = akses penuh; kasir = hanya pesanan (ubah status & konfirmasi bayar). */
export type Peran = 'admin' | 'kasir';

export interface Staf {
  user_id: string;
  nama: string;
  email: string;
  peran: Peran;
  dibuat_pada: string;
}

export interface KodeReferal {
  kode: string;
  nama_pemilik: string;
  staf_id: string | null;
  diskon_persen: number;
  komisi_persen: number;
  aktif: boolean;
  dibuat_pada: string;
}

/** Baris hasil RPC rekap_referal (kode null = pesanan tanpa kode). */
export interface RekapReferal {
  kode: string | null;
  nama_pemilik: string;
  diskon_persen: number;
  komisi_persen: number;
  aktif: boolean;
  jumlah_pesanan: number;
  omzet: number;
  total_diskon: number;
  total_komisi: number;
  laba_toko: number | null; // null untuk kasir
}

export interface RingkasanPesanan {
  kode: string;
  nama: string;
  status: StatusPesanan;
  metode_bayar: string;
  subtotal: number;
  biaya_admin: number;
  diskon?: number;
  kode_referal?: string | null;
  total: number;
  dibuat_pada: string;
  items:{ nama_produk: string; qty: number; harga_jual: number }[];
}
