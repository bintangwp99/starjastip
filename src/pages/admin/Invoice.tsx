import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Logo } from '../../components/Navbar';
import { KotakError, Spinner } from '../../components/Umum';
import { NAMA_TOKO, QRIS, WA_ADMIN_TAMPIL } from '../../config/toko';
import { useToast } from '../../context/ToastContext';
import { formatRupiah } from '../../lib/harga';
import { pesanError, supabase } from '../../lib/supabase';
import type { Pesanan } from '../../lib/types';
import { formatTanggal, linkWa } from '../../lib/util';

type StatusBayar = 'lunas' | 'belum' | 'batal';

function statusBayar(p: Pesanan): StatusBayar {
  if (p.status === 'dibatalkan') return 'batal';
  return p.status === 'menunggu_pembayaran' ? 'belum' : 'lunas';
}

const CAP: Record<StatusBayar, { teks: string; kelas: string }> = {
  lunas: { teks: 'LUNAS', kelas: 'border-green-600 text-green-700' },
  belum: { teks: 'BELUM LUNAS', kelas: 'border-red-500 text-red-600' },
  batal: { teks: 'DIBATALKAN', kelas: 'border-gray-500 text-gray-600' },
};

/** Teks invoice untuk WhatsApp (format tebal *...* khas WA). */
function teksWa(p: Pesanan, sb: StatusBayar): string {
  const items = (p.item_pesanan ?? []).map(
    (i) => `• ${i.nama_produk} x${i.qty} = ${formatRupiah(Number(i.harga_jual) * i.qty)}`,
  );
  return [
    `*INVOICE ${NAMA_TOKO}*`,
    `No: INV-${p.kode}`,
    `Tanggal: ${formatTanggal(p.dibuat_pada, false)}`,
    `Kepada: ${p.pemesan.nama}`,
    '',
    ...items,
    '',
    `Subtotal: ${formatRupiah(Number(p.subtotal))}`,
    ...(Number(p.biaya_admin) > 0 ? [`Biaya admin: ${formatRupiah(Number(p.biaya_admin))}`] : []),
    ...(Number(p.diskon ?? 0) > 0 ? [`Diskon (${p.kode_referal}): −${formatRupiah(Number(p.diskon))}`] : []),
    `*Total: ${formatRupiah(Number(p.total))}*`,
    'Tanpa ongkir — dibawa langsung dari UAE ✈️',
    '',
    sb === 'lunas'
      ? 'Status: *LUNAS* ✅'
      : sb === 'batal'
        ? 'Status: *DIBATALKAN*'
        : `Status: *BELUM LUNAS*\nSilakan bayar via QRIS: ${window.location.origin}/pesanan/${p.kode}`,
    '',
    'Invoice PDF terlampir. Terima kasih sudah berbelanja 🙏',
  ].join('\n');
}

export default function Invoice() {
  const { id } = useParams();
  const toast = useToast();
  const [p, setP] = useState<Pesanan | null>(null);
  const [memuat, setMemuat] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from('pesanan')
      .select('*, pemesan(*), item_pesanan(*)')
      .eq('id', id ?? '')
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) setError(pesanError(error));
        else if (!data) setError('Pesanan tidak ditemukan.');
        else setP(data as Pesanan);
        setMemuat(false);
      });
  }, [id]);

  // Judul tab = nama file saat "Simpan sebagai PDF".
  useEffect(() => {
    if (!p) return;
    const lama = document.title;
    document.title = `Invoice-${p.kode}`;
    return () => {
      document.title = lama;
    };
  }, [p]);

  if (memuat) return <Spinner teks="Menyiapkan invoice..." />;
  if (error || !p) return <KotakError pesan={error ?? 'Pesanan tidak ditemukan.'} />;

  const sb = statusBayar(p);
  const items = p.item_pesanan ?? [];
  const pesan = teksWa(p, sb);

  const salin = async () => {
    try {
      await navigator.clipboard.writeText(pesan);
      toast('Teks invoice disalin');
    } catch {
      toast('Gagal menyalin', 'error');
    }
  };

  return (
    <div className="min-h-screen bg-gray-100 py-6 print:bg-white print:py-0">
      {/* Toolbar — tidak ikut tercetak */}
      <div className="mx-auto mb-4 flex max-w-3xl flex-wrap items-center gap-2 px-4 print:hidden">
        <Link to={`/admin/pesanan/${p.id}`} className="btn-halus">
          ← Kembali
        </Link>
        <div className="flex-1" />
        <button className="btn-garis" onClick={salin}>
          📋 Salin Teks
        </button>
        <a href={linkWa(p.pemesan.no_wa, pesan)} target="_blank" rel="noreferrer" className="btn bg-[#25D366] text-white hover:brightness-95">
          💬 Kirim via WA
        </a>
        <button className="btn-utama" onClick={() => window.print()}>
          🖨️ Cetak / Simpan PDF
        </button>
      </div>
      <p className="mx-auto mb-4 max-w-3xl px-4 text-xs text-gray-500 print:hidden">
        Tips: klik <b>Cetak / Simpan PDF</b> → pilih tujuan <b>“Simpan sebagai PDF”</b>, lalu lampirkan file PDF-nya di chat WhatsApp pembeli.
      </p>

      {/* Lembar invoice */}
      <article className="relative mx-auto max-w-3xl bg-white p-8 shadow-kartu sm:p-10 print:max-w-none print:p-0 print:shadow-none">
        <div className="h-1.5 bg-gradient-to-r from-navy via-emas to-navy print:[print-color-adjust:exact]" />

        <header className="mt-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <Logo />
            <p className="mt-2 text-xs text-gray-500">
              Jastip oleh-oleh asli Uni Emirat Arab
              <br />
              WhatsApp: {WA_ADMIN_TAMPIL}
            </p>
          </div>
          <div className="text-right">
            <h1 className="font-judul text-3xl font-bold tracking-wide text-navy">INVOICE</h1>
            <p className="mt-1 font-mono text-sm font-semibold">INV-{p.kode}</p>
            <p className="text-xs text-gray-500">Tanggal: {formatTanggal(p.dibuat_pada, false)}</p>
          </div>
        </header>

        <div
          className={`absolute right-10 top-36 rotate-[-12deg] rounded-lg border-4 px-4 py-1 text-xl font-black tracking-widest opacity-80 print:[print-color-adjust:exact] ${CAP[sb].kelas}`}
        >
          {CAP[sb].teks}
        </div>

        <section className="mt-8 grid gap-6 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-emas-dark">Ditagihkan kepada</p>
            <p className="mt-1 font-semibold">{p.pemesan.nama}</p>
            <p className="text-gray-600">{p.pemesan.no_wa}</p>
            <p className="text-gray-600">
              {p.pemesan.alamat}, {p.pemesan.kota}, {p.pemesan.provinsi} {p.pemesan.kode_pos}
            </p>
          </div>
          <div className="sm:text-right">
            <p className="text-xs font-bold uppercase tracking-wider text-emas-dark">Pembayaran</p>
            <p className="mt-1">Metode: {p.metode_bayar}</p>
            {sb === 'lunas' && p.dikonfirmasi_pada && <p className="text-gray-600">Dibayar: {formatTanggal(p.dikonfirmasi_pada)}</p>}
            {sb === 'lunas' && p.dikonfirmasi_oleh && <p className="text-gray-600">Dikonfirmasi oleh: {p.dikonfirmasi_oleh}</p>}
          </div>
        </section>

        <table className="mt-8 w-full text-sm">
          <thead>
            <tr className="bg-navy text-left text-xs uppercase tracking-wider text-white print:[print-color-adjust:exact]">
              <th className="px-3 py-2.5">Produk</th>
              <th className="px-3 py-2.5 text-center">Qty</th>
              <th className="px-3 py-2.5 text-right">Harga</th>
              <th className="px-3 py-2.5 text-right">Jumlah</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {items.map((i) => (
              <tr key={i.id}>
                <td className="px-3 py-2.5">{i.nama_produk}</td>
                <td className="px-3 py-2.5 text-center">{i.qty}</td>
                <td className="px-3 py-2.5 text-right">{formatRupiah(Number(i.harga_jual))}</td>
                <td className="px-3 py-2.5 text-right font-medium">{formatRupiah(Number(i.harga_jual) * i.qty)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-4 flex justify-end">
          <dl className="w-full max-w-xs space-y-1.5 text-sm">
            <div className="flex justify-between">
              <dt className="text-gray-600">Subtotal</dt>
              <dd>{formatRupiah(Number(p.subtotal))}</dd>
            </div>
            {Number(p.biaya_admin) > 0 && (
              <div className="flex justify-between">
                <dt className="text-gray-600">Biaya admin</dt>
                <dd>{formatRupiah(Number(p.biaya_admin))}</dd>
              </div>
            )}
            {Number(p.diskon ?? 0) > 0 && (
              <div className="flex justify-between text-green-700">
                <dt>Diskon ({p.kode_referal})</dt>
                <dd>−{formatRupiah(Number(p.diskon))}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-gray-600">Ongkir internasional</dt>
              <dd className="text-green-700">Gratis</dd>
            </div>
            <div className="flex justify-between border-t-2 border-navy pt-2 text-lg font-bold text-navy">
              <dt>Total</dt>
              <dd>{formatRupiah(Number(p.total))}</dd>
            </div>
          </dl>
        </div>

        {sb === 'belum' && (
          <section className="mt-8 flex items-center gap-5 rounded-xl border border-emas/40 bg-emas-light p-4 print:[print-color-adjust:exact]">
            <img src={QRIS.gambar} alt="QRIS" className="h-32 w-auto rounded-lg bg-white" />
            <div className="text-sm">
              <p className="font-bold text-navy">Bayar via QRIS</p>
              <p className="mt-1 text-gray-700">
                Scan QR dengan m-banking / e-wallet apa saja, masukkan nominal <b>{formatRupiah(Number(p.total))}</b>, lalu kirim
                bukti ke WhatsApp {WA_ADMIN_TAMPIL}.
              </p>
              <p className="mt-1 text-xs text-gray-500">
                a.n. {QRIS.namaMerchant} · NMID {QRIS.nmid}
              </p>
            </div>
          </section>
        )}

        <footer className="mt-10 border-t pt-4 text-center text-xs text-gray-500">
          Terima kasih sudah berbelanja di {NAMA_TOKO} 🙏 · Barang dibawa langsung dari UAE, tanpa ongkir internasional.
        </footer>
      </article>
    </div>
  );
}
