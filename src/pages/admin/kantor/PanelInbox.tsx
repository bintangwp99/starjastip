import { SITUS } from '../../../config/toko';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { useToast } from '../../../context/ToastContext';
import { panggilFungsi } from '../../../lib/fungsi';
import { pesanError, supabase } from '../../../lib/supabase';
import type { PercakapanWa, PesanWa } from '../../../lib/types';
import GambarWa from '../../../components/GambarWa';
import { formatTanggal, linkWa } from '../../../lib/util';

const JENDELA = 24 * 3600_000;
const LABEL_NIAT: Record<string, string> = {
  tanya_produk: 'Tanya produk',
  cara_pesan: 'Cara pesan',
  status_pesanan: 'Status pesanan',
  pembayaran: 'Pembayaran',
  keluhan: 'Keluhan',
  lainnya: 'Lainnya',
};

const jam = (iso: string) => new Date(iso).toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' });
const tampilNomor = (no: string) => (no.startsWith('62') ? `+62 ${no.slice(2)}` : no);
const sisaJendela = (pc: PercakapanWa) => (pc.terakhir_masuk_pada ? new Date(pc.terakhir_masuk_pada).getTime() + JENDELA - Date.now() : -1);

function Centang({ p }: { p: PesanWa }) {
  if (p.arah !== 'keluar') return null;
  if (p.status === 'gagal') return <span title={p.error ?? ''}>⚠️</span>;
  if (p.status === 'antri' || p.status === 'mengirim') return <span title="Menunggu dikirim bot">⏳</span>;
  if (p.status === 'dibaca') return <span className="text-sky-300">✓✓</span>;
  if (p.status === 'diterima') return <span>✓✓</span>;
  return <span>✓</span>;
}

interface StatusBot {
  status: string;
  qr: string | null;
  nomor: string | null;
  catatan: string | null;
  diperbarui_pada: string;
  balas_otomatis?: boolean;
  cek_bayar_otomatis?: boolean;
}

/** Status bot whatsapp-web.js (jika dipakai): terhubung / perlu scan QR / mati. */
function StatusBotWa({ onOtomatis }: { onOtomatis: (aktif: boolean) => void }) {
  const toast = useToast();
  const { peran } = useAuth();
  const [st, setSt] = useState<StatusBot | null>(null);
  const [mengubah, setMengubah] = useState(false);
  useEffect(() => {
    let aktif = true;
    const muat = async () => {
      const { data } = await supabase.from('status_wa_bot').select('*').eq('id', 1).maybeSingle();
      if (aktif) {
        setSt((data as StatusBot) ?? null);
        onOtomatis((data as StatusBot | null)?.balas_otomatis === true);
      }
    };
    muat();
    const t = setInterval(muat, 10_000);
    return () => {
      aktif = false;
      clearInterval(t);
    };
  }, [onOtomatis]);
  if (!st) return null; // tabel/bot belum dipakai (jalur resmi)
  const otomatis = st.balas_otomatis === true;
  async function ubahOtomatis() {
    if (!st) return;
    setMengubah(true);
    const { error } = await supabase.from('status_wa_bot').update({ balas_otomatis: !otomatis }).eq('id', 1);
    setMengubah(false);
    if (error) {
      toast(
        error.message.includes('balas_otomatis') ? 'Jalankan ulang supabase/wa-bot.sql di SQL Editor dulu.' : pesanError(error),
        'error',
      );
      return;
    }
    setSt({ ...st, balas_otomatis: !otomatis });
    onOtomatis(!otomatis);
    toast(!otomatis ? 'Nadia sekarang membalas chat WA otomatis' : 'Balas otomatis dimatikan — Nadia hanya menyiapkan draf');
  }
  const cekBayar = st.cek_bayar_otomatis !== false;
  async function ubahCekBayar() {
    if (!st) return;
    setMengubah(true);
    const { error } = await supabase.from('status_wa_bot').update({ cek_bayar_otomatis: !cekBayar }).eq('id', 1);
    setMengubah(false);
    if (error) {
      toast(error.message.includes('cek_bayar') ? 'Jalankan supabase/bukti-bayar.sql di SQL Editor dulu.' : pesanError(error), 'error');
      return;
    }
    setSt({ ...st, cek_bayar_otomatis: !cekBayar });
    toast(!cekBayar ? 'Rani mengecek bukti bayar otomatis' : 'Cek bukti bayar otomatis dimatikan');
  }
  const hidup = Date.now() - new Date(st.diperbarui_pada).getTime() < 90_000;
  const status = !hidup ? 'mati' : st.status;
  const gaya: Record<string, string> = {
    terhubung: 'bg-green-50 text-green-800',
    qr: 'bg-amber-50 text-amber-900',
    terputus: 'bg-red-50 text-red-800',
    mati: 'bg-gray-100 text-gray-700',
  };
  return (
    <div className={`kartu mb-3 flex flex-wrap items-center gap-4 p-4 text-sm ${gaya[status] ?? gaya.mati}`}>
      <div className="min-w-[220px] flex-1">
        <p className="font-bold">
          {status === 'terhubung' && `🟢 Bot WhatsApp terhubung${st.nomor ? ` (${st.nomor})` : ''}`}
          {status === 'qr' && '📱 Bot menunggu scan QR'}
          {status === 'terputus' && '🔴 Bot terputus dari WhatsApp'}
          {status === 'mati' && '⚪ Bot WhatsApp tidak menyala'}
        </p>
        <p className="text-xs opacity-80">
          {status === 'qr' && 'Buka WhatsApp Business di HP → Setelan → Perangkat tertaut → Tautkan perangkat, lalu scan QR di samping.'}
          {status === 'mati' &&
            'Nyalakan bot di komputer: buka folder wa-bot lalu jalankan "npm start". Balasan yang dikirim akan menunggu di antrean.'}
          {status === 'terputus' && (st.catatan || 'Jalankan ulang bot; jika diminta, scan QR lagi.')}
          {status === 'terhubung' &&
            'Jalur tidak resmi (whatsapp-web.js): bot hanya membalas pembeli yang chat duluan, dengan jeda seperti manusia.'}
        </p>
      </div>
      {status === 'qr' && st.qr && <img src={st.qr} alt="QR WhatsApp" className="h-40 w-40 rounded-lg bg-white p-1" />}
      {'balas_otomatis' in st && (
        <div className="w-full border-t border-black/10 pt-3">
          <button
            type="button"
            onClick={ubahOtomatis}
            disabled={mengubah || peran !== 'admin'}
            title={peran !== 'admin' ? 'Hanya admin yang bisa mengubah' : undefined}
            className={`${otomatis ? 'btn-utama' : 'btn-garis'} text-sm`}
            aria-pressed={otomatis}
          >
            🤖 Nadia balas otomatis: {otomatis ? 'ON' : 'OFF'}
          </button>
          {'cek_bayar_otomatis' in st && (
            <button
              type="button"
              onClick={ubahCekBayar}
              disabled={mengubah || peran !== 'admin'}
              title={peran !== 'admin' ? 'Hanya admin yang bisa mengubah' : undefined}
              className={`${cekBayar ? 'btn-emas' : 'btn-garis'} ml-2 text-sm`}
              aria-pressed={cekBayar}
            >
              🧾 Rani cek bukti bayar: {cekBayar ? 'ON' : 'OFF'}
            </button>
          )}
          <p className="mt-2 text-xs opacity-80">
            {otomatis
              ? 'Nadia langsung membalas chat teks beberapa detik setelah pembeli selesai mengetik. Keluhan juga dibalas langsung (tercatat di log untuk ditindaklanjuti). Hanya harga yang tidak cocok dengan website atau kiriman gambar/suara/file yang tetap jadi draf.'
              : 'Nadia hanya menyiapkan draf; balasan terkirim setelah Anda klik Kirim.'}
          </p>
          {cekBayar && 'cek_bayar_otomatis' in st && (
            <p className="mt-1 text-xs opacity-80">
              🧾 Gambar bukti bayar dibaca AI: jika nominal SAMA PERSIS dengan total pesanan pembeli itu & penerimanya merchant QRIS toko, status otomatis jadi
              <b> Sudah dibayar</b> dan pembeli diberi ucapan terima kasih. Selain itu Anda diberi tahu untuk cek manual. Tetap cocokkan dengan mutasi QRIS
              sebelum belanja.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/** NADIA di Kotak Masuk WhatsApp: chat masuk realtime, draf otomatis, kirim lewat API resmi. */
export default function PanelInbox({ onSibuk }: { onSibuk: (sibuk: boolean) => void }) {
  const toast = useToast();
  const [daftar, setDaftar] = useState<PercakapanWa[]>([]);
  const [pesan, setPesan] = useState<PesanWa[]>([]);
  const [pilih, setPilih] = useState<string | null>(null);
  const [teks, setTeks] = useState('');
  const [memuat, setMemuat] = useState(true);
  const [belumSiap, setBelumSiap] = useState(false);
  const [menyusun, setMenyusun] = useState(false);
  const [mengirim, setMengirim] = useState(false);
  const [cari, setCari] = useState('');
  const [otomatisOn, setOtomatisOn] = useState(false);
  const bawah = useRef<HTMLDivElement>(null);
  const sudahMinta = useRef(new Set<string>()); // cegah draf otomatis berulang untuk pesan yang sama

  const muatDaftar = useCallback(async () => {
    const { data, error } = await supabase.from('percakapan_wa').select('*').order('terakhir_pada', { ascending: false }).limit(100);
    setMemuat(false);
    if (error) {
      if (/percakapan_wa/.test(error.message)) setBelumSiap(true);
      else toast(pesanError(error), 'error');
      return;
    }
    setDaftar(data as PercakapanWa[]);
  }, [toast]);

  const muatPesan = useCallback(async (id: string) => {
    const { data } = await supabase.from('pesan_wa').select('*').eq('percakapan_id', id).order('dibuat_pada').limit(300);
    setPesan((data as PesanWa[]) ?? []);
  }, []);

  useEffect(() => {
    muatDaftar();
  }, [muatDaftar]);

  // Realtime: chat baru & perubahan status langsung muncul.
  const pilihRef = useRef(pilih);
  pilihRef.current = pilih;
  useEffect(() => {
    const kanal = supabase
      .channel('kotak-masuk-wa')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'percakapan_wa' }, (e) => {
        const baru = e.new as PercakapanWa;
        if (e.eventType === 'DELETE') return void setDaftar((d) => d.filter((x) => x.id !== (e.old as PercakapanWa).id));
        setDaftar((d) => [baru, ...d.filter((x) => x.id !== baru.id)].sort((a, b) => b.terakhir_pada.localeCompare(a.terakhir_pada)));
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pesan_wa' }, (e) => {
        const m = e.new as PesanWa;
        if (m.percakapan_id !== pilihRef.current) return;
        setPesan((p) => (p.some((x) => x.id === m.id) ? p.map((x) => (x.id === m.id ? m : x)) : [...p, m]));
      })
      .subscribe();
    return () => {
      supabase.removeChannel(kanal);
    };
  }, []);

  const pc = daftar.find((x) => x.id === pilih) ?? null;

  // Buka percakapan: muat pesan & tandai sudah dibaca.
  useEffect(() => {
    if (!pilih) return;
    muatPesan(pilih);
    supabase
      .from('percakapan_wa')
      .update({ belum_dibaca: 0 })
      .eq('id', pilih)
      .then(() => {});
  }, [pilih, muatPesan]);

  // Draf dari Nadia mengikuti percakapan terpilih.
  useEffect(() => {
    setTeks(pc?.draf ?? '');
  }, [pc?.id, pc?.draf]);

  useEffect(() => {
    bawah.current?.scrollIntoView({ block: 'end' });
  }, [pesan.length, pilih]);

  // Rani mengecek (ulang) gambar bukti bayar; hasilnya jadi draf + status pesanan berubah jika cocok.
  const [cekBukti, setCekBukti] = useState<number | null>(null);
  async function mintaCekBukti(p: PesanWa) {
    setCekBukti(p.id);
    onSibuk(true);
    const { data, error } = await panggilFungsi<{ bukti: string; alasan: string | null; kode: string | null }>('kantor-ai', {
      aksi: 'cek_bukti',
      pesan_id: p.id,
      situs: SITUS,
    });
    onSibuk(false);
    setCekBukti(null);
    if (error || !data) return toast(`Rani: ${error ?? 'gagal mengecek bukti'}`, 'error');
    if (data.bukti === 'lunas') toast(`✅ ${data.kode} LUNAS — status diubah ke "Sudah dibayar". Draf terima kasih siap dikirim.`);
    else toast(`🧾 Perlu dicek manual: ${data.alasan ?? '-'}`, 'error');
    muatDaftar();
  }

  const mintaDraf = useCallback(
    async (id: string) => {
      setMenyusun(true);
      onSibuk(true);
      const { data, error } = await panggilFungsi<{ percakapan: PercakapanWa }>('kantor-ai', {
        aksi: 'wa_draf',
        percakapan_id: id,
        situs: SITUS,
      });
      setMenyusun(false);
      onSibuk(false);
      if (error || !data) return toast(error ?? 'Nadia gagal menyiapkan draf', 'error');
      setDaftar((d) => d.map((x) => (x.id === id ? data.percakapan : x)));
    },
    [onSibuk, toast],
  );

  // Draf otomatis: pesan terakhir dari pembeli, belum ada draf untuknya, masih dalam 24 jam.
  const terakhir = pesan[pesan.length - 1];
  useEffect(() => {
    if (!pc || !terakhir || terakhir.percakapan_id !== pc.id || terakhir.arah !== 'masuk' || menyusun) return;
    const kunci = terakhir.wa_message_id ?? String(terakhir.id);
    if (pc.draf_untuk === terakhir.wa_message_id || sudahMinta.current.has(kunci) || sisaJendela(pc) <= 0) return;
    // Mode otomatis ON: Nadia di server sedang menanganinya — jangan berebut kuota AI untuk chat yang baru masuk.
    if (otomatisOn && Date.now() - new Date(terakhir.dibuat_pada).getTime() < 3 * 60_000) return;
    sudahMinta.current.add(kunci);
    mintaDraf(pc.id);
  }, [pc, terakhir, menyusun, mintaDraf, otomatisOn]);

  async function kirim() {
    if (!pc || !teks.trim()) return;
    setMengirim(true);
    const { data, error } = await panggilFungsi<{ pesan: PesanWa }>('kantor-ai', {
      aksi: 'wa_kirim',
      percakapan_id: pc.id,
      isi: teks.trim(),
    });
    setMengirim(false);
    if (error || !data) return toast(error ?? 'Gagal mengirim', 'error');
    setPesan((p) => (p.some((x) => x.id === data.pesan.id) ? p : [...p, data.pesan]));
    setTeks('');
    toast('Terkirim lewat WhatsApp ✅');
  }

  const tersaring = useMemo(() => {
    const q = cari.trim().toLowerCase();
    return q ? daftar.filter((x) => `${x.nama ?? ''} ${x.no_wa} ${x.pesan_terakhir ?? ''}`.toLowerCase().includes(q)) : daftar;
  }, [daftar, cari]);

  if (memuat) return <p className="kartu p-5 text-sm text-gray-500">Membuka kotak masuk...</p>;
  if (belumSiap)
    return (
      <div className="kartu space-y-2 p-5 text-sm">
        <p className="font-semibold">📥 Kotak Masuk WhatsApp belum disiapkan.</p>
        <p className="text-gray-600">
          Jalankan <code>supabase/wa-inbox.sql</code> di SQL Editor, deploy Edge Function <code>wa-webhook</code>, lalu sambungkan nomor di
          Meta (lihat README bagian WhatsApp).
        </p>
      </div>
    );

  const sisa = pc ? sisaJendela(pc) : -1;

  return (
    <>
      <StatusBotWa onOtomatis={setOtomatisOn} />
      <div className="kartu grid overflow-hidden md:grid-cols-[300px_1fr]" style={{ minHeight: 520 }}>
        {/* Daftar percakapan */}
        <aside className={`border-r ${pilih ? 'hidden md:block' : ''}`}>
          <div className="border-b p-3">
            <input className="input" placeholder="Cari nama / nomor / pesan" value={cari} onChange={(e) => setCari(e.target.value)} />
          </div>
          {tersaring.length === 0 ? (
            <p className="p-4 text-sm text-gray-500">Belum ada chat WhatsApp. Chat pembeli akan muncul di sini secara langsung.</p>
          ) : (
            <ul className="max-h-[560px] divide-y overflow-y-auto">
              {tersaring.map((x) => {
                const aktif = sisaJendela(x) > 0;
                return (
                  <li key={x.id}>
                    <button
                      onClick={() => setPilih(x.id)}
                      className={`flex w-full gap-3 px-3 py-2.5 text-left hover:bg-navy-soft ${pilih === x.id ? 'bg-navy-soft' : ''}`}
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-green-100 text-lg">💬</span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <b className="truncate text-sm">{x.nama || tampilNomor(x.no_wa)}</b>
                          <span className="shrink-0 text-[11px] text-gray-400">{jam(x.terakhir_pada)}</span>
                        </span>
                        <span className="flex items-center gap-2">
                          <span className="truncate text-xs text-gray-500">{x.pesan_terakhir}</span>
                          {x.belum_dibaca > 0 && (
                            <span className="ml-auto rounded-full bg-green-600 px-1.5 text-[10px] font-bold text-white">
                              {x.belum_dibaca}
                            </span>
                          )}
                          {x.draf && !x.belum_dibaca && <span className="ml-auto text-[10px] font-semibold text-emas-dark">draf</span>}
                        </span>
                        {!aktif && x.terakhir_masuk_pada && <span className="text-[10px] text-gray-400">lewat 24 jam</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>

        {/* Isi percakapan */}
        {!pc ? (
          <div className="hidden items-center justify-center p-6 text-sm text-gray-500 md:flex">Pilih percakapan di kiri.</div>
        ) : (
          <section className="flex min-h-0 flex-col">
            <header className="flex flex-wrap items-center gap-2 border-b p-3">
              <button className="btn-halus md:hidden" onClick={() => setPilih(null)}>
                ←
              </button>
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">{pc.nama || tampilNomor(pc.no_wa)}</p>
                <p className="text-xs text-gray-500">{tampilNomor(pc.no_wa)}</p>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${sisa > 0 ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'}`}
              >
                {sisa > 0 ? `Bisa dibalas s/d ${jam(new Date(Date.now() + sisa).toISOString())}` : 'Lewat 24 jam — balas dari HP'}
              </span>
              <a className="btn-halus text-xs" href={linkWa(pc.no_wa)} target="_blank" rel="noopener noreferrer">
                Buka di WA
              </a>
            </header>

            <div className="max-h-[420px] min-h-[260px] flex-1 space-y-2 overflow-y-auto bg-[#efe7dd] p-4">
              {pesan.map((p) => (
                <div key={p.id} className={`flex ${p.arah === 'keluar' ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[80%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm shadow-sm ${
                      p.arah === 'keluar' ? 'rounded-br-sm bg-navy text-white' : 'rounded-bl-sm bg-white text-gray-800'
                    }`}
                  >
                    {p.media_path && <GambarWa path={p.media_path} />}
                    {p.media_path && p.arah === 'masuk' && (
                      <button
                        type="button"
                        className="mb-1 block rounded-full bg-emas/20 px-3 py-1 text-xs font-semibold text-navy hover:bg-emas/40 disabled:opacity-60"
                        onClick={() => mintaCekBukti(p)}
                        disabled={cekBukti !== null}
                      >
                        {cekBukti === p.id ? 'Rani sedang mengecek...' : '🧾 Minta Rani cek bukti bayar'}
                      </button>
                    )}
                    {p.media_path ? p.isi.replace(/^\[Gambar\]\s*/, '') : p.isi}
                    <span
                      className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${p.arah === 'keluar' ? 'text-white/70' : 'text-gray-400'}`}
                    >
                      {p.sumber === 'aplikasi' && <span>dari HP ·</span>}
                      {p.sumber === 'template' && <span>otomatis ·</span>}
                      {formatTanggal(p.dibuat_pada)} <Centang p={p} />
                    </span>
                    {p.status === 'gagal' && p.error && <span className="block text-[11px] text-red-200">{p.error}</span>}
                  </div>
                </div>
              ))}
              <div ref={bawah} />
            </div>

            {/* Draf Nadia & kirim */}
            <div className="space-y-2 border-t p-3">
              {menyusun ? (
                <p className="text-sm text-gray-500">💬 Nadia sedang menyiapkan draf balasan...</p>
              ) : (
                pc.draf && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-navy">Draf Nadia</span>
                    {pc.draf_niat && (
                      <span className="rounded-full bg-navy-light px-2 py-0.5">{LABEL_NIAT[pc.draf_niat] ?? pc.draf_niat}</span>
                    )}
                    {pc.draf_perlu_admin && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-800">⚠️ Perlu dicek</span>
                    )}
                  </div>
                )
              )}
              {(pc.draf_catatan || pc.draf_peringatan.length > 0) && pc.draf && (
                <div className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900">
                  {pc.draf_catatan && <p>{pc.draf_catatan}</p>}
                  {pc.draf_peringatan.map((x) => (
                    <p key={x}>• {x}</p>
                  ))}
                </div>
              )}
              <textarea
                className="input"
                rows={4}
                maxLength={4000}
                placeholder={
                  sisa > 0
                    ? 'Tulis balasan, atau pakai draf dari Nadia...'
                    : 'Lewat 24 jam: aturan WhatsApp hanya mengizinkan pesan template.'
                }
                value={teks}
                disabled={sisa <= 0}
                onChange={(e) => setTeks(e.target.value)}
              />
              <div className="flex flex-wrap gap-2">
                <button className="btn-utama" onClick={kirim} disabled={mengirim || !teks.trim() || sisa <= 0}>
                  {mengirim ? 'Mengirim...' : '📤 Kirim via WhatsApp'}
                </button>
                <button className="btn-halus" onClick={() => mintaDraf(pc.id)} disabled={menyusun || sisa <= 0}>
                  {menyusun ? 'Nadia mengetik...' : '💬 Minta Nadia buat draf'}
                </button>
              </div>
              <p className="text-[11px] text-gray-400">
                Pesan dikirim atas nama toko lewat jalur yang aktif (API resmi atau bot). Jika mode “Nadia balas otomatis” ON, chat
                yang aman dibalas sendiri oleh Nadia; selain itu selalu lewat tombol Anda.
              </p>
            </div>
          </section>
        )}
      </div>
    </>
  );
}
