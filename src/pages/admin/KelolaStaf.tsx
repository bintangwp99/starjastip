import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Modal from '../../components/Modal';
import { KotakError, Spinner } from '../../components/Umum';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { pesanError, supabase } from '../../lib/supabase';
import type { Peran, Staf } from '../../lib/types';
import { formatTanggal, validEmail } from '../../lib/util';

/** Panggil Edge Function kelola-staf dan ambil pesan error yang jelas. */
async function panggilKelolaStaf(body: Record<string, string>): Promise<string | null> {
  const { error } = await supabase.functions.invoke('kelola-staf', { body });
  if (!error) return null;
  try {
    const isi = await (error as { context?: Response }).context?.json();
    if (isi?.error) return isi.error as string;
  } catch {
    /* abaikan */
  }
  return /Failed to send|fetch/i.test(error.message)
    ? 'Fungsi kelola-staf belum di-deploy di Supabase (lihat README).'
    : error.message;
}

const FORM_AWAL = { nama: '', email: '', password: '', peran: 'kasir' as Peran };

export default function KelolaStaf() {
  const { session } = useAuth();
  const toast = useToast();
  const [staf, setStaf] = useState<Staf[]>([]);
  const [memuat, setMemuat] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState(FORM_AWAL);
  const [mengirim, setMengirim] = useState(false);
  const [errorForm, setErrorForm] = useState<string | null>(null);
  const [akanDihapus, setAkanDihapus] = useState<Staf | null>(null);

  const muat = useCallback(async () => {
    setMemuat(true);
    const { data, error } = await supabase.from('staf').select('*').order('dibuat_pada');
    if (error) setError(pesanError(error));
    else setStaf(data as Staf[]);
    setMemuat(false);
  }, []);

  useEffect(() => {
    muat();
  }, [muat]);

  async function tambah(e: FormEvent) {
    e.preventDefault();
    setErrorForm(null);
    if (!form.nama.trim()) return setErrorForm('Nama wajib diisi');
    if (!validEmail(form.email.trim())) return setErrorForm('Format email tidak valid');
    if (form.password.length < 8) return setErrorForm('Password minimal 8 karakter');
    setMengirim(true);
    const err = await panggilKelolaStaf({ aksi: 'tambah', ...form });
    setMengirim(false);
    if (err) return setErrorForm(err);
    toast(`Akun ${form.peran} ${form.nama} berhasil dibuat`);
    setForm(FORM_AWAL);
    muat();
  }

  async function hapus() {
    if (!akanDihapus) return;
    setMengirim(true);
    const err = await panggilKelolaStaf({ aksi: 'hapus', user_id: akanDihapus.user_id });
    setMengirim(false);
    if (err) return toast(err, 'error');
    toast(`Akun ${akanDihapus.nama} dihapus`);
    setAkanDihapus(null);
    muat();
  }

  return (
    <div>
      <h1 className="text-2xl font-bold">Kelola Staf</h1>
      <p className="mt-1 text-sm text-gray-600">
        <b>Admin</b>: akses penuh. <b>Kasir</b>: hanya melihat pesanan, ubah status &amp; konfirmasi pembayaran.
      </p>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <section className="kartu overflow-x-auto p-5 lg:col-span-2">
          <h2 className="mb-3 text-lg font-bold">Daftar Staf</h2>
          {memuat ? (
            <Spinner />
          ) : error ? (
            <KotakError pesan={error} onUlang={muat} />
          ) : (
            <table className="w-full min-w-[480px] text-sm">
              <thead className="text-left text-xs uppercase text-gray-500">
                <tr>
                  <th className="py-2">Nama</th>
                  <th className="py-2">Email</th>
                  <th className="py-2">Peran</th>
                  <th className="py-2">Dibuat</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody className="divide-y">
                {staf.map((s) => (
                  <tr key={s.user_id}>
                    <td className="py-2.5 font-medium">{s.nama}</td>
                    <td className="py-2.5 text-gray-600">{s.email}</td>
                    <td className="py-2.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          s.peran === 'admin' ? 'bg-navy text-white' : 'bg-emas-light text-navy'
                        }`}
                      >
                        {s.peran === 'admin' ? 'Admin' : 'Kasir'}
                      </span>
                    </td>
                    <td className="py-2.5 text-gray-500">{formatTanggal(s.dibuat_pada, false)}</td>
                    <td className="py-2.5 text-right">
                      {s.user_id === session?.user.id ? (
                        <span className="text-xs text-gray-400">(Anda)</span>
                      ) : (
                        <button className="text-sm font-semibold text-red-600 hover:underline" onClick={() => setAkanDihapus(s)}>
                          Hapus
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <form onSubmit={tambah} noValidate className="kartu h-fit space-y-4 p-5">
          <h2 className="text-lg font-bold">Tambah Staf</h2>
          <div>
            <label className="label">Nama</label>
            <input className="input" value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} maxLength={60} />
          </div>
          <div>
            <label className="label">Email (untuk login)</label>
            <input
              className="input"
              type="email"
              autoComplete="off"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Password awal</label>
            <input
              className="input"
              type="text"
              autoComplete="new-password"
              placeholder="Minimal 8 karakter"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </div>
          <div>
            <p className="label">Peran</p>
            <div className="grid grid-cols-2 gap-2">
              {(['kasir', 'admin'] as Peran[]).map((r) => (
                <label
                  key={r}
                  className={`flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm font-medium ${
                    form.peran === r ? 'border-navy bg-navy-light' : 'border-gray-300'
                  }`}
                >
                  <input type="radio" className="accent-navy" checked={form.peran === r} onChange={() => setForm({ ...form, peran: r })} />
                  {r === 'kasir' ? 'Kasir' : 'Admin'}
                </label>
              ))}
            </div>
          </div>
          {errorForm && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{errorForm}</p>}
          <button className="btn-utama w-full" disabled={mengirim}>
            {mengirim ? 'Membuat akun...' : '+ Tambah Staf'}
          </button>
          <p className="text-xs text-gray-500">
            Berikan email &amp; password ini ke staf. Saat login pertama, staf wajib memasang Google Authenticator.
          </p>
        </form>
      </div>

      <Modal
        buka={!!akanDihapus}
        judul="Hapus akun staf?"
        onTutup={() => setAkanDihapus(null)}
        aksi={
          <button className="btn-bahaya" onClick={hapus} disabled={mengirim}>
            {mengirim ? 'Menghapus...' : 'Ya, hapus'}
          </button>
        }
      >
        Akun <b>{akanDihapus?.nama}</b> ({akanDihapus?.email}) tidak akan bisa login lagi. Tindakan ini tidak bisa dibatalkan.
      </Modal>
    </div>
  );
}
