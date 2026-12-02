import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useToast } from '../../../context/ToastContext';
import { panggilFungsi } from '../../../lib/fungsi';
import { pesanError, supabase } from '../../../lib/supabase';
import type { Produk, RisetTren } from '../../../lib/types';
import { formatTanggal } from '../../../lib/util';

const tglIndo = (t: string) =>
  new Date(`${t}T00:00:00+07:00`).toLocaleDateString('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

const WARNA_FORMAT: Record<string, string> = {
  edukasi: 'bg-blue-100 text-blue-800',
  jualan: 'bg-green-100 text-green-800',
  urgensi: 'bg-red-100 text-red-800',
  kenalan: 'bg-purple-100 text-purple-800',
  interaktif: 'bg-amber-100 text-amber-800',
};

/** PUTRI — Riset Tren: momen kalender + data penjualan → ide konten untuk Bima. */
export default function PanelRiset({
  produkMap,
  onSibuk,
  onArahan,
}: {
  produkMap: Map<number, Produk>;
  onSibuk: (sibuk: boolean) => void;
  onArahan: (teks: string) => void;
}) {
  const toast = useToast();
  const [catatan, setCatatan] = useState('');
  const [proses, setProses] = useState(false);
  const [daftar, setDaftar] = useState<RisetTren[]>([]);
  const [riset, setRiset] = useState<RisetTren | null>(null);

  const muat = useCallback(async () => {
    const { data, error } = await supabase.from('riset_tren').select('*').order('dibuat_pada', { ascending: false }).limit(10);
    if (error)
      return toast(
        /riset_tren/.test(error.message) ? 'Tabel riset belum ada — jalankan ulang supabase/kantor-ai.sql' : pesanError(error),
        'error',
      );
    setDaftar(data as RisetTren[]);
    setRiset((r) => r ?? (data as RisetTren[])[0] ?? null);
  }, [toast]);

  useEffect(() => {
    muat();
  }, [muat]);

  async function mulai(e: FormEvent) {
    e.preventDefault();
    setProses(true);
    onSibuk(true);
    const { data, error } = await panggilFungsi<{ riset: RisetTren }>('kantor-ai', { aksi: 'riset', catatan });
    setProses(false);
    onSibuk(false);
    if (error || !data) return toast(error ?? 'Putri gagal menyusun riset', 'error');
    setRiset(data.riset);
    setDaftar((d) => [data.riset, ...d].slice(0, 10));
    toast('Riset Putri siap 🔎');
  }

  async function hapus(id: number) {
    const { error } = await supabase.from('riset_tren').delete().eq('id', id);
    if (error) return toast(pesanError(error), 'error');
    setDaftar((d) => d.filter((x) => x.id !== id));
    if (riset?.id === id) setRiset(null);
  }

  const namaProduk = (ids: number[]) =>
    ids
      .map((id) => produkMap.get(id)?.nama)
      .filter(Boolean)
      .join(', ');
  const h = riset?.hasil;

  return (
    <div className="space-y-6">
      <form onSubmit={mulai} className="kartu space-y-3 p-5">
        <h2 className="text-lg font-bold">🔎 Minta Putri riset peluang</h2>
        <p className="text-xs text-gray-500">
          Putri membaca kalender momen 45 hari ke depan (12.12, Natal, gajian, Ramadan, tutup PO, dll.) dan data penjualan toko. Putri{' '}
          <b>tidak</b> bisa membuka internet — kalau Anda melihat sesuatu yang lagi ramai di TikTok/IG, tulis di bawah.
        </p>
        <textarea
          className="input"
          rows={3}
          maxLength={1000}
          placeholder="Opsional, mis. lagi rame coklat dubai versi mini, banyak yang cari hampers natal kantor..."
          value={catatan}
          onChange={(e) => setCatatan(e.target.value)}
        />
        <button className="btn-utama" disabled={proses}>
          {proses ? 'Putri sedang riset...' : 'Mulai riset'}
        </button>
      </form>

      {h && riset && (
        <section className="kartu space-y-5 p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-bold">Hasil riset</h2>
            <span className="text-xs text-gray-500">dibuat {formatTanggal(riset.dibuat_pada)}</span>
          </div>
          {h.ringkasan && <p className="text-sm">{h.ringkasan}</p>}

          {h.momen.length > 0 && (
            <div>
              <h3 className="mb-2 font-bold">📅 Momen & sudut jualan</h3>
              <ol className="space-y-2 border-l-2 border-emas pl-4">
                {h.momen.map((m) => (
                  <li key={m.tanggal + m.nama} className="text-sm">
                    <p>
                      <b>{tglIndo(m.tanggal)}</b> · {m.nama}
                      {m.mulai_promosi && <span className="ml-2 text-xs text-gray-500">(mulai promosi {tglIndo(m.mulai_promosi)})</span>}
                    </p>
                    <p className="text-gray-600">{m.sudut}</p>
                    {m.produk_ids.length > 0 && <p className="text-xs text-navy">Produk: {namaProduk(m.produk_ids)}</p>}
                  </li>
                ))}
              </ol>
            </div>
          )}

          {h.ide.length > 0 && (
            <div>
              <h3 className="mb-2 font-bold">💡 Ide konten</h3>
              <div className="grid gap-3 md:grid-cols-2">
                {h.ide.map((i) => (
                  <div key={i.judul} className="rounded-lg border p-3 text-sm">
                    <span className={`rounded px-1.5 py-0.5 text-[11px] font-bold uppercase ${WARNA_FORMAT[i.format] ?? 'bg-gray-100'}`}>
                      {i.format}
                    </span>
                    <p className="mt-1 font-semibold">{i.judul}</p>
                    <p className="text-gray-600">{i.alasan}</p>
                    {i.produk_ids.length > 0 && <p className="mt-1 text-xs text-navy">{namaProduk(i.produk_ids)}</p>}
                    <button
                      className="mt-2 text-xs font-semibold text-navy hover:underline"
                      onClick={() =>
                        onArahan(
                          `Buat konten: ${i.judul}. ${i.alasan}${i.produk_ids.length ? ` Produk: ${namaProduk(i.produk_ids)}.` : ''}`,
                        )
                      }
                    >
                      Pakai ide ini di rapat Bima →
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {h.arahan_bima && (
            <div className="flex flex-wrap items-center gap-3 rounded-lg bg-navy-soft p-3 text-sm">
              <p className="min-w-[200px] flex-1">
                <b>Arahan untuk Bima:</b> {h.arahan_bima}
              </p>
              <button className="btn-emas" onClick={() => onArahan(h.arahan_bima)}>
                Kirim ke Bima →
              </button>
            </div>
          )}
          <p className="text-xs text-gray-400">Tanggal hari besar Islam adalah perkiraan — ikuti pengumuman resmi pemerintah.</p>
        </section>
      )}

      {daftar.length > 1 && (
        <section className="kartu p-5">
          <h3 className="mb-2 font-bold">Riset sebelumnya</h3>
          <ul className="divide-y text-sm">
            {daftar.map((r) => (
              <li key={r.id} className="flex items-center gap-3 py-2">
                <button
                  className={`flex-1 truncate text-left hover:text-navy ${riset?.id === r.id ? 'font-semibold' : ''}`}
                  onClick={() => setRiset(r)}
                >
                  {formatTanggal(r.dibuat_pada)} · {r.hasil.ide.length} ide{r.catatan ? ` · "${r.catatan}"` : ''}
                </button>
                <button className="text-xs text-red-600 hover:underline" onClick={() => hapus(r.id)}>
                  Hapus
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
