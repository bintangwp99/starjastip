import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import ProductCard from '../components/ProductCard';
import { HeaderHalaman, KotakError, Kosong, Spinner } from '../components/Umum';
import { EMOJI_KATEGORI, KATEGORI } from '../config/toko';
import { usePoStatus } from '../hooks/usePoStatus';
import { useProdukAktif } from '../hooks/useProduk';
import type { Produk } from '../lib/types';
import { cn } from '../lib/util';

export default function Katalog() {
  const { produk, memuat, error, muatUlang } = useProdukAktif();
  const { tutup } = usePoStatus();
  const [params, setParams] = useSearchParams();
  const awal = params.get('kategori');
  const [kategori, setKategoriState] = useState<string>(awal && (KATEGORI as readonly string[]).includes(awal) ? awal : 'Semua');
  const [cari, setCari] = useState('');

  const setKategori = (k: string) => {
    setKategoriState(k);
    setParams(k === 'Semua' ? {} : { kategori: k }, { replace: true });
  };

  const hasil = useMemo(() => {
    const q = cari.trim().toLowerCase();
    return produk.filter(
      (p) =>
        (kategori === 'Semua' || p.kategori === kategori) &&
        (!q || p.nama.toLowerCase().includes(q) || (p.deskripsi ?? '').toLowerCase().includes(q)),
    );
  }, [produk, kategori, cari]);

  // Produk satu grup (mis. parfum 30 ml & 50 ml) digabung jadi 1 kartu, urut dari termurah.
  const kartu = useMemo(() => {
    const peta = new Map<string, Produk[]>();
    const urutan: Produk[][] = [];
    for (const p of hasil) {
      const k = p.grup ? `g:${p.grup}` : `id:${p.id}`;
      let isi = peta.get(k);
      if (!isi) {
        isi = [];
        peta.set(k, isi);
        urutan.push(isi);
      }
      isi.push(p);
    }
    for (const isi of urutan) isi.sort((a, b) => a.harga_aed - b.harga_aed);
    return urutan;
  }, [hasil]);

  return (
    <>
      <HeaderHalaman judul="Katalog Oleh-Oleh" sub="Harga sudah termasuk jasa titip · tanpa ongkir internasional">
        <div className="relative mt-6 max-w-xl">
          <svg viewBox="0 0 20 20" className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" fill="currentColor" aria-hidden>
            <path fillRule="evenodd" d="M9 3.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM2 9a7 7 0 1112.45 4.39l3.08 3.08a.75.75 0 11-1.06 1.06l-3.08-3.08A7 7 0 012 9z" clipRule="evenodd" />
          </svg>
          <input
            type="search"
            className="input h-12 border-0 pl-12 text-teks shadow-lg"
            placeholder="Cari produk, mis. kurma, kunafa, parfum..."
            value={cari}
            onChange={(e) => setCari(e.target.value)}
          />
        </div>
      </HeaderHalaman>

      <div className="sticky top-[92px] z-30 border-b border-navy/5 bg-krem/90 backdrop-blur-md">
        <div className="wadah scrollbar-none flex gap-2 overflow-x-auto py-3">
          {['Semua', ...KATEGORI].map((k) => (
            <button
              key={k}
              onClick={() => setKategori(k)}
              className={cn(
                'flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-sm font-semibold transition',
                kategori === k
                  ? 'bg-navy text-white shadow-md shadow-navy/25'
                  : 'bg-white text-gray-600 ring-1 ring-navy/10 hover:text-navy hover:ring-emas',
              )}
            >
              {k !== 'Semua' && <span>{EMOJI_KATEGORI[k]}</span>}
              {k}
            </button>
          ))}
        </div>
      </div>

      <div className="wadah py-8">
        {tutup && (
          <div className="mb-6 rounded-2xl bg-red-50 p-4 text-center text-sm font-semibold text-red-700 ring-1 ring-red-200">
            PO batch ini sudah ditutup. Nantikan batch berikutnya!
          </div>
        )}

        {memuat ? (
          <Spinner teks="Memuat katalog..." />
        ) : error ? (
          <KotakError pesan={error} onUlang={muatUlang} />
        ) : hasil.length === 0 ? (
          <Kosong ikon="🔎" judul="Produk tidak ditemukan">
            Coba kata kunci lain atau pilih kategori "Semua".
          </Kosong>
        ) : (
          <>
            <p className="mb-4 text-sm text-gray-500">
              Menampilkan <b className="text-navy">{kartu.length}</b> produk
              {kategori !== 'Semua' && (
                <>
                  {' '}
                  di kategori <b className="text-navy">{kategori}</b>
                </>
              )}
            </p>
            <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
              {kartu.map((isi) => (
                <ProductCard key={isi[0].id} pilihan={isi} poTutup={tutup} />
              ))}
            </div>
          </>
        )}
      </div>
    </>
  );
}
