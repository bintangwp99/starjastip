import { NAMA_TOKO, WA_ADMIN } from '../config/toko';

/** Validasi nomor WA Indonesia: diawali 08 atau +62, total 10–14 digit. */
export function validWa(no: string): boolean {
  const bersih = no.replace(/[\s\-.()]/g, '');
  return /^(08[0-9]{8,12}|\+62[0-9]{8,12})$/.test(bersih);
}

export function bersihkanWa(no: string): string {
  return no.replace(/[\s\-.()]/g, '');
}

export function validEmail(email: string): boolean {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email);
}

/** Ubah 08xx / +62xx menjadi 62xx untuk link wa.me */
export function waInternasional(no: string): string {
  const d = no.replace(/[^0-9]/g, '');
  if (d.startsWith('0')) return '62' + d.slice(1);
  return d;
}

export function linkWa(nomor: string, pesan?: string): string {
  const base = `https://wa.me/${waInternasional(nomor)}`;
  return pesan ? `${base}?text=${encodeURIComponent(pesan)}` : base;
}

export function linkWaAdmin(pesan?: string): string {
  return linkWa(WA_ADMIN, pesan ?? `Halo ${NAMA_TOKO}, saya mau tanya soal jastip UAE 🙏`);
}

export function formatTanggal(iso: string, denganJam = true): string {
  return new Date(iso).toLocaleString('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(denganJam ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
}

export function cn(...kelas: (string | false | null | undefined)[]): string {
  return kelas.filter(Boolean).join(' ');
}
