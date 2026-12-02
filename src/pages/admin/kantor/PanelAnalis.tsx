import { useCallback, useEffect, useState } from "react";
import { useToast } from "../../../context/ToastContext";
import { panggilFungsi } from "../../../lib/fungsi";
import { formatRupiah } from "../../../lib/harga";
import { pesanError, supabase } from "../../../lib/supabase";
import type { LaporanAnalis } from "../../../lib/types";
import { formatTanggal } from "../../../lib/util";

/** Tanggal hari ini (WIB) digeser n hari, format YYYY-MM-DD. */
const tglWib = (geser = 0) =>
  new Date(Date.now() + 7 * 3600_000 + geser * 864e5)
    .toISOString()
    .slice(0, 10);

const tglIndo = (t: string) =>
  new Date(`${t}T00:00:00+07:00`).toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

const PERIODE = [
  { label: "7 hari terakhir", dari: () => tglWib(-6), sampai: () => tglWib() },
  {
    label: "30 hari terakhir",
    dari: () => tglWib(-29),
    sampai: () => tglWib(),
  },
  {
    label: "Bulan ini",
    dari: () => tglWib().slice(0, 8) + "01",
    sampai: () => tglWib(),
  },
];

const WARNA_PRIORITAS = {
  tinggi: "bg-red-100 text-red-800",
  sedang: "bg-amber-100 text-amber-800",
  rendah: "bg-gray-100 text-gray-600",
};

function Perubahan({ kini, lalu }: { kini: number; lalu: number }) {
  if (lalu === 0)
    return kini > 0 ? (
      <span className="text-xs text-green-700">baru ada</span>
    ) : null;
  const persen = Math.round(((kini - lalu) / lalu) * 100);
  return (
    <span
      className={`text-xs ${persen >= 0 ? "text-green-700" : "text-red-700"}`}
    >
      {persen >= 0 ? "▲" : "▼"} {Math.abs(persen)}% vs periode lalu
    </span>
  );
}

/** DIMAS — Analis: laporan penjualan (angka dari database) + saran AI. */
export default function PanelAnalis({
  onSibuk,
  onArahan,
}: {
  onSibuk: (sibuk: boolean) => void;
  onArahan: (teks: string) => void;
}) {
  const toast = useToast();
  const [pilihan, setPilihan] = useState(0);
  const [proses, setProses] = useState(false);
  const [daftar, setDaftar] = useState<LaporanAnalis[]>([]);
  const [lap, setLap] = useState<LaporanAnalis | null>(null);

  const muat = useCallback(async () => {
    const { data, error } = await supabase
      .from("laporan_analis")
      .select("*")
      .order("dibuat_pada", { ascending: false })
      .limit(10);
    if (error)
      return toast(
        /laporan_analis/.test(error.message)
          ? "Tabel laporan belum ada — jalankan ulang supabase/kantor-ai.sql"
          : pesanError(error),
        "error",
      );
    setDaftar(data as LaporanAnalis[]);
    setLap((l) => l ?? (data as LaporanAnalis[])[0] ?? null);
  }, [toast]);

  useEffect(() => {
    muat();
  }, [muat]);

  async function buat() {
    const p = PERIODE[pilihan];
    setProses(true);
    onSibuk(true);
    const { data, error } = await panggilFungsi<{ laporan: LaporanAnalis }>(
      "kantor-ai",
      { aksi: "laporan", dari: p.dari(), sampai: p.sampai() },
    );
    setProses(false);
    onSibuk(false);
    if (error || !data)
      return toast(error ?? "Dimas gagal menyusun laporan", "error");
    setLap(data.laporan);
    setDaftar((d) => [data.laporan, ...d].slice(0, 10));
    toast("Laporan Dimas siap 📊");
  }

  async function hapus(id: number) {
    const { error } = await supabase
      .from("laporan_analis")
      .delete()
      .eq("id", id);
    if (error) return toast(pesanError(error), "error");
    setDaftar((d) => d.filter((x) => x.id !== id));
    if (lap?.id === id) setLap(null);
  }

  const d = lap?.data;
  const a = lap?.analisis;
  const maksHari = d ? Math.max(1, ...d.per_hari.map((h) => h.omzet)) : 1;

  return (
    <div className="space-y-6">
      <section className="kartu flex flex-wrap items-end gap-3 p-5">
        <div className="min-w-[180px] flex-1">
          <h2 className="text-lg font-bold">📊 Minta laporan ke Dimas</h2>
          <p className="text-xs text-gray-500">
            Angka dihitung langsung dari database; Dimas (AI) hanya membaca &
            memberi saran.
          </p>
        </div>
        <select
          className="input w-auto"
          value={pilihan}
          onChange={(e) => setPilihan(Number(e.target.value))}
        >
          {PERIODE.map((p, i) => (
            <option key={p.label} value={i}>
              {p.label}
            </option>
          ))}
        </select>
        <button className="btn-utama" onClick={buat} disabled={proses}>
          {proses ? "Dimas sedang menganalisis..." : "Buat laporan"}
        </button>
      </section>

      {!lap || !d || !a ? (
        <p className="kartu p-5 text-sm text-gray-500">Belum ada laporan.</p>
      ) : (
        <>
          <section className="kartu space-y-4 p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-bold">
                Laporan {tglIndo(d.periode.dari)} – {tglIndo(d.periode.sampai)}
              </h2>
              <span className="text-xs text-gray-500">
                dibuat {formatTanggal(lap.dibuat_pada)}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm lg:grid-cols-4">
              <div className="rounded-xl bg-navy-soft p-3">
                <p className="text-xs text-gray-500">Omzet (lunas)</p>
                <p className="text-lg font-bold text-navy">
                  {formatRupiah(d.omzet)}
                </p>
                <Perubahan kini={d.omzet} lalu={d.pembanding.omzet} />
              </div>
              <div className="rounded-xl bg-navy-soft p-3">
                <p className="text-xs text-gray-500">Pesanan lunas</p>
                <p className="text-lg font-bold text-navy">
                  {d.pesanan_lunas}{" "}
                  <span className="text-sm font-normal text-gray-500">
                    dari {d.pesanan_masuk} masuk
                  </span>
                </p>
                <Perubahan
                  kini={d.pesanan_lunas}
                  lalu={d.pembanding.pesanan_lunas}
                />
              </div>
              <div className="rounded-xl bg-green-50 p-3">
                <p className="text-xs text-gray-500">
                  Perkiraan laba kotor jasa
                </p>
                <p className="text-lg font-bold text-green-800">
                  {formatRupiah(d.laba_kotor)}
                </p>
                <p className="text-xs text-gray-500">setelah diskon & komisi</p>
              </div>
              <div
                className={`rounded-xl p-3 ${d.menunggu_bayar.jumlah ? "bg-amber-50" : "bg-gray-50"}`}
              >
                <p className="text-xs text-gray-500">Belum dibayar</p>
                <p className="text-lg font-bold">
                  {d.menunggu_bayar.jumlah} pesanan
                </p>
                <p className="text-xs text-gray-500">
                  {formatRupiah(d.menunggu_bayar.nilai)} — bisa di-follow up
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-emas/40 bg-emas-light/30 p-4">
              <p className="text-sm font-semibold">📊 Kata Dimas</p>
              <p className="mt-1 text-sm">{a.ringkasan}</p>
              {a.temuan.length > 0 && (
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-gray-700">
                  {a.temuan.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              )}
            </div>

            {a.rekomendasi.length > 0 && (
              <div>
                <h3 className="mb-2 font-bold">Saran tindakan</h3>
                <ul className="space-y-2">
                  {a.rekomendasi.map((r) => (
                    <li key={r.judul} className="rounded-lg border p-3 text-sm">
                      <span
                        className={`mr-2 rounded px-1.5 py-0.5 text-[11px] font-bold uppercase ${WARNA_PRIORITAS[r.prioritas]}`}
                      >
                        {r.prioritas}
                      </span>
                      <b>{r.judul}</b>
                      <p className="mt-1 text-gray-600">{r.alasan}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {a.arahan_bima && (
              <div className="flex flex-wrap items-center gap-3 rounded-lg bg-navy-soft p-3 text-sm">
                <p className="min-w-[200px] flex-1">
                  <b>Arahan konten untuk Bima:</b> {a.arahan_bima}
                </p>
                <button
                  className="btn-emas"
                  onClick={() => onArahan(a.arahan_bima)}
                >
                  Kirim ke Bima →
                </button>
              </div>
            )}
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="kartu p-5">
              <h3 className="mb-3 font-bold">Omzet per hari</h3>
              <div className="flex h-32 items-end gap-1">
                {d.per_hari.map((h) => (
                  <div
                    key={h.tanggal}
                    title={`${h.tanggal}: ${h.pesanan} pesanan · ${formatRupiah(h.omzet)}`}
                    className="flex-1 rounded-t bg-navy/80 hover:bg-emas"
                    style={{
                      height: `${Math.max(2, (h.omzet / maksHari) * 100)}%`,
                    }}
                  />
                ))}
              </div>
              <p className="mt-2 text-xs text-gray-500">
                Rata-rata per pesanan {formatRupiah(d.rata_rata)} ·{" "}
                {d.tingkat_bayar}% pesanan sudah dibayar · {d.dibatalkan}{" "}
                dibatalkan
              </p>
            </section>

            <section className="kartu p-5">
              <h3 className="mb-3 font-bold">Produk terlaris</h3>
              {d.produk_terlaris.length === 0 ? (
                <p className="text-sm text-gray-500">
                  Belum ada penjualan lunas di periode ini.
                </p>
              ) : (
                <table className="w-full text-sm">
                  <tbody className="divide-y">
                    {d.produk_terlaris.map((p) => (
                      <tr key={p.nama}>
                        <td className="py-1.5">{p.nama}</td>
                        <td className="py-1.5 text-right">{p.qty}×</td>
                        <td className="py-1.5 text-right">
                          {formatRupiah(p.omzet)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            <section className="kartu p-5 text-sm">
              <h3 className="mb-2 font-bold">Referal</h3>
              {d.referal.length === 0 ? (
                <p className="text-gray-500">Belum ada.</p>
              ) : (
                d.referal.map((r) => (
                  <p key={r.kode} className="flex justify-between py-0.5">
                    <span className="font-mono">{r.kode}</span>
                    <span>
                      {r.pesanan} pesanan · {formatRupiah(r.omzet)}
                    </span>
                  </p>
                ))
              )}
              <p className="mt-2 text-xs text-gray-500">
                Diskon {formatRupiah(d.total_diskon)} · komisi{" "}
                {formatRupiah(d.total_komisi)}
              </p>
            </section>

            <section className="kartu p-5 text-sm">
              <h3 className="mb-2 font-bold">Perlu perhatian</h3>
              {d.stok_menipis.length > 0 && (
                <p className="mb-2">
                  <b>Stok menipis:</b>{" "}
                  {d.stok_menipis
                    .map((s) => `${s.nama} (${s.stok})`)
                    .join(", ")}
                </p>
              )}
              {d.produk_belum_laku.length > 0 && (
                <p className="mb-2">
                  <b>Belum ada yang pesan:</b> {d.produk_belum_laku.join(", ")}
                </p>
              )}
              <p className="text-gray-600">
                Konten IG di periode ini: {d.konten.direncanakan} direncanakan,{" "}
                {d.konten.diposting} diposting.
              </p>
            </section>
          </div>
        </>
      )}

      {daftar.length > 1 && (
        <section className="kartu p-5">
          <h3 className="mb-2 font-bold">Laporan sebelumnya</h3>
          <ul className="divide-y text-sm">
            {daftar.map((l) => (
              <li key={l.id} className="flex items-center gap-3 py-2">
                <button
                  className={`flex-1 text-left hover:text-navy ${lap?.id === l.id ? "font-semibold" : ""}`}
                  onClick={() => setLap(l)}
                >
                  {tglIndo(l.dari)} – {tglIndo(l.sampai)} ·{" "}
                  {formatRupiah(l.data.omzet)}
                  <span className="ml-2 text-xs text-gray-500">
                    {formatTanggal(l.dibuat_pada)}
                  </span>
                </button>
                <button
                  className="text-xs text-red-600 hover:underline"
                  onClick={() => hapus(l.id)}
                >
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
