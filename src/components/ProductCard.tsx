import { useState } from 'react';
import { useCart, QTY_MAKS } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { formatAed, formatRupiah, hitungHargaJual } from '../lib/harga';
import type { Produk } from '../lib/types';
import GambarProduk from './GambarProduk';
import ModalProduk from './ModalProduk';
import { cn } from '../lib/util';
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

/**
 * Kartu produk. `pilihan` = 1 produk, atau beberapa produk satu grup (mis. parfum 30 ml & 50 ml)
 * yang tampil sebagai 1 kartu dengan tombol pilihan. Tiap pilihan tetap produk tersendiri di
 * database, jadi harganya tetap dihitung ulang di server.
 */
export default function ProductCard({ pilihan, poTutup }: { pilihan: Produk[]; poTutup: boolean }) {
  const [idx, setIdx] = useState(0);
  const produk = pilihan[Math.min(idx, pilihan.length - 1)];
  const banyak = pilihan.length > 1;
  const judul = banyak && produk.grup ? produk.grup : produk.nama;
  const { qtyDi, tambah, ubahQty } = useCart();
  const toast = useToast();
  const qty = qtyDi(produk.id);
  const habis = !produk.aktif || produk.stok <= 0;
  const maks = Math.min(QTY_MAKS, produk.stok);
  const [detail, setDetail] = useState(false);

  const tombolPilihan = banyak ? (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Pilih ukuran">
      {pilihan.map((p, i) => (
        <button
          key={p.id}
          type="button"
          role="radio"
          aria-checked={i === idx}
          onClick={() => setIdx(i)}
          className={cn(
            'min-h-[32px] rounded-full px-3 text-xs font-semibold transition',
            i === idx ? 'bg-navy text-white shadow' : 'bg-white text-gray-600 ring-1 ring-navy/15 hover:ring-emas',
          )}
        >
          {p.varian ?? p.nama}
        </button>
      ))}
    </div>
  ) : null;

  const aksi = habis ? (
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
  );

  return (
    <>
      <ModalProduk
        produk={detail ? produk : null}
        judul={judul}
        pilihan={tombolPilihan}
        onTutup={() => setDetail(false)}
        aksi={aksi}
      />
      <div className="kartu group flex flex-col overflow-hidden transition duration-300 hover:-translate-y-1 hover:shadow-angkat">
        <button
          type="button"
          onClick={() => setDetail(true)}
          aria-label={`Lihat detail ${judul}`}
          className="relative block aspect-square cursor-pointer overflow-hidden text-left"
        >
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
          <span className="absolute bottom-2.5 right-2.5 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-navy shadow opacity-90 transition group-hover:opacity-100">
            🔍 Detail
          </span>
        </button>
        <div className="flex flex-1 flex-col p-3 sm:p-4">
          <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-emas-dark">{produk.kategori}</p>
          <h3 className="mt-1 line-clamp-2 min-h-[2.5rem] font-sans text-sm font-semibold leading-snug text-teks">
            <button type="button" onClick={() => setDetail(true)} className="text-left hover:text-navy hover:underline">
              {judul}
            </button>
          </h3>
          {tombolPilihan && <div className="mt-2">{tombolPilihan}</div>}
          {/* Harga jual = harga AED × kurs + fee jastip (lihat src/lib/harga.ts) */}
          <p className="mt-2 text-lg font-extrabold text-navy sm:text-xl">
            {formatRupiah(hitungHargaJual(produk.harga_aed))}
          </p>
          <p className="text-[11px] leading-tight text-gray-500">
            Harga asli {formatAed(produk.harga_aed)} · sudah termasuk jasa titip
          </p>
          <div className="mt-auto pt-3">{aksi}</div>
        </div>
      </div>
    </>
  );
}
