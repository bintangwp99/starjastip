import { useEffect, useRef, useState, type FormEvent } from 'react';
import { pesanError, supabase } from '../lib/supabase';
import { Spinner } from './Umum';

/**
 * Langkah ke-2 login admin: Google Authenticator (TOTP).
 * - Jika admin belum punya authenticator → tampilkan QR untuk didaftarkan (wajib).
 * - Jika sudah → minta kode 6 digit.
 * Setelah berhasil, sesi naik ke aal2 dan AuthContext otomatis memperbarui status.
 */
export default function LangkahMfa({ onKeluar }: { onKeluar: () => void }) {
  const [mode, setMode] = useState<'memuat' | 'daftar' | 'verifikasi'>('memuat');
  const [factorId, setFactorId] = useState('');
  const [qr, setQr] = useState('');
  const [rahasia, setRahasia] = useState('');
  const [error, setError] = useState<string | null>(null);
  const sudahMulai = useRef(false);

  useEffect(() => {
    // Cegah enroll dobel saat React StrictMode menjalankan efek dua kali.
    if (sudahMulai.current) return;
    sudahMulai.current = true;
    siapkan();
  }, []);

  async function siapkan() {
    const { data, error } = await supabase.auth.mfa.listFactors();
    if (error) return setError(pesanError(error));

    const terverifikasi = data.totp.find((f) => f.status === 'verified');
    if (terverifikasi) {
      setFactorId(terverifikasi.id);
      setMode('verifikasi');
      return;
    }

    // Bersihkan pendaftaran lama yang tidak selesai, lalu daftar baru.
    for (const f of data.all.filter((f) => f.status === 'unverified')) {
      await supabase.auth.mfa.unenroll({ factorId: f.id });
    }
    const daftar = await supabase.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: `Google Authenticator ${new Date().toISOString().slice(0, 10)}`,
      issuer: 'STARJASTIP Admin',
    });
    if (daftar.error) return setError(pesanError(daftar.error));
    const svg = daftar.data.totp.qr_code;
    setQr(svg.startsWith('data:') ? svg : `data:image/svg+xml;utf-8,${encodeURIComponent(svg)}`);
    setRahasia(daftar.data.totp.secret);
    setFactorId(daftar.data.id);
    setMode('daftar');
  }

  if (mode === 'memuat') {
    return error ? <PesanError pesan={error} onKeluar={onKeluar} /> : <Spinner teks="Menyiapkan verifikasi..." />;
  }

  return (
    <div className="space-y-4">
      <div className="text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-navy-light text-3xl">🔐</div>
        <h2 className="mt-3 text-lg font-bold text-navy">
          {mode === 'daftar' ? 'Aktifkan Google Authenticator' : 'Verifikasi 2 Langkah'}
        </h2>
        <p className="mt-1 text-sm text-gray-600">
          {mode === 'daftar'
            ? 'Wajib untuk admin. Cukup sekali di HP Anda.'
            : 'Buka aplikasi Google Authenticator, lalu masukkan kode 6 digit untuk STARJASTIP Admin.'}
        </p>
      </div>

      {mode === 'daftar' && (
        <ol className="space-y-3 text-sm text-gray-700">
          <li>
            <b>1.</b> Pasang <b>Google Authenticator</b> dari Play Store / App Store.
          </li>
          <li>
            <b>2.</b> Ketuk <b>+</b> → <b>Pindai kode QR</b>, arahkan ke kode ini:
            <img src={qr} alt="Kode QR Google Authenticator" className="mx-auto mt-2 h-44 w-44 rounded-xl border bg-white p-2" />
            <details className="mt-2 text-xs text-gray-500">
              <summary className="cursor-pointer">Tidak bisa scan? Masukkan kode manual</summary>
              <code className="mt-1 block break-all rounded-lg bg-gray-100 p-2 font-mono text-navy">{rahasia}</code>
            </details>
          </li>
          <li>
            <b>3.</b> Masukkan kode 6 digit yang muncul di aplikasi:
          </li>
        </ol>
      )}

      <FormKode factorId={factorId} />

      <button type="button" onClick={onKeluar} className="w-full text-center text-sm text-gray-500 hover:text-navy">
        ← Batal & keluar
      </button>
    </div>
  );
}

function FormKode({ factorId }: { factorId: string }) {
  const [kode, setKode] = useState('');
  const [memuat, setMemuat] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function kirim(e: FormEvent) {
    e.preventDefault();
    if (kode.length !== 6) return setError('Kode harus 6 digit');
    setError(null);
    setMemuat(true);
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: kode });
    setMemuat(false);
    if (error) {
      setKode('');
      setError(/invalid|expired/i.test(error.message) ? 'Kode salah atau sudah kedaluwarsa. Coba kode terbaru.' : pesanError(error));
    }
    // Berhasil → onAuthStateChange memperbarui sesi ke aal2, halaman login otomatis pindah.
  }

  return (
    <form onSubmit={kirim} className="space-y-3">
      <input
        className="input text-center font-mono text-2xl tracking-[0.5em]"
        inputMode="numeric"
        autoComplete="one-time-code"
        autoFocus
        maxLength={6}
        placeholder="••••••"
        value={kode}
        onChange={(e) => setKode(e.target.value.replace(/\D/g, ''))}
        aria-label="Kode 6 digit"
      />
      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <button className="btn-utama w-full" disabled={memuat || kode.length !== 6}>
        {memuat ? 'Memeriksa...' : 'Verifikasi'}
      </button>
    </form>
  );
}

function PesanError({ pesan, onKeluar }: { pesan: string; onKeluar: () => void }) {
  return (
    <div className="space-y-3 text-center">
      <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{pesan}</p>
      <button type="button" onClick={onKeluar} className="btn-halus w-full">
        Keluar & coba lagi
      </button>
    </div>
  );
}
