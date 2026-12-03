import { useEffect, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import Modal from '../../components/Modal';
import StatusBadge from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { KotakError, Spinner } from '../../components/Umum';
import { NAMA_TOKO } from '../../config/toko';
import { useToast } from '../../context/ToastContext';
import { formatAed, formatRupiah } from '../../lib/harga';
import { pesanError, supabase } from '../../lib/supabase';
import { DAFTAR_STATUS, LABEL_STATUS, type Pesanan, type StatusPesanan } from '../../lib/types';
import { formatTanggal, linkWa } from '../../lib/util';
import GambarWa from '../../components/GambarWa';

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
  const [konfirmasi, setKonfirmasi] = useState(false);
  const { peran } = useAuth();
  const adalahAdmin = peran === 'admin';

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

  /** Muat ulang kolom yang bisa berubah setelah disimpan. */
  async function segarkan(id: string) {
    const { data } = await supabase.from('pesanan').select('*').eq('id', id).single();
    if (data) setP((lama) => (lama ? { ...lama, ...(data as Partial<Pesanan>) } : lama));
  }

  async function simpan(statusBaru: StatusPesanan = status) {
    if (!p) return;
    setMenyimpan(true);
    // Status lewat fungsi database (admin & kasir) — mencatat siapa yang konfirmasi pembayaran.
    if (statusBaru !== p.status) {
      const { error } = await supabase.rpc('ubah_status_pesanan', { p_id: p.id, p_status: statusBaru });
      if (error) {
        setMenyimpan(false);
        return toast(pesanError(error), 'error');
      }
    }
    // Catatan admin hanya bisa diubah admin.
    const catatanBaru = catatanAdmin.trim() || null;
    if (adalahAdmin && catatanBaru !== (p.catatan_admin ?? null)) {
      const { error } = await supabase.from('pesanan').update({ catatan_admin: catatanBaru }).eq('id', p.id);
      if (error) {
        setMenyimpan(false);
        return toast(pesanError(error), 'error');
      }
    }
    await segarkan(p.id);
    setStatus(statusBaru);
    setMenyimpan(false);
    setKonfirmasi(false);
    toast(statusBaru === 'dibayar' && p.status === 'menunggu_pembayaran' ? 'Pembayaran dikonfirmasi ✅' : 'Pesanan berhasil diperbarui');
  }

  if (memuat) return <Spinner />;
  if (error || !p) return <KotakError pesan={error ?? 'Pesanan tidak ditemukan.'} />;

  const items = p.item_pesanan ?? [];
  const pesanWa = `Halo ${p.pemesan.nama}, ini admin ${NAMA_TOKO} 👋\nTerkait pesanan *${p.kode}* (total ${formatRupiah(
    Number(p.total),
  )}), status saat ini: *${LABEL_STATUS[p.status]}*.`;
  const berubah =
    status !== p.status || (adalahAdmin && (catatanAdmin.trim() || null) !== (p.catatan_admin ?? null));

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
              {Number(p.diskon ?? 0) > 0 && (
                <div className="flex justify-between text-green-700">
                  <span>Diskon referal {p.kode_referal}</span>
                  <span>−{formatRupiah(Number(p.diskon))}</span>
                </div>
              )}
              <div className="flex justify-between text-lg font-bold">
                <span>Total</span>
                <span className="text-navy">{formatRupiah(Number(p.total))}</span>
              </div>
              {p.kode_referal && (
                <div className="flex justify-between text-xs text-gray-500">
                  <span>Komisi referal ({p.kode_referal})</span>
                  <span>{formatRupiah(Number(p.komisi_referal ?? 0))}</span>
                </div>
              )}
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

        <aside className="h-fit space-y-4">
          {p.bukti_bayar_path && (
            <div className="kartu space-y-2 p-5">
              <h2 className="text-lg font-bold">🧾 Bukti Bayar (WhatsApp)</h2>
              <GambarWa path={p.bukti_bayar_path} kecil />
              <p className="text-xs text-gray-500">Dikirim pembeli lewat WhatsApp. Cocokkan dengan mutasi QRIS.</p>
            </div>
          )}
          {p.status === 'menunggu_pembayaran' && (
            <div className="kartu space-y-3 border-l-4 border-emas p-5">
              <h2 className="text-lg font-bold">Konfirmasi Pembayaran</h2>
              <p className="text-sm text-gray-600">
                Cek bukti QRIS dari pembeli. Pastikan nominal masuk <b className="text-navy">{formatRupiah(Number(p.total))}</b>.
              </p>
              <button className="btn-emas w-full" onClick={() => setKonfirmasi(true)} disabled={menyimpan}>
                ✅ Konfirmasi Pembayaran
              </button>
            </div>
          )}
          {p.dikonfirmasi_oleh && (
            <p className="rounded-xl bg-green-50 p-3 text-sm text-green-800">
              ✅ Pembayaran dikonfirmasi oleh <b>{p.dikonfirmasi_oleh}</b>
              {p.dikonfirmasi_pada && <> · {formatTanggal(p.dikonfirmasi_pada)}</>}
            </p>
          )}
          <Link to={`/admin/pesanan/${p.id}/invoice`} className="btn-garis w-full">
            🧾 Cetak / Kirim Invoice
          </Link>

        <div className="kartu space-y-4 p-5">
          <h2 className="text-lg font-bold">Ubah Status</h2>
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
          {adalahAdmin ? (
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
          ) : (
            p.catatan_admin && (
              <div>
                <p className="label">Catatan admin</p>
                <p className="whitespace-pre-wrap rounded-xl bg-gray-50 p-3 text-sm">{p.catatan_admin}</p>
              </div>
            )
          )}
          <button className="btn-utama w-full" onClick={() => simpan()} disabled={menyimpan || !berubah}>
            {menyimpan ? 'Menyimpan...' : 'Simpan Perubahan'}
          </button>
        </div>
        </aside>
      </div>

      <Modal
        buka={konfirmasi}
        judul="Konfirmasi pembayaran?"
        onTutup={() => setKonfirmasi(false)}
        aksi={
          <button className="btn-utama" onClick={() => simpan('dibayar')} disabled={menyimpan}>
            {menyimpan ? 'Menyimpan...' : 'Ya, pembayaran sudah masuk'}
          </button>
        }
      >
        Pesanan <b className="font-mono">{p.kode}</b> atas nama <b>{p.pemesan.nama}</b> akan ditandai{' '}
        <b>Dibayar</b>. Pastikan dana <b>{formatRupiah(Number(p.total))}</b> sudah masuk ke QRIS.
      </Modal>
    </div>
  );
}
