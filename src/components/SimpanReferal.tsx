import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

export const KUNCI_REF = 'starjastip_ref';

/**
 * Simpan kode dari link referal, mis. https://.../?ref=DISKONOBI
 * Kode dipasang otomatis di halaman checkout (tetap divalidasi database).
 */
export default function SimpanReferal() {
  const { search } = useLocation();
  useEffect(() => {
    const ref = new URLSearchParams(search).get('ref');
    const bersih = ref?.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);
    if (bersih) localStorage.setItem(KUNCI_REF, bersih);
  }, [search]);
  return null;
}
