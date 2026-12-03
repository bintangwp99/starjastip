// =========================================================
// KANTOR AI — daftar karyawan AI (Tahap 1–3).
// Nama boleh diganti di sini; ganti juga di supabase/functions/kantor-ai/index.ts
// agar nama di prompt & log sama.
// =========================================================
export const KARYAWAN_AI = [
  { nama: 'Bima', peran: 'Manajer Konten', ikon: '🧑‍💼', tugas: 'Menyusun rencana mingguan & memeriksa hasil akhir' },
  { nama: 'Sekar', peran: 'Penulis Naskah', ikon: '✍️', tugas: 'Menulis naskah story, caption & hashtag' },
  { nama: 'Arka', peran: 'Desainer', ikon: '🎨', tugas: 'Menyusun desain story 1080×1920' },
  { nama: 'Raka', peran: 'Animator Video', ikon: '🎬', tugas: 'Mengubah konten jadi video promosi MP4' },
  { nama: 'Laras', peran: 'Admin Sosmed', ikon: '📱', tugas: 'Jadwal tayang, stiker & balasan DM' },
  { nama: 'Nadia', peran: 'Customer Service', ikon: '💬', tugas: 'Menyiapkan draf balasan chat pembeli' },
  { nama: 'Dimas', peran: 'Analis', ikon: '📊', tugas: 'Laporan penjualan & saran mingguan' },
  { nama: 'Putri', peran: 'Riset Tren', ikon: '🔎', tugas: 'Momen kalender & ide konten' },
  { nama: 'Rani', peran: 'Admin Pesanan', ikon: '📦', tugas: 'Cek bukti bayar, chat pembeli & ubah status ke Sudah dibayar' },
] as const;

/** Status tugas → karyawan yang sedang/akan mengerjakan. */
export const PENGERJA: Record<string, string> = {
  direncanakan: 'Sekar',
  revisi: 'Sekar',
  mendesain: 'Arka',
  menjadwalkan: 'Laras',
  memeriksa: 'Bima',
};

export const LABEL_STATUS_KONTEN: Record<string, string> = {
  direncanakan: 'Menunggu Sekar menulis',
  revisi: 'Direvisi — menunggu Sekar',
  mendesain: 'Menunggu Arka mendesain',
  menjadwalkan: 'Menunggu Laras menjadwalkan',
  memeriksa: 'Menunggu Bima memeriksa',
  menunggu_persetujuan: 'Menunggu persetujuan Anda',
  disetujui: 'Disetujui — siap diunggah',
  diposting: 'Sudah diposting',
};
