import { QTY_MAKS, useCart, type ItemKeranjang } from '../context/CartContext';
import { formatRupiah, hitungHargaJual } from '../lib/harga';
import GambarProduk from './GambarProduk';
import PengaturQty from './PengaturQty';

export default function CartItem({ item }: { item: ItemKeranjang }) {
  const { ubahQty, hapus } = useCart();
  const { produk, qty } = item;
  const hargaJual = hitungHargaJual(produk.harga_aed);
  const habis = produk.stok <= 0;

  return (
    <div className="flex gap-3 py-4">
      <GambarProduk
        url={produk.gambar_url}
        kategori={produk.kategori}
        alt={produk.nama}
        className="h-20 w-20 shrink-0 rounded-xl"
        kecil
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-2">
          <p className="font-semibold leading-snug">{produk.nama}</p>
          <button
            onClick={() => hapus(produk.id)}
            className="shrink-0 p-1 text-sm text-gray-400 hover:text-red-600"
            aria-label={`Hapus ${produk.nama}`}
          >
            ✕
          </button>
        </div>
        <p className="text-sm text-gray-500">{formatRupiah(hargaJual)} / item</p>
        {habis && <p className="text-sm font-semibold text-red-600">Stok habis — hapus dari keranjang</p>}
        {!habis && qty >= produk.stok && produk.stok < QTY_MAKS && (
          <p className="text-xs text-amber-600">Maksimal sesuai stok ({produk.stok})</p>
        )}
        <div className="mt-2 flex items-center justify-between">
          <PengaturQty qty={qty} maks={Math.min(QTY_MAKS, produk.stok)} onUbah={(q) => ubahQty(produk.id, q)} kecil />
          <p className="font-bold text-navy">{formatRupiah(hargaJual * qty)}</p>
        </div>
      </div>
    </div>
  );
}
