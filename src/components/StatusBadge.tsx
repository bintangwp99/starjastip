import { LABEL_STATUS, type StatusPesanan } from '../lib/types';

const WARNA: Record<StatusPesanan, string> = {
  menunggu_pembayaran: 'bg-amber-100 text-amber-800',
  dibayar: 'bg-blue-100 text-blue-800',
  dibelikan: 'bg-indigo-100 text-indigo-800',
  dikirim: 'bg-purple-100 text-purple-800',
  selesai: 'bg-green-100 text-green-800',
  dibatalkan: 'bg-red-100 text-red-800',
};

export default function StatusBadge({ status }: { status: StatusPesanan }) {
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${WARNA[status]}`}>
      {LABEL_STATUS[status]}
    </span>
  );
}
