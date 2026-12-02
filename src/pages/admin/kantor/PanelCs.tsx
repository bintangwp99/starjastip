import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useToast } from "../../../context/ToastContext";
import { panggilFungsi } from "../../../lib/fungsi";
import { pesanError, supabase } from "../../../lib/supabase";
import type { BalasanCs } from "../../../lib/types";
import { formatTanggal } from "../../../lib/util";

const LABEL_NIAT: Record<string, string> = {
  tanya_produk: "Tanya produk",
  cara_pesan: "Cara pesan",
  status_pesanan: "Status pesanan",
  pembayaran: "Pembayaran",
  keluhan: "Keluhan",
  lainnya: "Lainnya",
};

/** NADIA — CS Chat: tempel pesan pembeli, dapat draf balasan. Admin yang mengirim. */
export default function PanelCs({
  onSibuk,
}: {
  onSibuk: (sibuk: boolean) => void;
}) {
  const toast = useToast();
  const [pesan, setPesan] = useState("");
  const [kode, setKode] = useState("");
  const [proses, setProses] = useState(false);
  const [riwayat, setRiwayat] = useState<BalasanCs[]>([]);
  const [hasil, setHasil] = useState<BalasanCs | null>(null);
  const [teks, setTeks] = useState("");

  const muat = useCallback(async () => {
    const { data, error } = await supabase
      .from("balasan_cs")
      .select("*")
      .order("dibuat_pada", { ascending: false })
      .limit(15);
    if (error)
      toast(
        /balasan_cs/.test(error.message)
          ? "Tabel CS belum ada — jalankan ulang supabase/kantor-ai.sql"
          : pesanError(error),
        "error",
      );
    else setRiwayat(data as BalasanCs[]);
  }, [toast]);

  useEffect(() => {
    muat();
  }, [muat]);

  function tampilkan(b: BalasanCs) {
    setHasil(b);
    setTeks(b.balasan);
  }

  async function kirim(e: FormEvent) {
    e.preventDefault();
    setProses(true);
    onSibuk(true);
    const { data, error } = await panggilFungsi<{ balasan: BalasanCs }>(
      "kantor-ai",
      {
        aksi: "balas_chat",
        pesan,
        kode_pesanan: kode.trim(),
        situs: window.location.origin,
      },
    );
    setProses(false);
    onSibuk(false);
    if (error || !data)
      return toast(error ?? "Nadia gagal menyiapkan balasan", "error");
    tampilkan(data.balasan);
    setRiwayat((r) => [data.balasan, ...r].slice(0, 15));
  }

  async function salin() {
    try {
      await navigator.clipboard.writeText(teks);
      toast("Balasan disalin — tempel di WhatsApp/DM");
    } catch {
      toast("Gagal menyalin", "error");
    }
  }

  async function hapus(id: number) {
    const { error } = await supabase.from("balasan_cs").delete().eq("id", id);
    if (error) return toast(pesanError(error), "error");
    setRiwayat((r) => r.filter((x) => x.id !== id));
    if (hasil?.id === id) setHasil(null);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form onSubmit={kirim} className="kartu space-y-3 p-5">
        <h2 className="text-lg font-bold">💬 Minta Nadia membalas chat</h2>
        <div>
          <label className="label">Pesan pembeli</label>
          <textarea
            className="input"
            rows={6}
            maxLength={2000}
            required
            placeholder='Tempel chat dari WhatsApp / DM IG, mis. "Kak coklat dubai masih ada? Kalau beli 2 berapa?"'
            value={pesan}
            onChange={(e) => setPesan(e.target.value)}
          />
          <p className="mt-1 text-xs text-gray-500">
            Nomor HP & email otomatis disamarkan. Sebaiknya jangan tempel alamat
            lengkap pembeli.
          </p>
        </div>
        <div>
          <label className="label">Kode pesanan (opsional)</label>
          <input
            className="input font-mono uppercase"
            placeholder="STJ-261202-AB12"
            maxLength={20}
            value={kode}
            onChange={(e) => setKode(e.target.value)}
          />
          <p className="mt-1 text-xs text-gray-500">
            Isi jika pembeli menanyakan pesanannya. Nadia hanya melihat status,
            item & total.
          </p>
        </div>
        <button
          className="btn-utama w-full"
          disabled={proses || pesan.trim().length < 2}
        >
          {proses ? "Nadia sedang mengetik..." : "Buat draf balasan"}
        </button>
      </form>

      <section className="kartu space-y-3 p-5">
        <h2 className="text-lg font-bold">✉️ Draf balasan</h2>
        {!hasil ? (
          <p className="text-sm text-gray-500">
            Draf balasan akan muncul di sini. Anda yang membaca, mengedit, lalu
            mengirim ke pembeli.
          </p>
        ) : (
          <>
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="rounded-full bg-navy-light px-2.5 py-0.5 font-semibold text-navy">
                {LABEL_NIAT[hasil.niat] ?? hasil.niat}
              </span>
              {hasil.kode_pesanan && (
                <span className="rounded-full bg-gray-100 px-2.5 py-0.5 font-mono">
                  {hasil.kode_pesanan}
                </span>
              )}
              {hasil.perlu_admin && (
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-semibold text-amber-800">
                  ⚠️ Perlu dicek admin
                </span>
              )}
            </div>
            {(hasil.alasan || hasil.peringatan.length > 0) && (
              <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                {hasil.alasan && <p>{hasil.alasan}</p>}
                {hasil.peringatan.map((p) => (
                  <p key={p}>• {p}</p>
                ))}
              </div>
            )}
            <textarea
              className="input"
              rows={9}
              value={teks}
              onChange={(e) => setTeks(e.target.value)}
            />
            <div className="flex gap-2">
              <button type="button" className="btn-emas flex-1" onClick={salin}>
                📋 Salin balasan
              </button>
            </div>
          </>
        )}
      </section>

      <section className="kartu p-5 lg:col-span-2">
        <h2 className="mb-3 text-lg font-bold">🗂️ Riwayat chat</h2>
        {riwayat.length === 0 ? (
          <p className="text-sm text-gray-500">Belum ada.</p>
        ) : (
          <ul className="divide-y text-sm">
            {riwayat.map((b) => (
              <li key={b.id} className="flex items-start gap-3 py-2">
                <button
                  className="min-w-0 flex-1 text-left hover:text-navy"
                  onClick={() => tampilkan(b)}
                >
                  <span className="block truncate font-medium">{b.pesan}</span>
                  <span className="text-xs text-gray-500">
                    {formatTanggal(b.dibuat_pada)} ·{" "}
                    {LABEL_NIAT[b.niat] ?? b.niat}
                    {b.perlu_admin && " · ⚠️ perlu dicek"}
                  </span>
                </button>
                <button
                  className="text-xs text-red-600 hover:underline"
                  onClick={() => hapus(b.id)}
                >
                  Hapus
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
