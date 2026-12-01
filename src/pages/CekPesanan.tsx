import { useState, type FormEvent } from 'react';
import StatusBadge from '../components/StatusBadge';
import { JudulHalaman } from '../components/Umum';
import { formatRupiah } from '../lib/harga';
import { pesanError, supabase } from '../lib/supabase';
import { DAFTAR_STATUS, LABEL_STATUS, type StatusPesanan } from '../lib/types';
import { formatTanggal } from '../lib/util';

interface Hasil {
  kode: string;
  status: StatusPesanan;
  total: number;
  dibuat_pada: string;
}

const KETERANGAN: Record<StatusPesanan, string> = {
  menunggu_pembayaran: 'Silakan bayar via QRIS dan kirim bukti pembayaran ke WhatsApp admin.',
  dibayar: 'Pembayaran sudah kami terima. Barang akan dibelikan di UAE.',
  dibelikan: 'Barang sudah dibelikan dan akan dibawa pulang ke Indonesia.',
  dikirim: 'Barang sudah dikirim ke alamat Anda.',
  selesai: 'Pesanan selesai. Terima kasih sudah belanja! 🙏',
  dibatalkan: 'Pesanan ini dibatalkan. Hubungi admin jika ada pertanyaan.',
};

const ALUR: StatusPesanan[] = DAFTAR_STATUS.filter((s) => s !== 'dibatalkan');

export default function CekPesanan() {
  const [kode, setKode] = useState('');
  const [wa4, setWa4] = useState('');
  const [memuat, setMemuat] = useState(false);
  const [hasil, setHasil] = useState<Hasil | null>(null);
  const [pesan, setPesan] = useState<string | null>(null);

  async function cek(e: FormEvent) {
    e.preventDefault();
    setPesan(null);
    setHasil(null);
    if (!kode.trim() || !/^[0-9]{4}$/.test(wa4)) {
      setPesan('Isi kode pesanan dan 4 digit terakhir nomor WhatsApp.');
      return;
    }
    setMemuat(true);
    const { data, error } = await supabase.rpc('cek_status_pesanan', {
      p_kode: kode.trim().toUpperCase(),
      p_4digit_wa: wa4,
    });
    setMemuat(false);
    if (error) return setPesan(pesanError(error));
    const baris = (data as Hasil[] | null)?.[0];
    if (!baris) return setPesan('Pesanan tidak ditemukan. Periksa kembali kode dan 4 digit nomor WA Anda.');
    setHasil({ ...baris, total: Number(baris.total) });
  }

  const posisi = hasil ? ALUR.indexOf(hasil.status) : -1;

  return (
    <div className="wadah max-w-xl py-8">
      <JudulHalaman judul="Cek Status Pesanan" sub="Masukkan kode pesanan dan 4 digit terakhir nomor WhatsApp Anda." />
      <form onSubmit={cek} className="kartu space-y-4 p-5">
        <div>
          <label className="label">Kode pesanan</label>
          <input
            className="input font-mono uppercase"
            placeholder="STJ-YYMMDD-XXXX"
            value={kode}
            onChange={(e) => setKode(e.target.value)}
          />
        </div>
        <div>
          <label className="label">4 digit terakhir nomor WhatsApp</label>
          <input
            className="input font-mono tracking-widest"
            inputMode="numeric"
            maxLength={4}
            placeholder="1234"
            value={wa4}
            onChange={(e) => setWa4(e.target.value.replace(/\D/g, ''))}
          />
        </div>
        <button className="btn-utama w-full" disabled={memuat}>
          {memuat ? 'Mencari...' : 'Cek Status'}
        </button>
        {pesan && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{pesan}</p>}
      </form>

      {hasil && (
        <div className="kartu mt-6 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-lg font-bold">{hasil.kode}</p>
            <StatusBadge status={hasil.status} />
          </div>
          <p className="mt-1 text-sm text-gray-500">Dipesan {formatTanggal(hasil.dibuat_pada)}</p>
          <p className="mt-3 text-lg">
            Total: <span className="font-bold text-navy">{formatRupiah(hasil.total)}</span>
          </p>
          <p className="mt-3 rounded-lg bg-navy-light p-3 text-sm text-navy">{KETERANGAN[hasil.status]}</p>

          {hasil.status !== 'dibatalkan' && (
            <ol className="mt-5 space-y-3">
              {ALUR.map((s, i) => (
                <li key={s} className="flex items-center gap-3">
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      i <= posisi ? 'bg-navy text-white' : 'bg-gray-200 text-gray-500'
                    }`}
                  >
                    {i < posisi ? '✓' : i + 1}
                  </span>
                  <span className={i <= posisi ? 'font-semibold' : 'text-gray-500'}>{LABEL_STATUS[s]}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}
