import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import GambarProduk from '../../components/GambarProduk';
import { KotakError, Spinner } from '../../components/Umum';
import { PRICING } from '../../config/pricing';
import { KATEGORI } from '../../config/toko';
import { useToast } from '../../context/ToastContext';
import { normalisasiProduk } from '../../hooks/useProduk';
import { hapusFoto, kompresGambar, unggahFoto } from '../../lib/foto';
import { formatRupiah, hitungHarga } from '../../lib/harga';
import { pesanError, supabase } from '../../lib/supabase';
import type { Produk } from '../../lib/types';

interface Form {
  nama: string;
  kategori: string;
  deskripsi: string;
  harga_aed: string;
  berat_kg: string;
  stok: string;
  label: string;
  aktif: boolean;
}

const KOSONG: Form = {
  nama: '',
  kategori: 'Kurma',
  deskripsi: '',
  harga_aed: '',
  berat_kg: '0.5',
  stok: '99',
  label: '',
  aktif: true,
};

function validasi(f: Form) {
  const e: Partial<Record<keyof Form, string>> = {};
  if (!f.nama.trim()) e.nama = 'Nama wajib diisi';
  if (!(Number(f.harga_aed) > 0)) e.harga_aed = 'Harga AED harus lebih dari 0';
  if (!(Number(f.berat_kg) > 0)) e.berat_kg = 'Berat harus lebih dari 0';
  if (f.stok === '' || !Number.isInteger(Number(f.stok)) || Number(f.stok) < 0) e.stok = 'Stok minimal 0 (bilangan bulat)';
  return e;
}

/** Form tambah & edit produk. */
export default function FormProduk() {
  const { id } = useParams();
  const modeEdit = id !== undefined && id !== 'baru';
  const nav = useNavigate();
  const toast = useToast();
  const inputFoto = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState<Form>(KOSONG);
  const [asli, setAsli] = useState<Produk | null>(null);
  const [error, setError] = useState<Partial<Record<keyof Form, string>>>({});
  const [memuat, setMemuat] = useState(modeEdit);
  const [errorMuat, setErrorMuat] = useState<string | null>(null);
  const [menyimpan, setMenyimpan] = useState(false);

  // Foto: blob baru (belum diunggah) + URL pratinjau; atau penanda hapus foto lama.
  const [fotoBaru, setFotoBaru] = useState<Blob | null>(null);
  const [pratinjau, setPratinjau] = useState<string | null>(null);
  const [hapusFotoLama, setHapusFotoLama] = useState(false);
  const [mengompres, setMengompres] = useState(false);

  useEffect(() => {
    if (!modeEdit) return;
    supabase
      .from('produk')
      .select('*')
      .eq('id', Number(id))
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) setErrorMuat(pesanError(error));
        else if (!data) setErrorMuat('Produk tidak ditemukan.');
        else {
          const p = normalisasiProduk(data as Produk);
          setAsli(p);
          setForm({
            nama: p.nama,
            kategori: p.kategori,
            deskripsi: p.deskripsi ?? '',
            harga_aed: String(p.harga_aed),
            berat_kg: String(p.berat_kg),
            stok: String(p.stok),
            label: p.label ?? '',
            aktif: p.aktif,
          });
        }
        setMemuat(false);
      });
  }, [id, modeEdit]);

  useEffect(() => {
    return () => {
      if (pratinjau) URL.revokeObjectURL(pratinjau);
    };
  }, [pratinjau]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    if (error[k]) setError((e) => ({ ...e, [k]: undefined }));
  };

  async function pilihFoto(file: File | undefined) {
    if (!file) return;
    setMengompres(true);
    try {
      const blob = await kompresGambar(file);
      setFotoBaru(blob);
      setPratinjau(URL.createObjectURL(blob));
      setHapusFotoLama(false);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setMengompres(false);
      if (inputFoto.current) inputFoto.current.value = '';
    }
  }

  async function simpan(ev: FormEvent) {
    ev.preventDefault();
    const e = validasi(form);
    setError(e);
    if (Object.keys(e).length) return toast('Periksa kembali isian form', 'error');

    setMenyimpan(true);
    let urlBaru: string | null = null;
    try {
      if (fotoBaru) urlBaru = await unggahFoto(fotoBaru);
      const fotoLama = asli?.gambar_url ?? null;
      const gambar_url = urlBaru ?? (hapusFotoLama ? null : fotoLama);

      const data = {
        nama: form.nama.trim(),
        kategori: form.kategori,
        deskripsi: form.deskripsi.trim() || null,
        harga_aed: Number(form.harga_aed),
        berat_kg: Number(form.berat_kg),
        stok: Number(form.stok),
        label: form.label.trim().toUpperCase() || null,
        aktif: form.aktif,
        gambar_url,
      };

      const { error } = modeEdit
        ? await supabase.from('produk').update(data).eq('id', Number(id))
        : await supabase.from('produk').insert(data);
      if (error) throw error;

      // Foto lama dihapus dari Storage jika diganti / dihapus.
      if (fotoLama && fotoLama !== gambar_url) await hapusFoto(fotoLama);

      toast('Produk berhasil disimpan');
      nav('/admin/produk');
    } catch (err) {
      if (urlBaru) await hapusFoto(urlBaru); // bersihkan foto yatim
      toast(pesanError(err), 'error');
      setMenyimpan(false);
    }
  }

  if (memuat) return <Spinner />;
  if (errorMuat) return <KotakError pesan={errorMuat} />;

  // Pratinjau harga live (rumus sama dengan katalog & database)
  const aed = Number(form.harga_aed);
  const harga = aed > 0 ? hitungHarga(aed) : null;
  const fotoTampil = pratinjau ?? (hapusFotoLama ? null : asli?.gambar_url ?? null);
  const cls = (k: keyof Form) => `input ${error[k] ? 'border-red-500' : ''}`;

  return (
    <div className="max-w-4xl">
      <Link to="/admin/produk" className="text-sm text-navy hover:underline">
        ← Kembali ke daftar produk
      </Link>
      <h1 className="mt-2 text-2xl font-bold">{modeEdit ? 'Edit Produk' : 'Tambah Produk'}</h1>

      <form onSubmit={simpan} noValidate className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="kartu space-y-4 p-5 lg:col-span-2">
          <div>
            <label className="label">Nama produk *</label>
            <input className={cls('nama')} value={form.nama} onChange={(e) => set('nama', e.target.value)} maxLength={150} />
            {error.nama && <p className="mt-1 text-sm text-red-600">{error.nama}</p>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Kategori *</label>
              <select className="input" value={form.kategori} onChange={(e) => set('kategori', e.target.value)}>
                {KATEGORI.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Label (opsional)</label>
              <input
                className="input"
                list="saran-label"
                placeholder="BEST SELLER / BARU"
                value={form.label}
                onChange={(e) => set('label', e.target.value)}
                maxLength={20}
              />
              <datalist id="saran-label">
                <option value="BEST SELLER" />
                <option value="BARU" />
                <option value="PROMO" />
                <option value="TERBATAS" />
              </datalist>
            </div>
          </div>
          <div>
            <label className="label">Deskripsi</label>
            <textarea className="input" rows={3} value={form.deskripsi} onChange={(e) => set('deskripsi', e.target.value)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="label">Harga (AED) *</label>
              <input
                className={cls('harga_aed')}
                type="number"
                step="0.01"
                min="0"
                inputMode="decimal"
                value={form.harga_aed}
                onChange={(e) => set('harga_aed', e.target.value)}
              />
              {error.harga_aed && <p className="mt-1 text-sm text-red-600">{error.harga_aed}</p>}
            </div>
            <div>
              <label className="label">Berat (kg) *</label>
              <input
                className={cls('berat_kg')}
                type="number"
                step="0.01"
                min="0"
                inputMode="decimal"
                value={form.berat_kg}
                onChange={(e) => set('berat_kg', e.target.value)}
              />
              {error.berat_kg && <p className="mt-1 text-sm text-red-600">{error.berat_kg}</p>}
            </div>
            <div>
              <label className="label">Stok *</label>
              <input
                className={cls('stok')}
                type="number"
                step="1"
                min="0"
                inputMode="numeric"
                value={form.stok}
                onChange={(e) => set('stok', e.target.value)}
              />
              {error.stok && <p className="mt-1 text-sm text-red-600">{error.stok}</p>}
            </div>
          </div>

          {/* Pratinjau harga live */}
          <div className="rounded-xl bg-navy-light p-4">
            <p className="text-xs font-semibold uppercase text-navy">Harga yang dilihat pembeli</p>
            {harga ? (
              <>
                <p className="mt-1 text-2xl font-bold text-navy">{formatRupiah(harga.hargaJual)}</p>
                <p className="mt-1 text-xs text-gray-600">
                  Modal {formatRupiah(harga.hargaModalIdr)} (AED {aed} × {PRICING.KURS_AED_KE_IDR.toLocaleString('id-ID')}) + fee
                  jastip {formatRupiah(harga.feeJastip)}, dibulatkan ke atas Rp{PRICING.PEMBULATAN.toLocaleString('id-ID')}
                </p>
                <Link to="/admin/harga" className="mt-1 inline-block text-xs font-semibold text-navy hover:underline">
                  🧮 Lihat cara hitung lengkap →
                </Link>
              </>
            ) : (
              <p className="mt-1 text-sm text-gray-500">Isi harga AED untuk melihat harga jual.</p>
            )}
            {modeEdit && (
              <p className="mt-2 text-xs text-gray-500">Perubahan harga tidak memengaruhi pesanan lama.</p>
            )}
          </div>

          <label className="flex cursor-pointer items-center gap-3">
            <input type="checkbox" className="h-5 w-5 accent-navy" checked={form.aktif} onChange={(e) => set('aktif', e.target.checked)} />
            <span className="font-medium">Aktif (tampil di katalog)</span>
          </label>
        </div>

        <aside className="space-y-4">
          <div className="kartu p-5">
            <p className="label">Foto produk</p>
            <GambarProduk
              url={fotoTampil}
              kategori={form.kategori}
              alt="Pratinjau foto"
              className="aspect-square w-full rounded-xl"
            />
            <input
              ref={inputFoto}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => pilihFoto(e.target.files?.[0])}
            />
            <div className="mt-3 flex flex-col gap-2">
              <button type="button" className="btn-halus" onClick={() => inputFoto.current?.click()} disabled={mengompres}>
                {mengompres ? 'Mengompres...' : fotoTampil ? '📷 Ganti foto' : '📷 Pilih foto'}
              </button>
              {fotoTampil && (
                <button
                  type="button"
                  className="text-sm text-red-600 hover:underline"
                  onClick={() => {
                    setFotoBaru(null);
                    setPratinjau(null);
                    setHapusFotoLama(true);
                  }}
                >
                  Hapus foto
                </button>
              )}
            </div>
            <p className="mt-2 text-xs text-gray-500">JPG/PNG/WEBP. Otomatis dikompres ke lebar maks 1000 px (≤ 2 MB).</p>
          </div>

          <button type="submit" className="btn-utama w-full text-base" disabled={menyimpan || mengompres}>
            {menyimpan ? 'Menyimpan...' : 'Simpan Produk'}
          </button>
        </aside>
      </form>
    </div>
  );
}
