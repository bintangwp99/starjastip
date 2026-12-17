import { SITUS, DOMAIN } from '../../../config/toko';
import { useRef, useState } from 'react';
import Modal from '../../../components/Modal';
import StorySlide, { LEBAR_STORY, TINGGI_STORY } from '../../../components/StorySlide';
import { LABEL_STATUS_KONTEN, PENGERJA } from '../../../config/kantorAi';
import { useToast } from '../../../context/ToastContext';
import type { GayaPoster, Produk, SlideDesain, TemaWarna, TugasKonten } from '../../../lib/types';
import PanelVideo from './PanelVideo';

const SKALA = 0.25; // pratinjau 270×480

const URUTAN_TEMA: TemaWarna[] = ['navy', 'gurun', 'emas', 'malam', 'pistachio', 'krem', 'cokelat', 'ungu', 'merah'];
const URUTAN_GAYA: GayaPoster[] = ['nota', 'hero', 'tiket', 'promo', 'koran', 'kolase', 'wanted', 'sorotan', 'chat', 'majalah', 'kartu', 'klasik'];

export const tglTayang = (t: string) =>
  new Date(`${t}T12:00:00+07:00`).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' });

async function unduhPng(el: HTMLElement, namaFile: string) {
  const { toPng } = await import('html-to-image'); // dimuat hanya saat diperlukan
  const url = await toPng(el, { width: LEBAR_STORY, height: TINGGI_STORY, pixelRatio: 1, cacheBust: true });
  const a = document.createElement('a');
  a.href = url;
  a.download = namaFile;
  a.click();
}

interface Props {
  tugas: TugasKonten;
  produkMap: Map<number, Produk>;
  sibuk: boolean;
  onKerjakan: () => void;
  onUbah: (ubah: Partial<TugasKonten>) => Promise<boolean>;
  onHapus: () => void;
  /** Raka sedang menyusun video (untuk animasi kantor). */
  onRaka: (sibuk: boolean) => void;
  onTugasBaru: (t: TugasKonten) => void;
}

export default function DetailKonten({ tugas: t, produkMap, sibuk, onKerjakan, onUbah, onHapus, onRaka, onTugasBaru }: Props) {
  const toast = useToast();
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  const [mengunduh, setMengunduh] = useState(false);
  const [bukaRevisi, setBukaRevisi] = useState(false);
  const [catatan, setCatatan] = useState('');
  const [bukaHapus, setBukaHapus] = useState(false);

  // Konten dengan kode referal → link otomatis memasang kode di checkout.
  const kodeRef = t.desain?.kupon?.kode ?? t.kode_referal ?? null;
  const linkUrl = `${SITUS}${t.jadwal?.link_tujuan === 'katalog' ? '/katalog' : '/'}${kodeRef ? `?ref=${encodeURIComponent(kodeRef)}` : ''}`;
  const slides = t.desain?.slides ?? [];
  const maskotOn = t.desain?.maskot !== false;

  /** Ganti tampilan satu slide (tema warna, dan gaya untuk poster) lalu simpan. */
  async function gantiTampilan(i: number) {
    if (!t.desain) return;
    const s = slides[i];
    const tema = URUTAN_TEMA[(URUTAN_TEMA.indexOf(s.tema_warna) + 1) % URUTAN_TEMA.length];
    // Poster: gaya ikut berganti setiap 2 tema agar kombinasinya beragam.
    const gaya: GayaPoster | undefined =
      s.tata_letak === 'poster' ? URUTAN_GAYA[(URUTAN_GAYA.indexOf(s.gaya ?? 'klasik') + 1) % URUTAN_GAYA.length] : s.gaya;
    const baru: SlideDesain[] = slides.map((x, j) => (j === i ? { ...x, tema_warna: tema, gaya } : x));
    await onUbah({ desain: { ...t.desain, slides: baru } });
  }
  const pengerja = PENGERJA[t.status];

  const salin = async (teks: string, label: string) => {
    try {
      await navigator.clipboard.writeText(teks);
      toast(`${label} disalin`);
    } catch {
      toast('Gagal menyalin', 'error');
    }
  };

  async function unduhSemua() {
    setMengunduh(true);
    try {
      for (let i = 0; i < slides.length; i++) {
        const el = refs.current[i];
        if (el) await unduhPng(el, `story-${t.tanggal_tayang}-${i + 1}.png`);
      }
      toast(`${slides.length} slide diunduh`);
    } catch {
      toast('Gagal membuat gambar. Coba lagi atau screenshot pratinjau.', 'error');
    }
    setMengunduh(false);
  }

  return (
    <section className="kartu space-y-6 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-emas-dark">
            {tglTayang(t.tanggal_tayang)} · {t.jam_tayang} WIB · {t.tujuan}
          </p>
          <h2 className="mt-1 text-xl font-bold">{t.tema}</h2>
          <p className="mt-1 text-sm text-gray-600">
            {LABEL_STATUS_KONTEN[t.status] ?? t.status}
            {t.kode_referal && <span className="ml-2 rounded-full bg-emas/20 px-2 py-0.5 text-xs font-bold text-emas-dark">🎟️ {t.kode_referal}</span>}
            {t.jumlah_slide === 1 && <span className="ml-2 rounded-full bg-navy/10 px-2 py-0.5 text-xs font-bold text-navy">🖼️ 1 poster</span>}
          </p>
          {t.brief && <p className="mt-2 text-sm text-gray-500">🧑‍💼 Brief Bima: {t.brief}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {pengerja && (
            <button className="btn-utama" onClick={onKerjakan} disabled={sibuk}>
              {sibuk ? 'Tim sedang bekerja...' : `▶ Lanjutkan (${pengerja})`}
            </button>
          )}
          {t.status === 'menunggu_persetujuan' && (
            <>
              <button className="btn-garis" onClick={() => setBukaRevisi(true)} disabled={sibuk}>
                ✏️ Minta Revisi
              </button>
              <button className="btn-emas" onClick={() => onUbah({ status: 'disetujui', catatan_revisi: null })} disabled={sibuk}>
                ✅ Setujui
              </button>
            </>
          )}
          {t.status === 'disetujui' && (
            <button className="btn-emas" onClick={() => onUbah({ status: 'diposting' })}>
              📤 Tandai Sudah Diposting
            </button>
          )}
          <button className="btn-halus text-red-600" onClick={() => setBukaHapus(true)} disabled={sibuk}>
            Hapus
          </button>
        </div>
      </div>

      {t.error && (
        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          ⚠️ {t.error} — klik <b>Lanjutkan</b> untuk mencoba lagi.
        </p>
      )}

      {t.pemeriksaan && (
        <div className={`rounded-xl p-4 text-sm ${t.pemeriksaan.lolos ? 'bg-green-50 text-green-900' : 'bg-amber-50 text-amber-900'}`}>
          <p className="font-semibold">
            🧑‍💼 Pemeriksaan Bima: {t.pemeriksaan.lolos ? 'Lolos' : 'Perlu dicek'} · skor {t.pemeriksaan.skor}/10
          </p>
          <p className="mt-1">{t.pemeriksaan.catatan}</p>
          {t.pemeriksaan.masalah.length > 0 && (
            <ul className="mt-2 list-disc pl-5">
              {t.pemeriksaan.masalah.map((m, i) => (
                <li key={i}>{m}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {slides.length > 0 && (
        <div>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold">🎨 Desain Story (Arka)</h3>
            <button className="btn-garis" onClick={unduhSemua} disabled={mengunduh}>
              {mengunduh ? 'Membuat gambar...' : '⬇️ Unduh semua slide (PNG)'}
            </button>
          </div>
          {t.desain?.konsep && <p className="mb-3 text-sm text-gray-500">{t.desain.konsep}</p>}
          <div className="flex gap-4 overflow-x-auto pb-2">
            {slides.map((s, i) => (
              <div key={i} className="shrink-0">
                <div
                  className="overflow-hidden rounded-2xl shadow-kartu"
                  style={{ width: LEBAR_STORY * SKALA, height: TINGGI_STORY * SKALA }}
                >
                  <div style={{ transform: `scale(${SKALA})`, transformOrigin: 'top left' }}>
                    <StorySlide
                      ref={(el) => {
                        refs.current[i] = el;
                      }}
                      slide={s}
                      produk={s.produk_ids.map((id) => produkMap.get(id)).filter((p): p is Produk => !!p)}
                      tanggal={t.tanggal_tayang}
                      teksLink={t.jadwal?.teks_stiker_link ?? ''}
                      domain={DOMAIN}
                      kupon={t.desain?.kupon ?? null}
                      maskot={maskotOn}
                    />
                  </div>
                </div>
                <p className="mt-1 text-center text-xs text-gray-500">
                  Slide {i + 1} · {s.tema_warna}
                  {s.tata_letak === 'poster' ? ` · ${s.gaya ?? 'klasik'}` : ''}
                </p>
                <button className="btn-halus mx-auto mt-1 block text-xs" onClick={() => gantiTampilan(i)} disabled={sibuk}>
                  🎲 Ganti tampilan
                </button>
              </div>
            ))}
          </div>
          <label className="mt-2 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={maskotOn} onChange={(e) => t.desain && onUbah({ desain: { ...t.desain, maskot: e.target.checked } })} />
            🧕 Tampilkan maskot <b>Kak Star</b> di desain
          </label>
          <p className="mt-1 text-xs text-gray-500">Harga & foto diambil langsung dari data produk website, bukan dikarang AI.</p>
        </div>
      )}

      <PanelVideo tugas={t} produkMap={produkMap} slideEl={() => refs.current} onSibuk={onRaka} onTugasBaru={onTugasBaru} />

      <div className="grid gap-6 lg:grid-cols-2">
        {t.naskah && (
          <div className="space-y-3 text-sm">
            <h3 className="font-bold">✍️ Naskah (Sekar)</h3>
            <p className="italic text-gray-600">Hook: “{t.naskah.hook}”</p>
            <ol className="list-decimal space-y-1 pl-5">
              {t.naskah.slides.map((s, i) => (
                <li key={i}>
                  <b>{s.judul}</b> — {s.isi}
                </li>
              ))}
            </ol>
            {!!t.naskah.drama?.length && (
              <div className="rounded-xl bg-amber-50 p-3">
                <p className="mb-1 font-semibold">🎭 Naskah drama untuk video</p>
                {t.naskah.drama.map((d, i) => (
                  <p key={i}>
                    <b>{d.siapa === 'star' ? 'Kak Star' : 'Teman'}:</b> {d.teks}
                  </p>
                ))}
              </div>
            )}
            <div className="rounded-xl bg-gray-50 p-3">
              <p className="whitespace-pre-wrap">{t.naskah.caption}</p>
              <p className="mt-2 text-navy">{t.naskah.hashtag.map((h) => (h.startsWith('#') ? h : `#${h}`)).join(' ')}</p>
              <button
                className="btn-halus mt-2"
                onClick={() =>
                  salin(`${t.naskah!.caption}\n\n${t.naskah!.hashtag.map((h) => (h.startsWith('#') ? h : `#${h}`)).join(' ')}`, 'Caption')
                }
              >
                📋 Salin caption
              </button>
            </div>
          </div>
        )}

        {t.jadwal && (
          <div className="space-y-3 text-sm">
            <h3 className="font-bold">📱 Persiapan Posting (Laras)</h3>
            <p>
              Tayang: <b>{tglTayang(t.jadwal.tanggal_tayang)}, {t.jadwal.jam_tayang} WIB</b>
            </p>
            <p>
              Stiker link: <b>“{t.jadwal.teks_stiker_link}”</b> →{' '}
              <button className="font-mono text-navy underline" onClick={() => salin(linkUrl, 'Link')}>
                {linkUrl}
              </button>
            </p>
            {t.jadwal.stiker_interaktif && <p>Stiker interaktif: {t.jadwal.stiker_interaktif}</p>}
            <ol className="list-decimal space-y-1 pl-5 text-gray-700">
              {t.jadwal.langkah_posting.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ol>
            <div className="rounded-xl bg-gray-50 p-3">
              <p className="text-xs font-semibold text-gray-500">Template balasan DM</p>
              <p className="mt-1 whitespace-pre-wrap">{t.jadwal.balasan_dm}</p>
              <button className="btn-halus mt-2" onClick={() => salin(t.jadwal!.balasan_dm, 'Balasan DM')}>
                📋 Salin balasan
              </button>
            </div>
          </div>
        )}
      </div>

      <Modal
        buka={bukaRevisi}
        judul="Minta revisi ke tim"
        onTutup={() => setBukaRevisi(false)}
        aksi={
          <button
            className="btn-utama"
            disabled={!catatan.trim()}
            onClick={async () => {
              if (await onUbah({ status: 'revisi', catatan_revisi: catatan.trim(), error: null })) {
                setBukaRevisi(false);
                setCatatan('');
              }
            }}
          >
            Kirim ke Sekar
          </button>
        }
      >
        <p className="mb-2">Tulis apa yang perlu diubah. Sekar, Arka, Laras & Bima akan mengerjakan ulang.</p>
        <textarea
          className="input"
          rows={4}
          placeholder="Mis. judul kurang menarik, tambahkan info stok terbatas, warnanya lebih banyak emas..."
          value={catatan}
          onChange={(e) => setCatatan(e.target.value)}
          maxLength={1000}
        />
      </Modal>

      <Modal
        buka={bukaHapus}
        judul="Hapus konten ini?"
        onTutup={() => setBukaHapus(false)}
        aksi={
          <button
            className="btn-bahaya"
            onClick={() => {
              setBukaHapus(false);
              onHapus();
            }}
          >
            Ya, hapus
          </button>
        }
      >
        Konten <b>{t.tema}</b> beserta naskah & desainnya akan dihapus permanen.
      </Modal>
    </section>
  );
}
