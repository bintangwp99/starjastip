import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { hitungTotal } from '../lib/harga';
import type { Produk } from '../lib/types';

/** Data produk yang disimpan di keranjang (cukup untuk tampilan). */
export type ProdukKeranjang = Pick<Produk, 'id' | 'nama' | 'kategori' | 'harga_aed' | 'gambar_url' | 'stok'>;

export interface ItemKeranjang {
  produk: ProdukKeranjang;
  qty: number;
}

export const QTY_MAKS = 50;
const KUNCI_STORAGE = 'starjastip_keranjang';

interface CartValue {
  items: ItemKeranjang[];
  jumlahItem: number;
  subtotal: number;
  biayaAdmin: number;
  total: number;
  qtyDi: (produkId: number) => number;
  tambah: (produk: ProdukKeranjang, qty?: number) => void;
  ubahQty: (produkId: number, qty: number) => void;
  hapus: (produkId: number) => void;
  kosongkan: () => void;
  /** Perbarui data produk di keranjang dari database (harga/stok terbaru). */
  sinkronkan: (terbaru: Produk[]) => void;
}

const CartContext = createContext<CartValue | null>(null);

function batasQty(qty: number, stok: number) {
  return Math.max(0, Math.min(qty, QTY_MAKS, stok));
}

function muatAwal(): ItemKeranjang[] {
  try {
    const raw = localStorage.getItem(KUNCI_STORAGE);
    const data = raw ? (JSON.parse(raw) as ItemKeranjang[]) : [];
    return Array.isArray(data) ? data.filter((i) => i?.produk?.id && i.qty > 0) : [];
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ItemKeranjang[]>(muatAwal);

  useEffect(() => {
    localStorage.setItem(KUNCI_STORAGE, JSON.stringify(items));
  }, [items]);

  const tambah = useCallback((produk: ProdukKeranjang, qty = 1) => {
    setItems((prev) => {
      const ada = prev.find((i) => i.produk.id === produk.id);
      if (ada) {
        return prev.map((i) =>
          i.produk.id === produk.id ? { produk, qty: batasQty(i.qty + qty, produk.stok) } : i,
        );
      }
      const q = batasQty(qty, produk.stok);
      return q > 0 ? [...prev, { produk, qty: q }] : prev;
    });
  }, []);

  const ubahQty = useCallback((produkId: number, qty: number) => {
    setItems((prev) =>
      prev
        .map((i) => (i.produk.id === produkId ? { ...i, qty: batasQty(qty, i.produk.stok) } : i))
        .filter((i) => i.qty > 0),
    );
  }, []);

  const hapus = useCallback((produkId: number) => {
    setItems((prev) => prev.filter((i) => i.produk.id !== produkId));
  }, []);

  const kosongkan = useCallback(() => setItems([]), []);

  const sinkronkan = useCallback((terbaru: Produk[]) => {
    const peta = new Map(terbaru.map((p) => [p.id, p]));
    setItems((prev) =>
      prev.map((i) => {
        const p = peta.get(i.produk.id);
        if (!p) return { ...i, produk: { ...i.produk, stok: 0 } }; // tidak tersedia lagi
        const stok = p.aktif ? p.stok : 0;
        return {
          produk: { id: p.id, nama: p.nama, kategori: p.kategori, harga_aed: Number(p.harga_aed), gambar_url: p.gambar_url, stok },
          qty: i.qty,
        };
      }),
    );
  }, []);

  const value = useMemo<CartValue>(() => {
    // Harga di sini hanya untuk TAMPILAN; harga final dihitung ulang di database.
    const { subtotal, biayaAdmin, total } = hitungTotal(
      items.map((i) => ({ harga_aed: i.produk.harga_aed, qty: i.qty })),
    );
    return {
      items,
      jumlahItem: items.reduce((s, i) => s + i.qty, 0),
      subtotal,
      biayaAdmin,
      total,
      qtyDi: (id) => items.find((i) => i.produk.id === id)?.qty ?? 0,
      tambah,
      ubahQty,
      hapus,
      kosongkan,
      sinkronkan,
    };
  }, [items, tambah, ubahQty, hapus, kosongkan, sinkronkan]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart harus dipakai di dalam CartProvider');
  return ctx;
}
