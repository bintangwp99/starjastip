// =========================================================
// RANI — Admin Pesanan (tanpa AI).
// Menentukan pesanan mana yang perlu dikabari lewat WA hari ini,
// dari aturan tetap + template pesan. Pengingat bayar dikirim otomatis oleh bot WA;
// kabar status & ulasan tetap admin yang menekan kirim.
// =========================================================
import { NAMA_TOKO } from '../config/toko';
import { formatRupiah } from './harga';

export type JenisPengingat = 'bayar_0' | 'bayar_1' | 'bayar_2' | 'bayar_akhir' | 'tinjau_batal' | 'kabar_dibelikan' | 'kabar_dikirim' | 'minta_ulasan';

export interface PesananRani {
  id: string;
  kode: string;
  status: string;
  total: number;
  dibuat_pada: string;
  diperbarui_pada: string;
  pemesan: { nama: string; no_wa: string } | null;
}

export interface CatatanKirim {
  pesanan_id: string;
  jenis: string;
  dikirim_pada: string;
}

export interface TugasRani {
  pesanan: PesananRani;
  jenis: JenisPengingat;
  judul: string;
  prioritas: number; // kecil = lebih penting
  pesan: string | null; // null = tidak perlu WA (cukup ditinjau admin)
}

const JAM = 3600_000;

export const LABEL_JENIS: Record<JenisPengingat, string> = {
  bayar_0: 'Info pembayaran (5 menit)',
  bayar_1: 'Pengingat bayar (ramah)',
  bayar_2: 'Pengingat bayar ke-2',
  bayar_akhir: 'Konfirmasi terakhir sebelum dibatalkan',
  tinjau_batal: 'Lewat batas bayar — tinjau pembatalan',
  kabar_dibelikan: 'Kabar: barang sudah dibelikan',
  kabar_dikirim: 'Kabar: barang sudah dikirim',
  minta_ulasan: 'Minta ulasan pembeli',
};

const PRIORITAS: Record<JenisPengingat, number> = {
  tinjau_batal: 1,
  bayar_akhir: 2,
  bayar_2: 3,
  bayar_1: 4,
  bayar_0: 4,
  kabar_dikirim: 5,
  kabar_dibelikan: 6,
  minta_ulasan: 7,
};

const sapa = (p: PesananRani) => `Halo Kak ${(p.pemesan?.nama ?? '').split(' ')[0] || 'Kak'}`.replace('Kak Kak', 'Kak');

export function templatePesan(jenis: JenisPengingat, p: PesananRani, situs: string, poTutupTeks: string | null): string | null {
  const cek = `${situs}/cek-pesanan`;
  const total = formatRupiah(p.total);
  switch (jenis) {
    case 'bayar_0':
    case 'bayar_1':
      return `${sapa(p)} 👋 Terima kasih sudah pesan di ${NAMA_TOKO}!\n\nPesanan *${p.kode}* (total ${total}) masih menunggu pembayaran. Pembayaran bisa lewat QRIS (semua m-banking & e-wallet) — kalau perlu, QR-nya kami kirim di chat ini ya.\n\nSetelah bayar, mohon kirim bukti transfer di sini 🙏`;
    case 'bayar_2':
      return `${sapa(p)}, kami ingatkan lagi ya 😊\n\nPesanan *${p.kode}* (total ${total}) belum kami terima pembayarannya.${poTutupTeks ? ` PO batch ini ditutup ${poTutupTeks}.` : ''}\n\nKalau ada kendala atau mau ubah pesanan, kabari kami saja ya Kak.`;
    case 'bayar_akhir':
      return `${sapa(p)}, pesanan *${p.kode}* (total ${total}) sudah lewat 2×24 jam belum dibayar.\n\nSesuai ketentuan, pesanan akan kami batalkan jika belum ada pembayaran dalam 12 jam ke depan. Kalau Kakak masih berminat, silakan bayar atau balas chat ini ya 🙏`;
    case 'kabar_dibelikan':
      return `${sapa(p)} 🛍️ Kabar baik! Barang pesanan *${p.kode}* sudah kami belikan langsung di UAE 🇦🇪\n\nSelanjutnya akan kami bawa pulang ke Indonesia lalu dikirim ke alamat Kakak. Status bisa dicek di ${cek}`;
    case 'kabar_dikirim':
      return `${sapa(p)} 📦 Pesanan *${p.kode}* sudah kami kirim ke alamat Kakak!\n\nNomor resi: [isi nomor resi]\n\nStatus juga bisa dicek di ${cek}. Terima kasih sudah jastip di ${NAMA_TOKO} ✨`;
    case 'minta_ulasan':
      return `${sapa(p)}, semoga oleh-olehnya sudah sampai dengan baik 🤍\n\nBoleh minta waktunya sebentar untuk cerita pengalaman Kakak jastip di ${NAMA_TOKO}? Kritik & saran juga sangat membantu kami. Terima kasih banyak!`;
    case 'tinjau_batal':
      return null;
  }
}

/** Daftar tugas Rani hari ini, urut dari yang paling penting. */
export function susunTugasRani(
  pesanan: PesananRani[],
  catatan: CatatanKirim[],
  sekarang: Date,
  situs: string,
  poTutup: Date | null,
  poTutupTeks: string | null,
  /** true = pengingat bayar dikirim otomatis oleh bot WA; panel hanya menampilkannya jika bot telat ≥30 menit. */
  bayarOtomatis = false,
): TugasRani[] {
  const now = sekarang.getTime();
  const terkirim = new Map<string, number>(); // `${id}|${jenis}` → waktu kirim
  for (const c of catatan) terkirim.set(`${c.pesanan_id}|${c.jenis}`, new Date(c.dikirim_pada).getTime());
  const sudah = (p: PesananRani, j: JenisPengingat) => terkirim.has(`${p.id}|${j}`);
  const poMasihBuka = !poTutup || poTutup.getTime() > now;

  const tugas: TugasRani[] = [];
  const tambah = (p: PesananRani, jenis: JenisPengingat) =>
    tugas.push({
      pesanan: p,
      jenis,
      judul: LABEL_JENIS[jenis],
      prioritas: PRIORITAS[jenis],
      pesan: templatePesan(jenis, p, situs, poMasihBuka ? poTutupTeks : null),
    });

  for (const p of pesanan) {
    const umurJam = (now - new Date(p.dibuat_pada).getTime()) / JAM;
    const sejakUbahHari = (now - new Date(p.diperbarui_pada).getTime()) / (24 * JAM);
    switch (p.status) {
      case 'menunggu_pembayaran': {
        // Mode otomatis: beri bot 30 menit untuk mengirim sebelum muncul sebagai tugas manual.
        const telat = (mulaiJam: number) => !bayarOtomatis || umurJam - mulaiJam >= 0.5;
        if (umurJam >= 48) {
          const akhir = terkirim.get(`${p.id}|bayar_akhir`);
          if (akhir === undefined) {
            if (telat(48)) tambah(p, 'bayar_akhir');
          }
          else if (now - akhir >= 12 * JAM && !sudah(p, 'tinjau_batal')) tambah(p, 'tinjau_batal');
        } else if (umurJam >= 24) {
          if (!sudah(p, 'bayar_2') && telat(24)) tambah(p, 'bayar_2');
        } else if (umurJam >= 3) {
          if (!sudah(p, 'bayar_1') && telat(3)) tambah(p, 'bayar_1');
        } else if (bayarOtomatis && umurJam >= 5 / 60) {
          if (!sudah(p, 'bayar_0') && telat(5 / 60)) tambah(p, 'bayar_0');
        }
        break;
      }
      case 'dibelikan':
        if (!sudah(p, 'kabar_dibelikan')) tambah(p, 'kabar_dibelikan');
        break;
      case 'dikirim':
        if (!sudah(p, 'kabar_dikirim')) tambah(p, 'kabar_dikirim');
        break;
      case 'selesai':
        if (sejakUbahHari <= 14 && !sudah(p, 'minta_ulasan')) tambah(p, 'minta_ulasan');
        break;
    }
  }
  return tugas.sort((a, b) => a.prioritas - b.prioritas || a.pesanan.dibuat_pada.localeCompare(b.pesanan.dibuat_pada));
}
