import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import GambarProduk from '../../components/GambarProduk';
import Modal from '../../components/Modal';
import { BadgeLabel } from '../../components/ProductCard';
import { KotakError, Spinner } from '../../components/Umum';
import { KATEGORI } from '../../config/toko';
import { useToast } from '../../context/ToastContext';
import { normalisasiProduk } from '../../hooks/useProduk';
import { hapusFoto } from '../../lib/foto';
import { formatAed, formatRupiah, hitungHargaJual } from '../../lib/harga';
import { pesanError, supabase } from '../../lib/supabase';
import type { Produk } from '../../lib/types';

type Urutan = 'terbaru' | 'nama' | 'harga' | 'stok';

function TandaStok({ stok }: { stok: number }) {
  if (stok === 0) return <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">Habis</span>;
  if (stok <= 5)
    return <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">Stok menipis</span>;
  return null;
}

/** Input stok untuk edit cepat — simpan saat Enter atau keluar dari kolom. */
function InputStok({ produk, onSimpan }: { produk: Produk; onSimpan: (stok: number) => Promise<void> }) {
  const [nilai, setNilai] = useState(String(produk.stok));
  useEffect(() => {
    setNilai(String(produk.stok));
  }, [produk.stok]);
  const simpan = () => {
    const n = Number(nilai);
    if (!Number.isInteger(n) || n < 0) return setNilai(String(produk.stok));
    if (n !== produk.stok) onSimpan(n);
  };
  return (
    <input
      type="number"
      min={0}
      inputMode="numeric"
      className="w-20 rounded-lg border border-gray-300 px-2 py-1.5 text-right focus:border-navy focus:outline-none"
      value={nilai}
      onChange={(e) => setNilai(e.target.value)}
      onBlur={simpan}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      aria-label={`Stok ${produk.nama}`}
    />
  );
}

function SakelarAktif({ aktif, onUbah }: { aktif: boolean; onUbah: () => void }) {
  return (
    <button
      role="switch"
      aria-checked={aktif}
      onClick={onUbah}
      className={`relative h-6 w-11 rounded-full transition ${aktif ? 'bg-navy' : 'bg-gray-300'}`}
      title={aktif ? 'Aktif — klik untuk nonaktifkan' : 'Nonaktif — klik untuk aktifkan'}
    >
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${aktif ? 'left-[22px]' : 'left-0.5'}`} />
    </button>
  );
}

export default function DaftarProduk() {
  const toast = useToast();
  const [produk, setProduk] = useState<Produk[]>([]);
  const [memuat, setMemuat] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cari, setCari] = useState('');
  const [kategori, setKategori] = useState('semua');
  const [status, setStatus] = useState<'semua' | 'aktif' | 'nonaktif'>('semua');
  const [urutan, setUrutan] = useState<Urutan>('terbaru');
  const [kunci, setKunci] = useState(0);

  // Dialog hapus
  const [target, setTarget] = useState<Produk | null>(null);
  const [pernahDipesan, setPernahDipesan] = useState(0);
  const [menghapus, setMenghapus] = useState(false);

  useEffect(() => {
    setMemuat(true);
    supabase
      .from('produk')
      .select('*')
      .order('dibuat_pada', { ascending: false })
      .order('id', { ascending: false })
      .then(({ data, error }) => {
        if (error) setError(pesanError(error));
        else {
          setError(null);
          setProduk((data as Produk[]).map(normalisasiProduk));
        }
        setMemuat(false);
      });
  }, [kunci]);

  const hasil = useMemo(() => {
    const q = cari.trim().toLowerCase();
    const list = produk.filter(
      (p) =>
        (!q || p.nama.toLowerCase().includes(q)) &&
        (kategori === 'semua' || p.kategori === kategori) &&
        (status === 'semua' || (status === 'aktif' ? p.aktif : !p.aktif)),
    );
    const sorter: Record<Urutan, (a: Produk, b: Produk) => number> = {
      terbaru: (a, b) => b.dibuat_pada.localeCompare(a.dibuat_pada) || b.id - a.id,
      nama: (a, b) => a.nama.localeCompare(b.nama),
      harga: (a, b) => a.harga_aed - b.harga_aed,
      stok: (a, b) => a.stok - b.stok,
    };
    return [...list].sort(sorter[urutan]);
  }, [produk, cari, kategori, status, urutan]);

  async function perbarui(p: Produk, ubah: Partial<Produk>, pesanSukses: string) {
    const lama = produk;
    setProduk((list) => list.map((x) => (x.id === p.id ? { ...x, ...ubah } : x))); // optimis
    const { error } = await supabase.from('produk').update(ubah).eq('id', p.id);
    if (error) {
      setProduk(lama);
      toast(pesanError(error), 'error');
    } else toast(pesanSukses);
  }

  async function bukaHapus(p: Produk) {
    setTarget(p);
    setPernahDipesan(0);
    const { count } = await supabase.from('item_pesanan').select('id', { count: 'exact', head: true }).eq('produk_id', p.id);
    setPernahDipesan(count ?? 0);
  }

  async function hapus() {
    if (!target) return;
    setMenghapus(true);
    const { error } = await supabase.from('produk').delete().eq('id', target.id);
    if (error) {
      setMenghapus(false);
      return toast(pesanError(error), 'error');
    }
    await hapusFoto(target.gambar_url);
    setProduk((list) => list.filter((x) => x.id !== target.id));
    setMenghapus(false);
    setTarget(null);
    toast('Produk berhasil dihapus');
  }

  async function nonaktifkanSaja() {
    if (!target) return;
    const p = target;
    setTarget(null);
    await perbarui(p, { aktif: false }, `${p.nama} dinonaktifkan`);
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Produk</h1>
        <Link to="/admin/produk/baru" className="btn-utama">
          + Tambah Produk
        </Link>
      </div>

      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <input className="input" type="search" placeholder="Cari nama produk..." value={cari} onChange={(e) => setCari(e.target.value)} />
        <select className="input" value={kategori} onChange={(e) => setKategori(e.target.value)}>
          <option value="semua">Semua kategori</option>
          {KATEGORI.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <select className="input" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
          <option value="semua">Semua status</option>
          <option value="aktif">Aktif</option>
          <option value="nonaktif">Nonaktif</option>
        </select>
        <select className="input" value={urutan} onChange={(e) => setUrutan(e.target.value as Urutan)}>
          <option value="terbaru">Urutkan: Terbaru</option>
          <option value="nama">Urutkan: Nama (A–Z)</option>
          <option value="harga">Urutkan: Harga (termurah)</option>
          <option value="stok">Urutkan: Stok (tersedikit)</option>
        </select>
      </div>

      {memuat ? (
        <Spinner />
      ) : error ? (
        <KotakError pesan={error} onUlang={() => setKunci((k) => k + 1)} />
      ) : hasil.length === 0 ? (
        <p className="py-12 text-center text-gray-500">Tidak ada produk.</p>
      ) : (
        <div className="kartu overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
              <tr>
                <th className="px-3 py-2">Produk</th>
                <th className="px-3 py-2">Kategori</th>
                <th className="px-3 py-2 text-right">Harga AED</th>
                <th className="px-3 py-2 text-right">Harga jual</th>
                <th className="px-3 py-2">Stok</th>
                <th className="px-3 py-2">Aktif</th>
                <th className="px-3 py-2 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {hasil.map((p) => (
                <tr key={p.id} className={p.aktif ? '' : 'bg-gray-50 text-gray-500'}>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-3">
                      <GambarProduk url={p.gambar_url} kategori={p.kategori} alt={p.nama} className="h-12 w-12 shrink-0 rounded-lg" kecil />
                      <div>
                        <Link to={`/admin/produk/${p.id}`} className="font-semibold hover:text-navy hover:underline">
                          {p.nama}
                        </Link>
                        {p.label && (
                          <div className="mt-0.5">
                            <BadgeLabel label={p.label} />
                          </div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2">{p.kategori}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">{formatAed(p.harga_aed)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right font-semibold text-navy">
                    {formatRupiah(hitungHargaJual(p.harga_aed))}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      <InputStok produk={p} onSimpan={(stok) => perbarui(p, { stok }, `Stok ${p.nama} diperbarui`)} />
                      <TandaStok stok={p.stok} />
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <SakelarAktif
                      aktif={p.aktif}
                      onUbah={() => perbarui(p, { aktif: !p.aktif }, `${p.nama} ${p.aktif ? 'dinonaktifkan' : 'diaktifkan'}`)}
                    />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    <Link to={`/admin/produk/${p.id}`} className="mr-3 font-medium text-navy hover:underline">
                      Edit
                    </Link>
                    <button className="font-medium text-red-600 hover:underline" onClick={() => bukaHapus(p)}>
                      Hapus
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="border-t px-3 py-2 text-xs text-gray-500">
            {hasil.length} dari {produk.length} produk
          </p>
        </div>
      )}

      <Modal
        buka={!!target}
        judul="Hapus produk?"
        onTutup={() => !menghapus && setTarget(null)}
        aksi={
          <>
            {pernahDipesan > 0 && target?.aktif && (
              <button className="btn-garis" onClick={nonaktifkanSaja} disabled={menghapus}>
                Nonaktifkan saja
              </button>
            )}
            <button className="btn-bahaya" onClick={hapus} disabled={menghapus}>
              {menghapus ? 'Menghapus...' : 'Hapus permanen'}
            </button>
          </>
        }
      >
        <p>
          Yakin hapus <em className="font-semibold">{target?.nama}</em>? Tindakan ini tidak bisa dibatalkan.
        </p>
        {pernahDipesan > 0 && (
          <p className="mt-3 rounded-lg bg-amber-50 p-3 text-amber-900">
            Produk ini sudah pernah dipesan di <b>{pernahDipesan}</b> item pesanan. Disarankan <b>Nonaktifkan</b> saja agar
            hilang dari katalog tapi riwayat tetap rapi. (Riwayat pesanan tetap aman jika dihapus.)
          </p>
        )}
      </Modal>
    </div>
  );
}
