import { useCart, QTY_MAKS } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { formatAed, formatRupiah, hitungHargaJual } from '../lib/harga';
import type { Produk } from '../lib/types';
import GambarProduk from './GambarProduk';
import PengaturQty from './PengaturQty';

export function BadgeLabel({ label }: { label: string }) {
  const best = /best/i.test(label);
  return (
    <span className="inline-block rounded-full bg-gradient-to-r from-emas to-emas-terang px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-navy-deeper shadow-md">
      {best ? '⭐ ' : ''}
      {label}
    </span>
  );
}

export default function ProductCard({ produk, poTutup }: { produk: Produk; poTutup: boolean }) {
  const { qtyDi, tambah, ubahQty } = useCart();
  const toast = useToast();
  const qty = qtyDi(produk.id);
  const habis = !produk.aktif || produk.stok <= 0;
  const maks = Math.min(QTY_MAKS, produk.stok);

  return (
    <div className="kartu group flex flex-col overflow-hidden transition duration-300 hover:-translate-y-1 hover:shadow-angkat">
      <div className="relative aspect-square overflow-hidden">
        <GambarProduk
          url={produk.gambar_url}
          kategori={produk.kategori}
          alt={produk.nama}
          className="h-full w-full transition duration-500 group-hover:scale-105"
        />
        {produk.label && (
          <div className="absolute left-2.5 top-2.5">
            <BadgeLabel label={produk.label} />
          </div>
        )}
        {qty > 0 && !habis && (
          <span className="absolute right-2.5 top-2.5 rounded-full bg-navy px-2 py-0.5 text-[11px] font-bold text-white shadow">
            {qty} di keranjang
          </span>
        )}
        {habis && (
          <div className="absolute inset-0 flex items-center justify-center bg-navy-deeper/50 backdrop-blur-[2px]">
            <span className="rounded-full bg-white px-4 py-1.5 text-sm font-bold text-navy shadow">Habis</span>
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col p-3 sm:p-4">
        <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-emas-dark">{produk.kategori}</p>
        <h3 className="mt-1 line-clamp-2 min-h-[2.5rem] font-sans text-sm font-semibold leading-snug text-teks">
          {produk.nama}
        </h3>
        {/* Harga jual = harga AED × kurs + fee jastip (lihat src/lib/harga.ts) */}
        <p className="mt-2 text-lg font-extrabold text-navy sm:text-xl">{formatRupiah(hitungHargaJual(produk.harga_aed))}</p>
        <p className="text-[11px] leading-tight text-gray-500">
          Harga asli {formatAed(produk.harga_aed)} · sudah termasuk jasa titip
        </p>
        <div className="mt-auto pt-3">
          {habis ? (
            <button className="btn-halus w-full" disabled>
              Habis
            </button>
          ) : poTutup ? (
            <button className="btn-halus w-full" disabled>
              PO ditutup
            </button>
          ) : qty > 0 ? (
            <div className="flex justify-center">
              <PengaturQty qty={qty} maks={maks} onUbah={(q) => ubahQty(produk.id, q)} />
            </div>
          ) : (
            <button
              className="btn-utama w-full"
              onClick={() => {
                tambah(produk);
                toast(`${produk.nama} masuk keranjang`);
              }}
            >
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor" aria-hidden>
                <path d="M10 4a1 1 0 011 1v4h4a1 1 0 110 2h-4v4a1 1 0 11-2 0v-4H5a1 1 0 110-2h4V5a1 1 0 011-1z" />
              </svg>
              Keranjang
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
