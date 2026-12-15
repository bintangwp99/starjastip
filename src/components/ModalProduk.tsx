import { useEffect, type ReactNode } from 'react';
import { formatAed, formatRupiah, hitungHargaJual } from '../lib/harga';
import type { Produk } from '../lib/types';
import GambarProduk from './GambarProduk';
import { BadgeLabel } from './ProductCard';

/**
 * Deskripsi parfum "inspired by" dipisah jadi 2 bagian:
 * karakter aroma (ditonjolkan) dan catatan keaslian/ukuran (kotak info kecil).
 */
function pisahDeskripsi(p: Produk): { utama: string; catatan: string | null } {
  const d = (p.deskripsi ?? '').trim();
  const i = d.indexOf('Parfum "inspired by"');
  if (p.kategori === 'Parfum' && i > 0) return { utama: d.slice(0, i).trim(), catatan: d.slice(i).trim() };
  return { utama: d, catatan: null };
}

/** Pop-up detail produk: foto besar, harga, keterangan lengkap, dan tombol aksi. */
export default function ModalProduk({
  produk,
  judul,
  pilihan,
  onTutup,
  aksi,
}: {
  produk: Produk | null;
  /** Nama tampilan (untuk produk berpilihan: nama tanpa ukuran). */
  judul?: string;
  /** Tombol pilihan ukuran/varian (opsional). */
  pilihan?: ReactNode;
  onTutup: () => void;
  aksi: ReactNode;
}) {
  const buka = produk !== null;
  useEffect(() => {
    if (!buka) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onTutup();
    window.addEventListener('keydown', esc);
    const lama = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', esc);
      document.body.style.overflow = lama;
    };
  }, [buka, onTutup]);

  if (!produk) return null;
  const { utama, catatan } = pisahDeskripsi(produk);
  const parfum = produk.kategori === 'Parfum';

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center bg-black/50 p-3 sm:items-center"
      onClick={onTutup}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="judul-produk"
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative">
          <div className="aspect-[4/3] overflow-hidden sm:aspect-[16/10]">
            <GambarProduk
              url={produk.gambar_url}
              kategori={produk.kategori}
              alt={produk.nama}
              className="h-full w-full"
            />
          </div>
          {produk.label && (
            <div className="absolute left-3 top-3">
              <BadgeLabel label={produk.label} />
            </div>
          )}
          <button
            onClick={onTutup}
            aria-label="Tutup"
            className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-2xl leading-none text-gray-600 shadow hover:text-gray-900"
          >
            ×
          </button>
        </div>

        <div className="overflow-y-auto p-5">
          <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-emas-dark">{produk.kategori}</p>
          <h2 id="judul-produk" className="mt-1 text-lg font-bold leading-snug text-teks">
            {judul ?? produk.nama}
          </h2>
          {pilihan && <div className="mt-3">{pilihan}</div>}
          <p className="mt-2 text-2xl font-extrabold text-navy">{formatRupiah(hitungHargaJual(produk.harga_aed))}</p>
          <p className="text-xs text-gray-500">Harga asli {formatAed(produk.harga_aed)} · sudah termasuk jasa titip</p>

          {utama ? (
            <div className="mt-4">
              <p className="text-sm font-bold text-navy">{parfum ? '🌸 Karakter aroma' : '📝 Keterangan'}</p>
              <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-gray-700">{utama}</p>
            </div>
          ) : (
            <p className="mt-4 text-sm text-gray-500">Belum ada keterangan untuk produk ini.</p>
          )}

          {catatan && (
            <p className="mt-4 rounded-xl bg-amber-50 p-3 text-xs leading-relaxed text-amber-900 ring-1 ring-amber-200">
              ℹ️ {catatan}
            </p>
          )}
        </div>

        <div className="border-t p-4">{aksi}</div>
      </div>
    </div>
  );
}
