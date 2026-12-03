import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { useToast } from '../../../context/ToastContext';
import { panggilFungsi } from '../../../lib/fungsi';
import { formatTanggal } from '../../../lib/util';

interface ModelAi {
  id: string;
  nama: string;
  berbayar: boolean;
  json: boolean;
  siap: boolean;
  istirahat_sampai: string | null;
  alasan: string | null;
  sukses: number;
  gagal: number;
  terakhir_dipakai: string | null;
}

interface Laporan {
  kunci_terpasang: boolean;
  penyedia?: { id: string; label: string; kunci: string; aktif: boolean }[];
  akun: { tier_gratis: boolean | null; pemakaian: number | null; sisa_limit: number | null } | null;
  kuota_gratis_habis: boolean;
  kuota_reset: string | null;
  model: ModelAi[];
}

const jam = (iso: string) => new Date(iso).toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' });

/** Panel status model AI OpenRouter: mana yang siap, mana yang sedang istirahat. */
export default function PanelModel({ segarkanKe }: { segarkanKe: number }) {
  const toast = useToast();
  const { peran } = useAuth();
  const [lap, setLap] = useState<Laporan | null>(null);
  const [memuat, setMemuat] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [semua, setSemua] = useState(false);

  const muat = useCallback(async () => {
    setMemuat(true);
    const { data, error } = await panggilFungsi<Laporan>('kantor-ai', { aksi: 'status_model' });
    setMemuat(false);
    setError(error);
    if (data) setLap(data);
  }, []);

  // Muat saat dibuka & setiap kali tim selesai bekerja.
  useEffect(() => {
    muat();
  }, [muat, segarkanKe]);

  async function reset() {
    const { error } = await panggilFungsi('kantor-ai', { aksi: 'reset_model' });
    if (error) return toast(error, 'error');
    toast('Semua model dianggap siap kembali');
    muat();
  }

  const model = lap?.model ?? [];
  const siap = model.filter((m) => m.siap && !(lap?.kuota_gratis_habis && !m.berbayar));
  const tampil = semua ? model : model.filter((m) => m.sukses + m.gagal > 0 || !m.siap).concat(siap.slice(0, 5));
  const unik = [...new Map(tampil.map((m) => [m.id, m])).values()];

  return (
    <section className="kartu p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">🧠 Status Model AI (OpenRouter)</h2>
        <div className="flex gap-2">
          <button className="btn-halus" onClick={muat} disabled={memuat}>
            {memuat ? 'Mengecek...' : '🔄 Cek ulang'}
          </button>
          {peran === 'admin' && (
            <button className="btn-halus" onClick={reset} disabled={memuat}>
              Reset istirahat
            </button>
          )}
        </div>
      </div>

      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {lap && (
        <>
          <div className="grid gap-3 text-sm sm:grid-cols-3">
            <div className="rounded-xl bg-navy-soft p-3">
              <p className="text-xs text-gray-500">Model siap dipakai</p>
              <p className="text-xl font-bold text-navy">
                {siap.length} <span className="text-sm font-normal text-gray-500">dari {model.length}</span>
              </p>
            </div>
            <div className={`rounded-xl p-3 ${lap.kuota_gratis_habis ? 'bg-red-50' : 'bg-green-50'}`}>
              <p className="text-xs text-gray-500">Kuota harian gratis OpenRouter</p>
              <p className={`font-bold ${lap.kuota_gratis_habis ? 'text-red-700' : 'text-green-700'}`}>
                {lap.kuota_gratis_habis ? `Habis — reset ${lap.kuota_reset ? jam(lap.kuota_reset) : '07:00'} WIB` : 'Masih tersedia'}
              </p>
            </div>
            <div className="rounded-xl bg-gray-50 p-3">
              <p className="text-xs text-gray-500">API key OpenRouter</p>
              <p className="font-bold">
                {!lap.kunci_terpasang ? '❌ Belum diisi di Secrets' : lap.akun?.tier_gratis ? '✅ Terpasang (akun gratis)' : '✅ Terpasang'}
              </p>
            </div>
          </div>

          {lap.penyedia && (
            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              {lap.penyedia.map((p) => (
                <span key={p.id} className={`rounded-full px-3 py-1 ${p.aktif ? 'bg-green-50 text-green-800' : 'bg-gray-100 text-gray-500'}`}>
                  {p.aktif ? '✅' : '➕'} {p.label}
                  {!p.aktif && <> — isi Secret <code>{p.kunci}</code> untuk menambah model gratis</>}
                </span>
              ))}
            </div>
          )}

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="text-left text-xs uppercase text-gray-500">
                <tr>
                  <th className="py-2">Model</th>
                  <th className="py-2">Status</th>
                  <th className="py-2 text-right">Berhasil</th>
                  <th className="py-2 text-right">Gagal</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {unik.map((m) => (
                  <tr key={m.id}>
                    <td className="py-2">
                      <span className="font-mono text-xs">{m.id}</span>
                      {m.berbayar && <span className="ml-2 rounded bg-amber-100 px-1.5 text-[10px] font-bold text-amber-800">BERBAYAR</span>}
                      {m.terakhir_dipakai && <span className="block text-[11px] text-gray-400">terakhir {formatTanggal(m.terakhir_dipakai)}</span>}
                    </td>
                    <td className="py-2">
                      {m.siap ? (
                        <span className="text-green-700">● Siap</span>
                      ) : (
                        <span className="text-amber-700" title={m.alasan ?? ''}>
                          ● Istirahat s/d {m.istirahat_sampai ? jam(m.istirahat_sampai) : '-'}
                          {m.alasan && <span className="block text-[11px] text-gray-500">{m.alasan}</span>}
                        </span>
                      )}
                    </td>
                    <td className="py-2 text-right">{m.sukses}</td>
                    <td className="py-2 text-right">{m.gagal}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {model.length > unik.length || semua ? (
            <button className="mt-2 text-sm font-semibold text-navy hover:underline" onClick={() => setSemua(!semua)}>
              {semua ? 'Tampilkan ringkas' : `Tampilkan semua ${model.length} model`}
            </button>
          ) : null}
          <p className="mt-3 text-xs text-gray-500">
            Jika satu model kena limit atau error, tim AI otomatis pindah ke model berikutnya. Daftar model diperbarui setiap jam. Kuota gratis
            OpenRouter hanya 50 permintaan/hari (1.000/hari jika akun pernah top up minimal $10), direset pukul 07:00 WIB. Gemini & Groq punya
            kuota gratis sendiri, jadi menambah key mereka membuat tim AI jauh lebih jarang berhenti.
          </p>
        </>
      )}
    </section>
  );
}
