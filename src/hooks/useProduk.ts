import { useEffect, useState } from 'react';
import { pesanError, supabase } from '../lib/supabase';
import type { Produk } from '../lib/types';

/** Ambil produk aktif untuk katalog publik. */
export function useProdukAktif() {
  const [produk, setProduk] = useState<Produk[]>([]);
  const [memuat, setMemuat] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [kunci, setKunci] = useState(0);

  useEffect(() => {
    let batal = false;
    setMemuat(true);
    setError(null);
    supabase
      .from('produk')
      .select('*')
      .eq('aktif', true)
      .order('kategori')
      .order('id')
      .then(({ data, error }) => {
        if (batal) return;
        if (error) setError(pesanError(error));
        else setProduk((data ?? []).map(normalisasiProduk));
        setMemuat(false);
      });
    return () => {
      batal = true;
    };
  }, [kunci]);

  return { produk, memuat, error, muatUlang: () => setKunci((k) => k + 1) };
}

/** Supabase mengembalikan numeric sebagai string/number — samakan jadi number. */
export function normalisasiProduk(p: Produk): Produk {
  return { ...p, harga_aed: Number(p.harga_aed), berat_kg: Number(p.berat_kg), stok: Number(p.stok) };
}
