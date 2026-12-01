import { useEffect, useMemo, useState } from 'react';
import { KotakError, Spinner } from '../../components/Umum';
import { unduhCsv } from '../../lib/csv';
import { formatAed } from '../../lib/harga';
import { pesanError, supabase } from '../../lib/supabase';
import { LABEL_STATUS, type StatusPesanan } from '../../lib/types';

interface BarisItem {
  produk_id: number | null;
  nama_produk: string;
  harga_aed: number;
  berat_kg: number;
  qty: number;
  pesanan: { status: StatusPesanan };
}

interface Rekap {
  nama: string;
  qty: number;
  hargaAed: number;
  totalAed: number;
  berat: number;
}

const PILIHAN: StatusPesanan[] = ['dibayar', 'menunggu_pembayaran', 'dibelikan'];

/** Daftar belanja di toko UAE: total qty per produk dari pesanan berstatus tertentu. */
export default function RekapBelanja() {
  const [status, setStatus] = useState<StatusPesanan[]>(['dibayar']);
  const [data, setData] = useState<BarisItem[]>([]);
  const [memuat, setMemuat] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dicentang, setDicentang] = useState<Set<string>>(new Set());

  useEffect(() => {
    setMemuat(true);
    supabase
      .from('item_pesanan')
      .select('produk_id, nama_produk, harga_aed, berat_kg, qty, pesanan!inner(status)')
      .in('pesanan.status', status)
      .then(({ data, error }) => {
        if (error) setError(pesanError(error));
        else {
          setError(null);
          setData((data ?? []) as unknown as BarisItem[]);
        }
        setMemuat(false);
      });
  }, [status]);

  const rekap = useMemo(() => {
    const peta = new Map<string, Rekap>();
    for (const r of data) {
      const kunci = r.produk_id != null ? `id-${r.produk_id}` : `nama-${r.nama_produk}`;
      const ada = peta.get(kunci) ?? { nama: r.nama_produk, qty: 0, hargaAed: Number(r.harga_aed), totalAed: 0, berat: 0 };
      ada.qty += r.qty;
      ada.totalAed += Number(r.harga_aed) * r.qty;
      ada.berat += Number(r.berat_kg) * r.qty;
      peta.set(kunci, ada);
    }
    return [...peta.entries()].sort((a, b) => a[1].nama.localeCompare(b[1].nama));
  }, [data]);

  const totalAed = rekap.reduce((s, [, r]) => s + r.totalAed, 0);
  const totalBerat = rekap.reduce((s, [, r]) => s + r.berat, 0);
  const totalQty = rekap.reduce((s, [, r]) => s + r.qty, 0);

  const toggleStatus = (s: StatusPesanan) =>
    setStatus((prev) => (prev.includes(s) ? (prev.length > 1 ? prev.filter((x) => x !== s) : prev) : [...prev, s]));

  const toggleCentang = (k: string) =>
    setDicentang((prev) => {
      const n = new Set(prev);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">Rekap Belanja</h1>
          <p className="text-sm text-gray-600">Daftar belanja di toko UAE — total qty per produk.</p>
        </div>
        <div className="flex gap-2 print:hidden">
          <button className="btn-halus" onClick={() => window.print()}>
            🖨 Cetak
          </button>
          <button
            className="btn-garis"
            disabled={rekap.length === 0}
            onClick={() =>
              unduhCsv(
                `rekap-belanja-${new Date().toISOString().slice(0, 10)}.csv`,
                ['Produk', 'Qty', 'Harga AED', 'Total AED', 'Berat (kg)'],
                rekap.map(([, r]) => [r.nama, r.qty, r.hargaAed, r.totalAed, Math.round(r.berat * 100) / 100]),
              )
            }
          >
            ⬇ CSV
          </button>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap gap-2 print:hidden">
        <span className="self-center text-sm text-gray-600">Dari pesanan berstatus:</span>
        {PILIHAN.map((s) => (
          <button
            key={s}
            onClick={() => toggleStatus(s)}
            className={`rounded-full px-3 py-1.5 text-sm font-medium ${
              status.includes(s) ? 'bg-navy text-white' : 'bg-white ring-1 ring-gray-200'
            }`}
          >
            {LABEL_STATUS[s]}
          </button>
        ))}
      </div>

      {memuat ? (
        <Spinner />
      ) : error ? (
        <KotakError pesan={error} />
      ) : rekap.length === 0 ? (
        <p className="py-12 text-center text-gray-500">Belum ada item untuk status yang dipilih.</p>
      ) : (
        <div className="kartu overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
              <tr>
                <th className="w-10 px-3 py-2">✓</th>
                <th className="px-3 py-2">Produk</th>
                <th className="px-3 py-2 text-right">Qty</th>
                <th className="px-3 py-2 text-right">Harga</th>
                <th className="px-3 py-2 text-right">Total AED</th>
                <th className="px-3 py-2 text-right">Berat</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rekap.map(([k, r]) => (
                <tr key={k} className={dicentang.has(k) ? 'bg-green-50 text-gray-400 line-through' : ''}>
                  <td className="px-3 py-2">
                    <input type="checkbox" className="h-5 w-5 accent-navy" checked={dicentang.has(k)} onChange={() => toggleCentang(k)} />
                  </td>
                  <td className="px-3 py-2 font-medium">{r.nama}</td>
                  <td className="px-3 py-2 text-right text-lg font-bold">{r.qty}</td>
                  <td className="px-3 py-2 text-right">{formatAed(r.hargaAed)}</td>
                  <td className="px-3 py-2 text-right">{formatAed(r.totalAed)}</td>
                  <td className="px-3 py-2 text-right">{Math.round(r.berat * 100) / 100} kg</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t-2 font-bold">
              <tr>
                <td />
                <td className="px-3 py-2">Total</td>
                <td className="px-3 py-2 text-right">{totalQty}</td>
                <td />
                <td className="px-3 py-2 text-right">{formatAed(totalAed)}</td>
                <td className="px-3 py-2 text-right">{Math.round(totalBerat * 100) / 100} kg</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}
