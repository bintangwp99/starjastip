import { DOMAIN } from '../../../config/toko';
import { useEffect, useRef, useState } from 'react';
import { LEBAR_STORY, TINGGI_STORY } from '../../../components/StorySlide';
import { useToast } from '../../../context/ToastContext';
import { panggilFungsi } from '../../../lib/fungsi';
import { narasiAdegan, siapkanSuara, type KlipSuara } from '../../../lib/suaraVideo';
import type { AdeganVideo, Produk, TugasKonten } from '../../../lib/types';
import {
  acakDari,
  DAFTAR_GAYA_VIDEO,
  durasiTotal,
  formatRekaman,
  gambarFrame,
  H,
  paletDunia,
  putar,
  siapkanAset,
  W,
  type AsetVideo,
} from '../../../lib/videoPromo';
import type { GayaVideo } from '../../../lib/types';
import type { Dunia3D } from '../../../lib/video3d';

const NAMA_GAYA: Record<GayaVideo, string> = { navy: '🌃 Navy + kota Dubai', malam: '✨ Malam berbintang', gurun: '🏜️ Senja gurun', emas: '👑 Emas glamor',
  pistachio: '🍫 Pistachio & cokelat',
  ungu: '💜 Ungu mewah',
  merah: '🎉 Merah promo',
};

const NAMA_ADEGAN: Record<string, string> = {
  pembuka: '🎬 Pembuka',
  produk: '🛍️ Produk',
  slide: '🖼️ Slide desain',
  kupon: '🎟️ Kupon kode',
  hitung_mundur: '⏳ Hitung mundur',
  penutup: '🔗 Ajakan pesan',
  drama: '🎭 Drama',
  chat: '💬 Chat WA',
  kuis: '❓ Kuis',
  nota: '🧾 Nota belanja',
  berita: '📺 Breaking news',
};

interface Props {
  tugas: TugasKonten;
  produkMap: Map<number, Produk>;
  /** Elemen slide desain Arka (untuk adegan "slide"). */
  slideEl: () => (HTMLDivElement | null)[];
  onSibuk: (sibuk: boolean) => void;
  onTugasBaru: (t: TugasKonten) => void;
}

/** RAKA — Animator Video: skenario dari AI, animasi & rekaman MP4 dibuat di browser. */
export default function PanelVideo({ tugas: t, produkMap, slideEl, onSibuk, onTugasBaru }: Props) {
  const toast = useToast();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const kendali = useRef<{ berhenti: () => void } | null>(null);
  const [arahan, setArahan] = useState('');
  const [menyusun, setMenyusun] = useState(false);
  const [memutar, setMemutar] = useState(false);
  const [merekam, setMerekam] = useState(false);
  const [progres, setProgres] = useState(0);
  const [maskot, setMaskot] = useState(true);
  const [mode3d, setMode3d] = useState(false);
  const dunia = useRef<Dunia3D | null>(null);
  const video = t.video ?? null;
  // Variasi tampilan: gaya warna (otomatis = pilihan Raka) & angka acak untuk tata letak/transisi.
  const [gayaPilih, setGayaPilih] = useState<GayaVideo | ''>('');
  const [acak, setAcak] = useState(() => acakDari(video?.dibuat_pada ?? t.id));
  const gaya: GayaVideo = gayaPilih || video?.gaya || DAFTAR_GAYA_VIDEO[acak % DAFTAR_GAYA_VIDEO.length];
  // Suara narasi (Gemini TTS). Adegan disalin dengan durasi yang disesuaikan panjang suara.
  const [suara, setSuara] = useState<{ adegan: AdeganVideo[]; klip: KlipSuara[] } | null>(null);
  const [pakaiSuara, setPakaiSuara] = useState(true);
  const [membuatSuara, setMembuatSuara] = useState<string | null>(null);
  const ctxAudio = useRef<AudioContext | null>(null);
  const aktifSuara = pakaiSuara && suara ? suara : null;
  const adeganPakai = aktifSuara?.adegan ?? video?.adegan ?? [];
  const total = video ? durasiTotal(adeganPakai) : 0;
  const mp4 = (formatRekaman(!!aktifSuara) ?? '').startsWith('video/mp4');

  // Skenario baru → suara lama tidak berlaku lagi.
  useEffect(() => setSuara(null), [video?.dibuat_pada]);

  useEffect(
    () => () => {
      kendali.current?.berhenti();
      dunia.current?.buang();
      dunia.current = null;
      void ctxAudio.current?.close();
    },
    [],
  );

  // Gambar diam (detik ke-1,6) sebagai pratinjau setiap kali tampilan diganti.
  useEffect(() => {
    if (!video || memutar || merekam) return;
    let batal = false;
    aset()
      .then((a) => {
        const c = canvasRef.current?.getContext('2d');
        if (!batal && c) gambarFrame(c, adeganPakai, a, 1.6);
      })
      .catch(() => undefined);
    return () => {
      batal = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [video, suara, pakaiSuara, gaya, acak, maskot, mode3d, memutar, merekam]);

  function gantiTampilan(ubah: () => void) {
    kendali.current?.berhenti();
    setMemutar(false);
    ubah();
  }

  async function mintaRaka() {
    setMenyusun(true);
    onSibuk(true);
    const { data, error } = await panggilFungsi<{ tugas: TugasKonten }>('kantor-ai', { aksi: 'video', tugas_id: t.id, arahan });
    onSibuk(false);
    setMenyusun(false);
    if (error || !data) return toast(`Raka: ${error ?? 'gagal menyusun video'}`, 'error');
    toast('Skenario video dari Raka siap 🎬');
    onTugasBaru(data.tugas);
  }

  function audio() {
    if (!ctxAudio.current) ctxAudio.current = new AudioContext();
    return ctxAudio.current;
  }

  async function buatSuara() {
    if (!video) return;
    gantiTampilan(() => undefined);
    setMembuatSuara('Menyiapkan...');
    onSibuk(true);
    try {
      const ctx = audio();
      await ctx.resume();
      const hasil = await siapkanSuara(video.adegan, produkMap, ctx, (n, dari) => setMembuatSuara(`Membuat suara ${n}/${dari}...`));
      setSuara(hasil);
      setPakaiSuara(true);
      toast('Suara narasi siap 🔊 Putar pratinjau untuk mendengar');
    } catch (e) {
      toast((e as Error).message || 'Gagal membuat suara', 'error');
    }
    onSibuk(false);
    setMembuatSuara(null);
  }

  /** Opsi suara untuk pemutar (null jika tanpa suara). */
  async function opsiSuara() {
    if (!aktifSuara) return null;
    const ctx = audio();
    await ctx.resume();
    return { ctx, klip: aktifSuara.klip };
  }

  async function aset(): Promise<AsetVideo> {
    const v = video!;
    const fotoProduk = await siapkanAset(adeganPakai, produkMap);
    const slide: HTMLCanvasElement[] = [];
    if (adeganPakai.some((a) => a.jenis === 'slide')) {
      const { toCanvas } = await import('html-to-image');
      for (const el of slideEl()) {
        if (el) slide.push(await toCanvas(el, { width: LEBAR_STORY, height: TINGGI_STORY, pixelRatio: 1, cacheBust: true }));
      }
    }
    let d: Dunia3D | null = null;
    if (mode3d) {
      // Three.js dimuat hanya saat Mode 3D dipakai
      if (!dunia.current) {
        const { Dunia3D } = await import('../../../lib/video3d');
        dunia.current = new Dunia3D();
      }
      d = dunia.current;
      d.siapkan(gaya, paletDunia(gaya), fotoProduk);
    }
    return {
      dunia: d,
      produk: produkMap,
      fotoProduk,
      slide,
      kupon: v.kupon ?? t.desain?.kupon ?? null,
      tanggal: t.tanggal_tayang,
      domain: DOMAIN,
      maskot,
      gaya,
      acak,
    };
  }

  async function pratinjau() {
    if (memutar) {
      kendali.current?.berhenti();
      setMemutar(false);
      return;
    }
    try {
      const a = await aset();
      const s = await opsiSuara();
      setMemutar(true);
      // Dengan suara: diputar sekali (suara tidak diulang), lalu berhenti sendiri.
      const k = putar(canvasRef.current!, adeganPakai, a, { ulang: !s, suara: s });
      kendali.current = k;
      if (s) void k.hasil.then(() => setMemutar(false));
    } catch {
      toast('Gagal memutar pratinjau', 'error');
    }
  }

  async function rekam() {
    kendali.current?.berhenti();
    setMemutar(false);
    setMerekam(true);
    setProgres(0);
    try {
      const a = await aset();
      const k = putar(canvasRef.current!, adeganPakai, a, { rekam: true, onProgres: setProgres, suara: await opsiSuara() });
      kendali.current = k;
      const blob = await k.hasil;
      if (blob) {
        const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `video-${t.tanggal_tayang}${t.kode_referal ? `-${t.kode_referal}` : ''}.${ext}`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
        toast(`Video ${ext.toUpperCase()} diunduh 🎬`);
      }
    } catch (e) {
      toast((e as Error).message || 'Gagal merekam video', 'error');
    }
    setMerekam(false);
  }

  if (!t.naskah && !t.desain?.slides?.length) return null;

  return (
    <div className="rounded-2xl border border-rose-100 bg-rose-50/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold">🎬 Video Promosi (Raka)</h3>
        {video && (
          <span className="text-xs text-gray-500">
            {video.adegan.length} adegan · ±{Math.round(total)} detik · 1080×1920
          </span>
        )}
      </div>

      <div className="mt-3 flex flex-col gap-4 sm:flex-row">
        <div className="shrink-0">
          <canvas
            ref={canvasRef}
            width={W}
            height={H}
            className="rounded-2xl bg-navy-deeper shadow-kartu"
            style={{ width: W * 0.25, height: H * 0.25 }}
          />
          {merekam && (
            <div className="mt-2 h-2 w-[270px] overflow-hidden rounded-full bg-gray-200">
              <div className="h-full bg-rose-500 transition-all" style={{ width: `${Math.round(progres * 100)}%` }} />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-3 text-sm">
          {video ? (
            <>
              <p className="text-gray-600">{video.konsep}</p>
              <ol className="space-y-1">
                {adeganPakai.map((a, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="w-32 shrink-0 text-xs font-semibold text-gray-500">
                      {NAMA_ADEGAN[a.jenis] ?? a.jenis} · {a.durasi}s
                    </span>
                    <span>
                      {a.jenis === 'produk' ? (
                        produkMap.get(a.produk_id)?.nama ?? a.teks
                      ) : a.jenis === 'slide' ? (
                        `Slide ${a.slide_ke}`
                      ) : a.jenis === 'drama' || a.jenis === 'chat' || a.jenis === 'kuis' ? (
                        <span className="block space-y-0.5">
                          {(a.dialog ?? []).map((d, j) => (
                            <span key={j} className="block">
                              <b>{a.jenis === 'kuis' ? (d.siapa === 'star' ? '✅' : '▫️') : a.jenis === 'chat' ? (d.siapa === 'star' ? 'Admin' : 'Pembeli') : d.siapa === 'star' ? 'Kak Star' : 'Teman'}:</b> {a.jenis === 'kuis' && j === 0 ? `${a.teks} → ${d.teks}` : d.teks}
                            </span>
                          ))}
                        </span>
                      ) : (
                        a.teks
                      )}
                      {a.jenis !== 'drama' && narasiAdegan(a, produkMap) && (
                        <span className="block text-xs italic text-gray-500">🔊 “{narasiAdegan(a, produkMap)}”</span>
                      )}
                    </span>
                  </li>
                ))}
              </ol>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <label className="font-semibold">Gaya:</label>
                <select
                  className="input w-auto py-1"
                  value={gayaPilih}
                  onChange={(e) => gantiTampilan(() => setGayaPilih(e.target.value as GayaVideo | ''))}
                  disabled={merekam}
                >
                  <option value="">Otomatis ({NAMA_GAYA[video.gaya ?? DAFTAR_GAYA_VIDEO[acak % DAFTAR_GAYA_VIDEO.length]]})</option>
                  {DAFTAR_GAYA_VIDEO.map((g) => (
                    <option key={g} value={g}>
                      {NAMA_GAYA[g]}
                    </option>
                  ))}
                </select>
                <button type="button" className="btn-halus" onClick={() => gantiTampilan(() => setAcak((n) => n + 1))} disabled={merekam}>
                  🎲 Acak tata letak & transisi
                </button>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={maskot}
                  onChange={(e) => {
                    kendali.current?.berhenti();
                    setMemutar(false);
                    setMaskot(e.target.checked);
                  }}
                  disabled={merekam}
                />
                🧕 Tampilkan maskot <b>Kak Star</b> (melambai, menunjuk produk, bersorak)
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={mode3d}
                  onChange={(e) => gantiTampilan(() => setMode3d(e.target.checked))}
                  disabled={merekam}
                />
                🎥 <b>Mode 3D</b> — panggung, tokoh & produk 3D dengan kamera bergerak (rekam di laptop agar lancar)
              </label>
              <div className="rounded-xl bg-white/70 p-3 ring-1 ring-rose-100">
                <div className="flex flex-wrap items-center gap-2">
                  <button className="btn-garis" onClick={buatSuara} disabled={!!membuatSuara || merekam}>
                    {membuatSuara ?? (suara ? '🔄 Buat ulang suara narasi' : '🔊 Buat suara narasi (AI)')}
                  </button>
                  {suara && (
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={pakaiSuara}
                        onChange={(e) => gantiTampilan(() => setPakaiSuara(e.target.checked))}
                        disabled={merekam}
                      />
                      Pakai suara di video
                    </label>
                  )}
                </div>
                <p className="mt-1 text-xs text-gray-500">
                  Kak Star membacakan narasi tiap adegan; drama dibacakan 2 suara (Kak Star & Teman). Suara dibuat Gemini TTS, durasi adegan
                  otomatis menyesuaikan panjang suara.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button className="btn-garis" onClick={pratinjau} disabled={merekam || !!membuatSuara}>
                  {memutar ? '⏸ Hentikan' : '▶ Putar pratinjau'}
                </button>
                <button className="btn-emas" onClick={rekam} disabled={merekam || !!membuatSuara}>
                  {merekam ? `Merekam... ${Math.round(progres * 100)}%` : `⬇️ Rekam & unduh ${mp4 ? 'MP4' : 'video'}`}
                </button>
              </div>
              <p className="text-xs text-gray-500">
                Perekaman berjalan real-time (±{Math.round(total)} detik) — jangan pindah tab selama merekam.
                {aktifSuara ? ' Video berisi suara narasi; musik latar bisa ditambahkan dari Instagram.' : ' Video tanpa suara; buat suara narasi di atas atau tambahkan musik dari Instagram.'}
                {!mp4 && ' Browser ini menyimpan dalam format WebM; untuk MP4 pakai Chrome/Edge versi terbaru atau Safari.'}
              </p>
            </>
          ) : (
            <p className="text-gray-600">
              Raka akan mengubah konten ini menjadi video animasi 12–20 detik: pembuka, produk bergerak, {t.desain?.kupon ? 'kupon kode referal, ' : ''}dan
              ajakan pesan. Harga, foto & kode diambil dari data website.
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <input
              className="input flex-1"
              placeholder="Arahan untuk Raka (opsional), mis. lebih cepat, tonjolkan coklat kunafa"
              value={arahan}
              maxLength={500}
              onChange={(e) => setArahan(e.target.value)}
            />
            <button className="btn-utama" onClick={mintaRaka} disabled={menyusun || merekam}>
              {menyusun ? 'Raka sedang menyusun...' : video ? '🔄 Buat ulang skenario' : '🎬 Minta Raka buat video'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
