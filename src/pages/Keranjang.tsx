import { Link } from 'react-router-dom';
import CartItem from '../components/CartItem';
import { JudulHalaman, Kosong, LabelTanpaOngkir } from '../components/Umum';
import { useCart } from '../context/CartContext';
import { usePoStatus } from '../hooks/usePoStatus';
import { formatRupiah } from '../lib/harga';

export default function Keranjang() {
  const { items, subtotal, biayaAdmin, total, jumlahItem } = useCart();
  const { tutup } = usePoStatus();
  const adaHabis = items.some((i) => i.produk.stok <= 0);

  if (items.length === 0) {
    return (
      <div className="wadah">
        <Kosong ikon="🛒" judul="Keranjang masih kosong">
          <p>Yuk pilih oleh-oleh khas UAE favoritmu!</p>
          <Link to="/katalog" className="btn-utama mt-6">
            Lihat Katalog
          </Link>
        </Kosong>
      </div>
    );
  }

  return (
    <div className="wadah py-8">
      <JudulHalaman judul="Keranjang" sub={`${jumlahItem} item`} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="kartu divide-y px-4 lg:col-span-2">
          {items.map((i) => (
            <CartItem key={i.produk.id} item={i} />
          ))}
        </div>

        <aside className="kartu h-fit space-y-3 p-5">
          <h2 className="text-xl font-bold">Ringkasan</h2>
          <div className="flex justify-between text-sm">
            <span>Subtotal</span>
            <span>{formatRupiah(subtotal)}</span>
          </div>
          {biayaAdmin > 0 && (
            <div className="flex justify-between text-sm">
              <span>Biaya admin</span>
              <span>{formatRupiah(biayaAdmin)}</span>
            </div>
          )}
          <div className="flex justify-between border-t pt-3 text-lg font-bold">
            <span>Total</span>
            <span className="text-navy">{formatRupiah(total)}</span>
          </div>
          <LabelTanpaOngkir />
          {tutup ? (
            <p className="rounded-lg bg-red-50 p-3 text-center text-sm font-semibold text-red-700">
              PO batch ini sudah ditutup
            </p>
          ) : adaHabis ? (
            <p className="rounded-lg bg-red-50 p-3 text-center text-sm text-red-700">
              Hapus produk yang stoknya habis untuk melanjutkan.
            </p>
          ) : null}
          {tutup || adaHabis ? (
            <button className="btn-utama w-full" disabled>
              Lanjut ke Checkout
            </button>
          ) : (
            <Link to="/checkout" className="btn-utama w-full">
              Lanjut ke Checkout
            </Link>
          )}
          <Link to="/katalog" className="block text-center text-sm text-navy hover:underline">
            ← Tambah produk lain
          </Link>
        </aside>
      </div>
    </div>
  );
}
