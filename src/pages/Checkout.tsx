import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { JudulHalaman, LabelTanpaOngkir } from '../components/Umum';
import ModalSyarat from '../components/ModalSyarat';
import { METODE_BAYAR, PROVINSI, WA_ADMIN_TAMPIL } from '../config/toko';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { normalisasiProduk } from '../hooks/useProduk';
import { usePoStatus } from '../hooks/usePoStatus';
import { formatRupiah, hitungDiskonReferal, hitungHargaJual } from '../lib/harga';
import { KUNCI_REF } from '../components/SimpanReferal';
import { pesanError, supabase } from '../lib/supabase';
import type { Produk } from '../lib/types';
import { bersihkanWa, validEmail, validWa } from '../lib/util';

interface Form {
  nama: string;
  no_wa: string;
  email: string;
  alamat: string;
  kota: string;
  provinsi: string;
  kode_pos: string;
  catatan: string;
  metode_bayar: string;
  setuju: boolean;
}

const FORM_AWAL: Form = {
  nama: '',
  no_wa: '',
  email: '',
  alamat: '',
  kota: '',
  provinsi: '',
  kode_pos: '',
  catatan: '',
  metode_bayar: METODE_BAYAR,
  setuju: false,
};

function validasi(f: Form): Partial<Record<keyof Form, string>> {
  const e: Partial<Record<keyof Form, string>> = {};
  if (!f.nama.trim()) e.nama = 'Nama lengkap wajib diisi';
  if (!f.no_wa.trim()) e.no_wa = 'Nomor WhatsApp wajib diisi';
  else if (!validWa(f.no_wa)) e.no_wa = 'Format tidak valid. Awali dengan 08 atau +62, 10–14 digit';
  if (f.email.trim() && !validEmail(f.email.trim())) e.email = 'Format email tidak valid';
  if (!f.alamat.trim()) e.alamat = 'Alamat lengkap wajib diisi';
  if (!f.kota.trim()) e.kota = 'Kota/Kabupaten wajib diisi';
  if (!f.provinsi) e.provinsi = 'Pilih provinsi';
  if (!/^[0-9]{5}$/.test(f.kode_pos.trim())) e.kode_pos = 'Kode pos harus 5 digit angka';
  if (!f.setuju) e.setuju = 'Anda harus menyetujui syarat jastip';
  return e;
}

function Field({ label, error, wajib, children }: { label: string; error?: string; wajib?: boolean; children: ReactNode }) {
  return (
    <div>
      <label className="label">
        {label} {wajib && <span className="text-red-600">*</span>}
      </label>
      {children}
      {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
    </div>
  );
}

export default function Checkout() {
  const { items, subtotal, biayaAdmin, total, kosongkan, sinkronkan } = useCart();
  const { tutup } = usePoStatus();
  const toast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState<Form>(FORM_AWAL);
  const [error, setError] = useState<Partial<Record<keyof Form, string>>>({});
  const [bukaSyarat, setBukaSyarat] = useState(false);
  const [mengirim, setMengirim] = useState(false);
  const [errorKirim, setErrorKirim] = useState<string | null>(null);
  const terkirim = useRef(false);
  const [inputRef, setInputRef] = useState(() => localStorage.getItem(KUNCI_REF) ?? '');
  const [referal, setReferal] = useState<{ kode: string; diskon_persen: number } | null>(null);
  const [cekRef, setCekRef] = useState<{ memuat: boolean; error: string | null }>({ memuat: false, error: null });

  async function pakaiReferal(kode = inputRef) {
    const k = kode.trim().toUpperCase();
    if (!k) return;
    setCekRef({ memuat: true, error: null });
    const { data, error } = await supabase.rpc('cek_kode_referal', { p_kode: k });
    if (error || !data) {
      setReferal(null);
      setCekRef({ memuat: false, error: error ? pesanError(error) : 'Kode referal tidak ditemukan atau sudah tidak berlaku' });
      return;
    }
    const r = data as { kode: string; diskon_persen: number };
    setReferal({ kode: r.kode, diskon_persen: Number(r.diskon_persen) });
    setInputRef(r.kode);
    localStorage.setItem(KUNCI_REF, r.kode);
    setCekRef({ memuat: false, error: null });
  }

  function hapusReferal() {
    setReferal(null);
    setInputRef('');
    localStorage.removeItem(KUNCI_REF);
  }

  // Kode dari link ?ref= dipasang otomatis.
  useEffect(() => {
    if (inputRef) pakaiReferal(inputRef);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Segarkan harga & stok produk di keranjang dari database.
  useEffect(() => {
    const ids = items.map((i) => i.produk.id);
    if (ids.length === 0) return;
    supabase
      .from('produk')
      .select('*')
      .in('id', ids)
      .then(({ data, error }) => {
        if (!error && data) sinkronkan((data as Produk[]).map(normalisasiProduk));
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (items.length === 0 && !terkirim.current) return <Navigate to="/keranjang" replace />;

  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    if (error[k]) setError((e) => ({ ...e, [k]: undefined }));
  };

  const adaHabis = items.some((i) => i.produk.stok <= 0);
  // Tampilan saja — diskon final dihitung ulang di database.
  const diskon = referal ? hitungDiskonReferal(subtotal, referal.diskon_persen) : 0;
  const totalAkhir = total - diskon;

  async function kirim(ev: FormEvent) {
    ev.preventDefault();
    setErrorKirim(null);
    const e = validasi(form);
    setError(e);
    if (Object.keys(e).length > 0) {
      toast('Periksa kembali data yang belum benar', 'error');
      // tunggu render ulang agar penanda error sudah ada di DOM
      setTimeout(() => {
        document.querySelector('[data-error="true"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 0);
      return;
    }
    setMengirim(true);
    const noWa = bersihkanWa(form.no_wa);
    // Hanya id, qty & kode referal yang dikirim — harga & diskon dihitung ulang di database.
    const dataPesanan = {
      data_pemesan: {
        nama: form.nama.trim(),
        no_wa: noWa,
        email: form.email.trim() || null,
        alamat: form.alamat.trim(),
        kota: form.kota.trim(),
        provinsi: form.provinsi,
        kode_pos: form.kode_pos.trim(),
      },
      items: items.map((i) => ({ produk_id: i.produk.id, qty: i.qty })),
      metode_bayar: form.metode_bayar,
      catatan: form.catatan.trim() || null,
    };
    const { data, error: err } = referal
      ? await supabase.rpc('buat_pesanan_referal', { ...dataPesanan, p_kode_referal: referal.kode })
      : await supabase.rpc('buat_pesanan', dataPesanan);
    setMengirim(false);

    if (err || !data) {
      setErrorKirim(pesanError(err));
      return;
    }
    const kode = data as string;
    const wa4 = noWa.replace(/\D/g, '').slice(-4);
    sessionStorage.setItem(`starjastip_wa4_${kode}`, wa4);
    terkirim.current = true;
    localStorage.removeItem(KUNCI_REF);
    kosongkan();
    navigate(`/pesanan/${kode}`, { replace: true });
  }

  const cls = (k: keyof Form) => `input ${error[k] ? 'border-red-500' : ''}`;

  return (
    <div className="wadah py-8">
      <JudulHalaman judul="Checkout" sub="Isi data pemesan dengan benar" />
      <form onSubmit={kirim} noValidate className="grid gap-6 lg:grid-cols-3">
        <div className="kartu space-y-4 p-5 lg:col-span-2">
          <h2 className="text-xl font-bold">Data Pemesan</h2>
          <div data-error={!!error.nama}>
            <Field label="Nama lengkap" wajib error={error.nama}>
              <input className={cls('nama')} value={form.nama} onChange={(e) => set('nama', e.target.value)} autoComplete="name" maxLength={100} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div data-error={!!error.no_wa}>
              <Field label="Nomor WhatsApp" wajib error={error.no_wa}>
                <input
                  className={cls('no_wa')}
                  type="tel"
                  inputMode="tel"
                  placeholder="08xxxxxxxxxx"
                  value={form.no_wa}
                  onChange={(e) => set('no_wa', e.target.value)}
                  autoComplete="tel"
                />
              </Field>
            </div>
            <div data-error={!!error.email}>
              <Field label="Email (opsional)" error={error.email}>
                <input className={cls('email')} type="email" value={form.email} onChange={(e) => set('email', e.target.value)} autoComplete="email" />
              </Field>
            </div>
          </div>
          <div data-error={!!error.alamat}>
            <Field label="Alamat lengkap" wajib error={error.alamat}>
              <textarea
                className={cls('alamat')}
                rows={3}
                placeholder="Nama jalan, nomor rumah, RT/RW, kelurahan, kecamatan"
                value={form.alamat}
                onChange={(e) => set('alamat', e.target.value)}
                autoComplete="street-address"
                maxLength={500}
              />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div data-error={!!error.kota}>
              <Field label="Kota/Kabupaten" wajib error={error.kota}>
                <input className={cls('kota')} value={form.kota} onChange={(e) => set('kota', e.target.value)} autoComplete="address-level2" />
              </Field>
            </div>
            <div data-error={!!error.provinsi}>
              <Field label="Provinsi" wajib error={error.provinsi}>
                <select className={cls('provinsi')} value={form.provinsi} onChange={(e) => set('provinsi', e.target.value)}>
                  <option value="">— Pilih —</option>
                  {PROVINSI.map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
              </Field>
            </div>
            <div data-error={!!error.kode_pos}>
              <Field label="Kode pos" wajib error={error.kode_pos}>
                <input
                  className={cls('kode_pos')}
                  inputMode="numeric"
                  maxLength={5}
                  value={form.kode_pos}
                  onChange={(e) => set('kode_pos', e.target.value.replace(/\D/g, ''))}
                  autoComplete="postal-code"
                />
              </Field>
            </div>
          </div>
          <Field label="Catatan pesanan (opsional)">
            <textarea
              className="input"
              rows={2}
              placeholder="Mis. varian, warna, atau permintaan khusus"
              value={form.catatan}
              onChange={(e) => set('catatan', e.target.value)}
              maxLength={1000}
            />
          </Field>

          <div>
            <p className="label">Metode pembayaran</p>
            <div className="flex min-h-[48px] items-center gap-3 rounded-xl border border-navy bg-navy-light px-4 py-3">
              <span className="text-2xl">📱</span>
              <div>
                <p className="font-semibold text-navy">QRIS</p>
                <p className="text-xs text-gray-600">Bisa dibayar dari semua m-banking &amp; e-wallet (BCA, Mandiri, DANA, GoPay, OVO, ShopeePay, dll.)</p>
              </div>
            </div>
            <p className="mt-1 text-xs text-gray-500">
              Kode QRIS muncul setelah pesanan dikirim. Bukti bayar dikirim ke WhatsApp admin {WA_ADMIN_TAMPIL}.
            </p>
          </div>

          <div data-error={!!error.setuju}>
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                className="mt-1 h-5 w-5 accent-navy"
                checked={form.setuju}
                onChange={(e) => set('setuju', e.target.checked)}
              />
              <span className="text-sm">
                Saya sudah membaca dan menyetujui{' '}
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    setBukaSyarat(true);
                  }}
                  className="font-semibold text-navy underline"
                >
                  Syarat &amp; Ketentuan jastip
                </button>
                .
              </span>
            </label>
            {error.setuju && <p className="mt-1 text-sm text-red-600">{error.setuju}</p>}
            <ModalSyarat buka={bukaSyarat} onTutup={() => setBukaSyarat(false)} onSetuju={() => set('setuju', true)} />
          </div>
        </div>

        <aside className="kartu h-fit space-y-3 p-5">
          <h2 className="text-xl font-bold">Pesanan Anda</h2>
          <ul className="divide-y text-sm">
            {items.map((i) => (
              <li key={i.produk.id} className="flex justify-between gap-2 py-2">
                <span className={i.produk.stok <= 0 ? 'text-red-600 line-through' : ''}>
                  {i.produk.nama} <span className="text-gray-500">× {i.qty}</span>
                </span>
                <span className="shrink-0 font-medium">{formatRupiah(hitungHargaJual(i.produk.harga_aed) * i.qty)}</span>
              </li>
            ))}
          </ul>
          <div className="flex justify-between border-t pt-3 text-sm">
            <span>Subtotal</span>
            <span>{formatRupiah(subtotal)}</span>
          </div>
          {biayaAdmin > 0 && (
            <div className="flex justify-between text-sm">
              <span>Biaya admin</span>
              <span>{formatRupiah(biayaAdmin)}</span>
            </div>
          )}
          {diskon > 0 && (
            <div className="flex justify-between text-sm font-semibold text-green-700">
              <span>Diskon {referal?.kode} ({referal?.diskon_persen}%)</span>
              <span>−{formatRupiah(diskon)}</span>
            </div>
          )}
          <div className="flex justify-between border-t pt-3 text-lg font-bold">
            <span>Total</span>
            <span className="text-navy">{formatRupiah(totalAkhir)}</span>
          </div>

          <div className="rounded-xl border border-dashed border-emas bg-emas-light/50 p-3">
            <label className="label" htmlFor="kode-referal">
              Kode referal (opsional)
            </label>
            {referal ? (
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="font-mono font-bold text-green-700">✅ {referal.kode}</span>
                <button type="button" className="text-xs font-semibold text-red-600 hover:underline" onClick={hapusReferal}>
                  Hapus
                </button>
              </div>
            ) : (
              <div className="flex gap-2">
                <input
                  id="kode-referal"
                  className="input uppercase"
                  placeholder="Mis. DISKON..."
                  value={inputRef}
                  maxLength={20}
                  onChange={(e) => setInputRef(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      pakaiReferal();
                    }
                  }}
                />
                <button type="button" className="btn-garis shrink-0" onClick={() => pakaiReferal()} disabled={cekRef.memuat || !inputRef}>
                  {cekRef.memuat ? '...' : 'Pakai'}
                </button>
              </div>
            )}
            {cekRef.error && <p className="mt-1 text-xs text-red-600">{cekRef.error}</p>}
          </div>
          <LabelTanpaOngkir />

          {errorKirim && (
            <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">
              ⚠️ {errorKirim}
            </div>
          )}
          {tutup ? (
            <p className="rounded-lg bg-red-50 p-3 text-center text-sm font-semibold text-red-700">PO batch ini sudah ditutup</p>
          ) : adaHabis ? (
            <p className="rounded-lg bg-red-50 p-3 text-center text-sm text-red-700">
              Ada produk yang stoknya habis. <Link to="/keranjang" className="underline">Ubah keranjang</Link>
            </p>
          ) : null}
          <button type="submit" className="btn-utama w-full text-base" disabled={mengirim || tutup || adaHabis}>
            {mengirim ? 'Mengirim pesanan...' : 'Kirim Pesanan'}
          </button>
        </aside>
      </form>
    </div>
  );
}
