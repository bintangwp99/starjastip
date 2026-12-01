import { useEffect, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import StatusBadge from '../../components/StatusBadge';
import { KotakError, Spinner } from '../../components/Umum';
import { NAMA_TOKO } from '../../config/toko';
import { useToast } from '../../context/ToastContext';
import { formatAed, formatRupiah } from '../../lib/harga';
import { pesanError, supabase } from '../../lib/supabase';
import { DAFTAR_STATUS, LABEL_STATUS, type Pesanan, type StatusPesanan } from '../../lib/types';
import { formatTanggal, linkWa } from '../../lib/util';

function Baris({ label, nilai }: { label: string; nilai: ReactNode }) {
  return (
    <div className="grid grid-cols-3 gap-2 py-1.5 text-sm">
      <dt className="text-gray-500">{label}</dt>
      <dd className="col-span-2 break-words">{nilai || '—'}</dd>
    </div>
  );
}

export default function DetailPesanan() {
  const { id } = useParams();
  const toast = useToast();
  const [p, setP] = useState<Pesanan | null>(null);
  const [memuat, setMemuat] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<StatusPesanan>('menunggu_pembayaran');
  const [catatanAdmin, setCatatanAdmin] = useState('');
  const [menyimpan, setMenyimpan] = useState(false);

  useEffect(() => {
    supabase
      .from('pesanan')
      .select('*, pemesan(*), item_pesanan(*)')
      .eq('id', id ?? '')
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) setError(pesanError(error));
        else if (!data) setError('Pesanan tidak ditemukan.');
        else {
          const d = data as Pesanan;
          setP(d);
          setStatus(d.status);
          setCatatanAdmin(d.catatan_admin ?? '');
        }
        setMemuat(false);
      });
  }, [id]);

  async function simpan() {
    if (!p) return;
    setMenyimpan(true);
    const { data, error } = await supabase
      .from('pesanan')
      .update({ status, catatan_admin: catatanAdmin.trim() || null })
      .eq('id', p.id)
      .select('status, catatan_admin, diperbarui_pada')
      .single();
    setMenyimpan(false);
    if (error) return toast(pesanError(error), 'error');
    setP({ ...p, ...data });
    toast('Pesanan berhasil diperbarui');
  }

  if (memuat) return <Spinner />;
  if (error || !p) return <KotakError pesan={error ?? 'Pesanan tidak ditemukan.'} />;

  const items = p.item_pesanan ?? [];
  const pesanWa = `Halo ${p.pemesan.nama}, ini admin ${NAMA_TOKO} 👋\nTerkait pesanan *${p.kode}* (total ${formatRupiah(
    Number(p.total),
  )}), status saat ini: *${LABEL_STATUS[p.status]}*.`;
  const berubah = status !== p.status || (catatanAdmin.trim() || null) !== (p.catatan_admin ?? null);

  return (
    <div>
      <Link to="/admin" className="text-sm text-navy hover:underline">
        ← Kembali ke daftar
      </Link>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className="font-mono text-2xl font-bold">{p.kode}</h1>
        <StatusBadge status={p.status} />
      </div>
      <p className="text-sm text-gray-500">
        Dibuat {formatTanggal(p.dibuat_pada)} · diperbarui {formatTanggal(p.diperbarui_pada)}
      </p>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className="kartu p-5">
            <h2 className="mb-2 text-lg font-bold">Data Pemesan</h2>
            <dl className="divide-y">
              <Baris label="Nama" nilai={p.pemesan.nama} />
              <Baris label="WhatsApp" nilai={<span className="font-mono">{p.pemesan.no_wa}</span>} />
              <Baris label="Email" nilai={p.pemesan.email} />
              <Baris label="Alamat" nilai={p.pemesan.alamat} />
              <Baris label="Kota/Kab" nilai={p.pemesan.kota} />
              <Baris label="Provinsi" nilai={p.pemesan.provinsi} />
              <Baris label="Kode pos" nilai={p.pemesan.kode_pos} />
              <Baris label="Metode bayar" nilai={p.metode_bayar} />
              <Baris label="Catatan pembeli" nilai={p.catatan} />
            </dl>
            <a
              href={linkWa(p.pemesan.no_wa, pesanWa)}
              target="_blank"
              rel="noreferrer"
              className="btn mt-4 bg-[#25D366] text-white hover:brightness-95"
            >
              💬 Chat WA pembeli
            </a>
          </section>

          <section className="kartu overflow-x-auto p-5">
            <h2 className="mb-2 text-lg font-bold">Item Pesanan</h2>
            <table className="w-full min-w-[560px] text-sm">
              <thead className="text-left text-xs uppercase text-gray-500">
                <tr>
                  <th className="py-2">Produk</th>
                  <th className="py-2 text-right">AED</th>
                  <th className="py-2 text-right">Fee</th>
                  <th className="py-2 text-right">Harga jual</th>
                  <th className="py-2 text-right">Qty</th>
                  <th className="py-2 text-right">Jumlah</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {items.map((i) => (
                  <tr key={i.id}>
                    <td className="py-2">
                      {i.nama_produk}
                      <span className="block text-xs text-gray-400">{Number(i.berat_kg)} kg/item</span>
                    </td>
                    <td className="py-2 text-right">{formatAed(Number(i.harga_aed))}</td>
                    <td className="py-2 text-right">{formatRupiah(Number(i.fee_jastip))}</td>
                    <td className="py-2 text-right">{formatRupiah(Number(i.harga_jual))}</td>
                    <td className="py-2 text-right">{i.qty}</td>
                    <td className="py-2 text-right font-semibold">{formatRupiah(Number(i.harga_jual) * i.qty)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-3 space-y-1 border-t pt-3 text-sm">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{formatRupiah(Number(p.subtotal))}</span>
              </div>
              <div className="flex justify-between">
                <span>Biaya admin</span>
                <span>{formatRupiah(Number(p.biaya_admin))}</span>
              </div>
              <div className="flex justify-between text-lg font-bold">
                <span>Total</span>
                <span className="text-navy">{formatRupiah(Number(p.total))}</span>
              </div>
              <div className="flex justify-between text-xs text-gray-500">
                <span>Kurs saat pesan</span>
                <span>1 AED = Rp{Number(p.kurs_aed_idr).toLocaleString('id-ID')}</span>
              </div>
              <div className="flex justify-between text-xs text-gray-500">
                <span>Total berat (bagasi)</span>
                <span>{Number(p.total_berat_kg)} kg</span>
              </div>
            </div>
          </section>
        </div>

        <aside className="kartu h-fit space-y-4 p-5">
          <h2 className="text-lg font-bold">Kelola Pesanan</h2>
          <div>
            <label className="label">Status</label>
            <select className="input" value={status} onChange={(e) => setStatus(e.target.value as StatusPesanan)}>
              {DAFTAR_STATUS.map((s) => (
                <option key={s} value={s}>
                  {LABEL_STATUS[s]}
                </option>
              ))}
            </select>
            {status === 'dibatalkan' && p.status !== 'dibatalkan' && (
              <p className="mt-1 text-xs text-amber-700">Stok produk akan dikembalikan otomatis saat dibatalkan.</p>
            )}
          </div>
          <div>
            <label className="label">Catatan admin</label>
            <textarea
              className="input"
              rows={4}
              placeholder="Mis. sudah DP 50%, resi JNE..."
              value={catatanAdmin}
              onChange={(e) => setCatatanAdmin(e.target.value)}
            />
          </div>
          <button className="btn-utama w-full" onClick={simpan} disabled={menyimpan || !berubah}>
            {menyimpan ? 'Menyimpan...' : 'Simpan Perubahan'}
          </button>
        </aside>
      </div>
    </div>
  );
}
