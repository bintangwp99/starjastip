import { useCallback, useEffect, useState } from 'react';
import { KotakError, Spinner } from '../../components/Umum';
import { pesanError, supabase } from '../../lib/supabase';

interface Baris {
  nama: string;
  tampilan?: number;
  pengunjung?: number;
  sesi?: number;
}

interface Statistik {
  hari: number;
  tampilan: number;
  pengunjung: number;
  sesi: number;
  online: number;
  pengunjung_baru: number;
  pesanan: number;
  harian: { tanggal: string; pengunjung: number; tampilan: number }[];
  jam: { jam: number; tampilan: number }[];
  halaman: Baris[];
  sumber: Baris[];
  perangkat: Baris[];
  referal: Baris[];
}

const PERIODE = [
  { hari: 1, teks: 'Hari ini' },
  { hari: 7, teks: '7 hari' },
  { hari: 30, teks: '30 hari' },
  { hari: 90, teks: '90 hari' },
];

const NAMA_HALAMAN: Record<string, string> = {
  '/': 'Beranda',
  '/katalog': 'Katalog',
  '/keranjang': 'Keranjang',
  '/checkout': 'Checkout',
  '/pesanan/:kode': 'Pesanan berhasil',
  '/cek-pesanan': 'Cek pesanan',
  '/syarat': 'Syarat & Ketentuan',
  '/privasi': 'Kebijakan Privasi',
};

const NAMA_PERANGKAT: Record<string, string> = { hp: '📱 HP', tablet: '📟 Tablet', desktop: '💻 Laptop/PC' };

const angka = (n: number) => n.toLocaleString('id-ID');

function namaSumber(s: string) {
  if (s === 'langsung') return 'Langsung / WhatsApp / link disimpan';
  if (/google\./.test(s)) return `Google (${s})`;
  if (/instagram/.test(s)) return 'Instagram';
  if (/facebook|fb\./.test(s)) return 'Facebook';
  if (/tiktok/.test(s)) return 'TikTok';
  if (/whatsapp|wa\.me/.test(s)) return 'WhatsApp';
  return s;
}

function Kartu({ label, nilai, sub }: { label: string; nilai: string; sub?: string }) {
  return (
    <div className="kartu p-4">
      <p className="text-xs text-gray-500">{label}</p>
      <p className="mt-1 text-2xl font-bold text-navy">{nilai}</p>
      {sub && <p className="mt-0.5 text-xs text-gray-500">{sub}</p>}
    </div>
  );
}

/** Grafik batang vertikal satu seri, dengan keterangan saat disentuh/diarahkan kursor. */
function GrafikBatang({
  data,
  labelSumbu,
  keterangan,
}: {
  data: { nilai: number; label: string }[];
  labelSumbu: (i: number) => string | null;
  keterangan: (i: number) => string;
}) {
  const [aktif, setAktif] = useState<number | null>(null);
  const maks = Math.max(1, ...data.map((d) => d.nilai));
  return (
    <div>
      <p className="mb-2 h-5 text-sm text-gray-700">{aktif !== null ? keterangan(aktif) : ' '}</p>
      <div
        className="relative flex h-40 items-end gap-[2px] border-b border-gray-300"
        onMouseLeave={() => setAktif(null)}
      >
        <span className="absolute -top-1 right-0 text-[10px] text-gray-400">maks {angka(maks)}</span>
        {data.map((d, i) => (
          <button
            key={i}
            type="button"
            aria-label={keterangan(i)}
            className="group flex h-full flex-1 items-end"
            onMouseEnter={() => setAktif(i)}
            onFocus={() => setAktif(i)}
            onClick={() => setAktif(i)}
          >
            <span
              className={`block w-full rounded-t-[4px] transition-colors ${aktif === i ? 'bg-emas' : 'bg-navy group-hover:bg-emas'}`}
              style={{ height: `${(d.nilai / maks) * 100}%`, minHeight: d.nilai > 0 ? 2 : 0 }}
            />
          </button>
        ))}
      </div>
      <div className="mt-1 flex gap-[2px] text-[10px] text-gray-500">
        {data.map((_, i) => (
          <span key={i} className="flex-1 overflow-visible whitespace-nowrap text-center">
            {labelSumbu(i) ?? ''}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Daftar peringkat dengan batang horizontal tipis. */
function DaftarPeringkat({
  judul,
  data,
  kolom,
  satuan,
  namaTampil = (s) => s,
}: {
  judul: string;
  data: Baris[];
  kolom: 'tampilan' | 'sesi';
  satuan: string;
  namaTampil?: (s: string) => string;
}) {
  const total = data.reduce((s, d) => s + (d[kolom] ?? 0), 0);
  const maks = Math.max(1, ...data.map((d) => d[kolom] ?? 0));
  return (
    <section className="kartu p-5">
      <h2 className="mb-3 font-bold">{judul}</h2>
      {data.length === 0 ? (
        <p className="text-sm text-gray-500">Belum ada data.</p>
      ) : (
        <ul className="space-y-2.5">
          {data.map((d) => {
            const n = d[kolom] ?? 0;
            return (
              <li key={d.nama} title={`${angka(n)} ${satuan}`}>
                <div className="flex justify-between gap-3 text-sm">
                  <span className="truncate text-gray-800">{namaTampil(d.nama)}</span>
                  <span className="shrink-0 font-semibold text-gray-800">
                    {angka(n)}{' '}
                    <span className="font-normal text-gray-500">· {Math.round((n / Math.max(1, total)) * 100)}%</span>
                  </span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-navy-light">
                  <div className="h-full rounded-full bg-navy" style={{ width: `${(n / maks) * 100}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

const fmtTanggal = (t: string, opsi: Intl.DateTimeFormatOptions) =>
  new Date(`${t}T00:00:00`).toLocaleDateString('id-ID', opsi);

export default function Pengunjung() {
  const [hari, setHari] = useState(7);
  const [data, setData] = useState<Statistik | null>(null);
  const [memuat, setMemuat] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const muat = useCallback(async () => {
    setMemuat(true);
    setError(null);
    const { data, error } = await supabase.rpc('statistik_pengunjung', { p_hari: hari });
    if (error) {
      setError(
        /statistik_pengunjung|function/i.test(error.message)
          ? 'Fitur belum aktif. Jalankan file supabase/pengunjung.sql di SQL Editor Supabase.'
          : pesanError(error),
      );
    } else setData(data as Statistik);
    setMemuat(false);
  }, [hari]);

  useEffect(() => {
    muat();
  }, [muat]);

  const konversi = data && data.pengunjung > 0 ? (data.pesanan / data.pengunjung) * 100 : 0;
  const harian = data?.harian ?? [];
  const tiapLabel = Math.ceil(harian.length / 8);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">📊 Pengunjung Web</h1>
          <p className="mt-1 text-sm text-gray-600">
            Kunjungan halaman toko (tanpa halaman admin). Kunjungan dari perangkat staf tidak dihitung.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-gray-200 bg-white p-0.5">
            {PERIODE.map((p) => (
              <button
                key={p.hari}
                className={`rounded-md px-3 py-1.5 text-sm font-semibold ${hari === p.hari ? 'bg-navy text-white' : 'text-gray-600 hover:text-navy'}`}
                onClick={() => setHari(p.hari)}
              >
                {p.teks}
              </button>
            ))}
          </div>
          <button className="btn-garis px-3 py-1.5 text-sm" onClick={muat} disabled={memuat}>
            🔄
          </button>
        </div>
      </div>

      {memuat && !data ? (
        <Spinner />
      ) : error ? (
        <KotakError pesan={error} onUlang={muat} />
      ) : data ? (
        <>
          <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Kartu
              label="Pengunjung unik"
              nilai={angka(data.pengunjung)}
              sub={`${angka(data.pengunjung_baru)} pengunjung baru`}
            />
            <Kartu label="Kunjungan (sesi)" nilai={angka(data.sesi)} />
            <Kartu
              label="Halaman dilihat"
              nilai={angka(data.tampilan)}
              sub={
                data.sesi
                  ? `${(data.tampilan / data.sesi).toLocaleString('id-ID', { maximumFractionDigits: 1 })} halaman / sesi`
                  : undefined
              }
            />
            <Kartu
              label="Pesanan masuk"
              nilai={angka(data.pesanan)}
              sub={`≈ ${konversi.toLocaleString('id-ID', { maximumFractionDigits: 1 })}% dari pengunjung`}
            />
            <div className="kartu col-span-2 p-4 lg:col-span-1">
              <p className="text-xs text-gray-500">Sedang online</p>
              <p className="mt-1 flex items-center gap-2 text-2xl font-bold text-green-700">
                <span className="relative flex h-2.5 w-2.5">
                  {data.online > 0 && (
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-500 opacity-60" />
                  )}
                  <span
                    className={`relative inline-flex h-2.5 w-2.5 rounded-full ${data.online > 0 ? 'bg-green-600' : 'bg-gray-300'}`}
                  />
                </span>
                {angka(data.online)}
              </p>
              <p className="mt-0.5 text-xs text-gray-500">aktif 5 menit terakhir</p>
            </div>
          </div>

          <section className="kartu mt-6 p-5">
            {hari === 1 ? (
              <>
                <h2 className="mb-1 font-bold">Halaman dilihat per jam (WIB) hari ini</h2>
                <GrafikBatang
                  data={data.jam.map((j) => ({ nilai: j.tampilan, label: String(j.jam) }))}
                  labelSumbu={(i) => (i % 3 === 0 ? `${String(i).padStart(2, '0')}.00` : null)}
                  keterangan={(i) =>
                    `Pukul ${String(i).padStart(2, '0')}.00–${String(i).padStart(2, '0')}.59 · ${angka(data.jam[i].tampilan)} halaman dilihat`
                  }
                />
              </>
            ) : (
              <>
                <h2 className="mb-1 font-bold">Pengunjung unik per hari</h2>
                <GrafikBatang
                  data={harian.map((h) => ({ nilai: h.pengunjung, label: h.tanggal }))}
                  labelSumbu={(i) =>
                    i % tiapLabel === 0 || i === harian.length - 1
                      ? fmtTanggal(harian[i].tanggal, { day: 'numeric', month: 'short' })
                      : null
                  }
                  keterangan={(i) =>
                    `${fmtTanggal(harian[i].tanggal, { weekday: 'long', day: 'numeric', month: 'long' })} · ${angka(harian[i].pengunjung)} pengunjung · ${angka(harian[i].tampilan)} halaman dilihat`
                  }
                />
              </>
            )}
            <p className="mt-2 text-xs text-gray-400">Arahkan kursor / ketuk batang untuk melihat angkanya.</p>
          </section>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <DaftarPeringkat
              judul="Halaman paling sering dibuka"
              data={data.halaman}
              kolom="tampilan"
              satuan="kali dilihat"
              namaTampil={(s) => NAMA_HALAMAN[s] ?? s}
            />
            <DaftarPeringkat
              judul="Asal pengunjung"
              data={data.sumber}
              kolom="sesi"
              satuan="kunjungan"
              namaTampil={namaSumber}
            />
            <DaftarPeringkat
              judul="Perangkat"
              data={data.perangkat}
              kolom="sesi"
              satuan="kunjungan"
              namaTampil={(s) => NAMA_PERANGKAT[s] ?? s}
            />
            <DaftarPeringkat judul="Datang lewat link referal" data={data.referal} kolom="sesi" satuan="kunjungan" />
          </div>

          <p className="mt-6 text-xs text-gray-500">
            Data tanpa IP maupun nama pengunjung — tiap browser hanya diberi ID acak. Data lebih dari 180 hari dihapus
            otomatis. “Langsung” = link dibuka dari WhatsApp, diketik manual, atau dari aplikasi yang tidak mengirim
            asal.
          </p>
        </>
      ) : null}
    </div>
  );
}
