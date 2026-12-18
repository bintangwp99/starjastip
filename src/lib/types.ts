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
  /** Produk dengan grup sama tampil sebagai 1 kartu berpilihan (mis. ukuran parfum). */
  grup?: string | null;
  /** Label pilihan, mis. '30 ml'. */
  varian?: string | null;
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
  /** Gambar bukti bayar dari WhatsApp (bucket privat wa-media). */
  bukti_bayar_path?: string | null;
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

// ---------- Kantor AI ----------
export type TataLetakSlide = 'sampul' | 'produk' | 'daftar' | 'hitung_mundur' | 'ajakan' | 'poster';
export type TemaWarna = 'navy' | 'malam' | 'emas' | 'krem' | 'gurun' | 'pistachio' | 'cokelat' | 'ungu' | 'merah';
/** Gaya tata letak poster 1 slide. */
export type GayaPoster = 'klasik' | 'sorotan' | 'majalah' | 'hero' | 'promo' | 'kolase' | 'nota' | 'tiket' | 'koran' | 'wanted' | 'chat' | 'kartu';
/** Gaya warna video promosi (Raka). */
export type GayaVideo = 'navy' | 'malam' | 'gurun' | 'emas' | 'pistachio' | 'ungu' | 'merah';

/** Tata letak adegan produk di video (kosong = bergiliran otomatis). */
export type TataLetakVideo = '' | 'kartu' | 'penuh' | 'polaroid' | 'putar3d' | 'split';

export interface SlideDesain {
  tata_letak: TataLetakSlide;
  tema_warna: TemaWarna;
  /** Untuk tata letak poster. */
  gaya?: GayaPoster;
  judul: string;
  isi: string;
  badge: string;
  produk_ids: number[];
  emoji: string;
}

/** Kode referal yang tampil di story (diambil dari database, bukan dikarang AI). */
export interface KuponStory {
  kode: string;
  diskon_persen: number;
}

/** Satu adegan video promosi (skenario dari Raka). */
export interface AdeganVideo {
  jenis: 'pembuka' | 'produk' | 'slide' | 'kupon' | 'hitung_mundur' | 'penutup' | 'drama' | 'chat' | 'kuis' | 'nota' | 'berita' | 'cerita';
  teks: string;
  subteks: string;
  produk_id: number;
  slide_ke: number;
  durasi: number; // detik
  animasi: 'zoom' | 'geser' | 'pop' | 'ketik' | 'putar' | 'jatuh';
  /** Ucapan maskot di balon kata (adegan pembuka). */
  ucapan?: string;
  /** Tata letak adegan produk pilihan Raka. */
  tata_letak?: TataLetakVideo;
  /** Adegan drama: percakapan Kak Star (makan cokelat) & Teman (bingung). */
  dialog?: BarisDrama[];
  /** Kalimat yang dibacakan suara AI selama adegan ini (tulisan Raka). */
  narasi?: string;
  /** Waktu mulai tiap baris dialog (detik), diisi otomatis saat suara dibuat agar balon kata pas dengan suara. */
  waktu_baris?: number[];
  /** Adegan cerita: kata yang diwarnai kuning di teks. */
  sorot?: string[];
  /** Adegan cerita: deskripsi gambar untuk AI pembuat gambar. */
  prompt_gambar?: string;
  /** Adegan cerita: URL gambar adegan buatan AI (kosong = belum dibuat). */
  gambar_url?: string;
}

export interface BarisDrama {
  siapa: 'star' | 'teman';
  teks: string;
}

export interface VideoKonten {
  konsep: string;
  adegan: AdeganVideo[];
  kupon: KuponStory | null;
  dibuat_pada: string;
  /** Tampilkan maskot kartun (default ya). */
  maskot?: boolean;
  /** Gaya warna pilihan Raka. */
  gaya?: GayaVideo;
  /** animasi = video maskot/adegan grafis; cerita = gambar AI + teks per kalimat + musik. */
  mode?: 'animasi' | 'cerita';
  /** Video cerita: deskripsi tokoh (untuk konsistensi gambar). */
  tokoh?: string;
  /** Lagu cerita dari Lyria (mp3 di Storage) — durasi adegan sudah disesuaikan dengan lagu. */
  lagu_url?: string;
  lagu_lirik?: string;
  lagu_detik?: number;
}

export interface TugasKonten {
  id: string;
  tanggal_tayang: string;
  jam_tayang: string;
  tema: string;
  tujuan: string;
  produk_ids: number[];
  brief: string | null;
  status: string;
  naskah: { hook: string; slides: { judul: string; isi: string }[]; caption: string; hashtag: string[]; drama?: BarisDrama[] } | null;
  desain: { konsep: string; slides: SlideDesain[]; kupon?: KuponStory | null; maskot?: boolean } | null;
  /** Kode referal yang dipromosikan konten ini (opsional). */
  kode_referal?: string | null;
  /** 1 = satu poster lengkap; 3-5 = story bersambung. */
  jumlah_slide?: number | null;
  /** Skenario video promosi buatan Raka (opsional). */
  video?: VideoKonten | null;
  jadwal: {
    tanggal_tayang: string;
    jam_tayang: string;
    link_tujuan: 'katalog' | 'beranda';
    teks_stiker_link: string;
    stiker_interaktif: string;
    langkah_posting: string[];
    balasan_dm: string;
  } | null;
  pemeriksaan: { lolos: boolean; skor: number; masalah: string[]; catatan: string } | null;
  catatan_revisi: string | null;
  error: string | null;
  dibuat_pada: string;
  diperbarui_pada: string;
}

export interface LogKantorAi {
  id: number;
  tugas_id: string | null;
  karyawan: string;
  pesan: string;
  dibuat_pada: string;
}

// ---- Kantor AI tahap 2 ----
export interface BalasanCs {
  id: number;
  pesan: string;
  kode_pesanan: string | null;
  balasan: string;
  niat: string;
  perlu_admin: boolean;
  alasan: string | null;
  peringatan: string[];
  dibuat_pada: string;
}

export interface DataLaporan {
  periode: { dari: string; sampai: string; hari: number };
  pesanan_masuk: number;
  pesanan_lunas: number;
  dibatalkan: number;
  menunggu_bayar: { jumlah: number; nilai: number };
  omzet: number;
  rata_rata: number;
  laba_kotor: number;
  total_diskon: number;
  total_komisi: number;
  tingkat_bayar: number;
  produk_terlaris: { nama: string; qty: number; omzet: number }[];
  kategori: { kategori: string; qty: number; omzet: number }[];
  per_hari: { tanggal: string; pesanan: number; omzet: number }[];
  referal: { kode: string; pesanan: number; omzet: number }[];
  produk_belum_laku: string[];
  stok_menipis: { nama: string; stok: number }[];
  pembanding: { dari: string; sampai: string; pesanan_lunas: number; omzet: number };
  konten: { direncanakan: number; disetujui: number; diposting: number };
}

export interface LaporanAnalis {
  id: number;
  dari: string;
  sampai: string;
  data: DataLaporan;
  analisis: {
    ringkasan: string;
    temuan: string[];
    rekomendasi: { judul: string; alasan: string; prioritas: 'tinggi' | 'sedang' | 'rendah' }[];
    arahan_bima: string;
  };
  dibuat_pada: string;
}

// ---- Kantor AI tahap 3 ----
export interface RisetTren {
  id: number;
  catatan: string | null;
  kalender: { tanggal: string; nama: string }[];
  hasil: {
    ringkasan: string;
    momen: { tanggal: string; nama: string; sudut: string; produk_ids: number[]; mulai_promosi: string | null }[];
    ide: { judul: string; format: string; alasan: string; produk_ids: number[] }[];
    arahan_bima: string;
  };
  dibuat_pada: string;
}

// ---- Kotak masuk WhatsApp ----
export interface PercakapanWa {
  id: string;
  no_wa: string;
  nama: string | null;
  pesan_terakhir: string | null;
  terakhir_pada: string;
  terakhir_masuk_pada: string | null;
  belum_dibaca: number;
  draf: string | null;
  draf_niat: string | null;
  draf_perlu_admin: boolean;
  draf_catatan: string | null;
  draf_peringatan: string[];
  draf_untuk: string | null;
}

export interface PesanWa {
  id: number;
  percakapan_id: string;
  arah: 'masuk' | 'keluar';
  wa_message_id: string | null;
  tipe: string;
  isi: string;
  status: string | null;
  sumber: string;
  error: string | null;
  dibuat_pada: string;
  /** Gambar dari pembeli di bucket privat wa-media. */
  media_path?: string | null;
  media_mime?: string | null;
}
