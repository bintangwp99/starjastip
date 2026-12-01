import { useEffect, useState } from 'react';
import { PO_TUTUP } from '../config/toko';

/** Status PO batch berdasarkan PO_TUTUP (WIB). Diperbarui otomatis tiap `intervalMs`. */
export function usePoStatus(intervalMs = 30_000) {
  const [sekarang, setSekarang] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setSekarang(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);

  const sisaMs = Math.max(0, PO_TUTUP.getTime() - sekarang);
  return {
    tutup: sisaMs === 0,
    sisaMs,
    hari: Math.floor(sisaMs / 86_400_000),
    jam: Math.floor((sisaMs % 86_400_000) / 3_600_000),
    menit: Math.floor((sisaMs % 3_600_000) / 60_000),
    detik: Math.floor((sisaMs % 60_000) / 1000),
  };
}
