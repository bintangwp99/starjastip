// =========================================================
// Edge Function: kantor-ai — "karyawan AI" STARJASTIP (Tahap 1–3)
//
//   Bima  (Manajer)      : rencana konten mingguan + pemeriksaan akhir
//   Sekar (Penulis)      : naskah IG Story + caption
//   Arka  (Desainer)     : tata letak slide story (dirender di website)
//   Laras (Admin Sosmed) : jadwal, stiker link, balasan DM siap pakai
//   Nadia (CS Chat)      : draf balasan chat pembeli (dikirim manual oleh admin)
//   Dimas (Analis)       : laporan penjualan + saran (angka dihitung dari database)
//   Putri (Riset Tren)   : momen kalender + data penjualan → ide konten
//   (Rani, Admin Pesanan, bekerja di website tanpa AI — lihat PanelPesanan.tsx)
//
// Aksi (POST JSON):
//   { aksi: 'rencana', jumlah: 1-7, mulai: 'YYYY-MM-DD', arahan?: string }
//   { aksi: 'kerjakan', tugas_id: uuid }   → menjalankan SATU langkah berikutnya
//   { aksi: 'balas_chat', pesan, kode_pesanan?, situs? }
//   { aksi: 'laporan', dari: 'YYYY-MM-DD', sampai: 'YYYY-MM-DD' }
//   { aksi: 'riset', catatan?: string }
//   { aksi: 'wa_draf', percakapan_id, situs? } · { aksi: 'wa_kirim', percakapan_id, isi } · { aksi: 'wa_otomatis', percakapan_id } (khusus bot, kunci rahasia)
//   { aksi: 'status_model' } · { aksi: 'reset_model' }
//
// Secrets (Supabase → Edge Functions → Secrets):
//   FREEMODEL_API_KEY   ← (UTAMA) kunci API dari freemodel.in (fm_...), dicoba PALING DULU
//   FREEMODEL_MODEL     ← (opsional) model FreeModel yang dicoba pertama; boleh beberapa dipisah koma,
//                          mis. claude-haiku-5.5,deepseek-v4.1-flash-1017
//   OPENROUTER_API_KEY  ← kunci API dari openrouter.ai/keys
//   OPENROUTER_MODEL    ← (opsional) model yang dicoba PERTAMA
//   OPENROUTER_MODEL_CADANGAN ← (opsional) model BERBAYAR, dipakai hanya jika
//                          kuota harian model gratis habis
//   GEMINI_API_KEY      ← (opsional, disarankan) Google Gemini gratis — aistudio.google.com/apikey
//   GROQ_API_KEY        ← (opsional) Groq gratis — console.groq.com/keys
// Tanpa kedua opsi itu, sistem otomatis berpindah-pindah antar model GRATIS
// (lihat bagian "ROTASI MODEL OTOMATIS").
// SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY otomatis tersedia.
//
// Harga TIDAK pernah dikarang AI: dihitung di sini dari tabel produk &
// pengaturan (rumus sama dengan buat_pesanan), lalu dicek ulang oleh Bima.
// =========================================================
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (status: number, data: unknown) =>
  new Response(JSON.stringify(data), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

function isiJwt(token: string): Record<string, unknown> {
  try {
    const b64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(b64.padEnd(Math.ceil(b64.length / 4) * 4, '=')));
  } catch {
    return {};
  }
}

// ---------------------------------------------------------
// Data toko
// ---------------------------------------------------------
type Db = SupabaseClient;

interface FaktaProduk {
  id: number;
  nama: string;
  kategori: string;
  deskripsi: string | null;
  label: string | null;
  stok: number;
  harga_aed: number;
  harga_jual: number; // Rupiah, sudah termasuk jastip
  ada_foto: boolean;
}

interface Tugas {
  id: string;
  tanggal_tayang: string;
  jam_tayang: string;
  tema: string;
  tujuan: string;
  produk_ids: number[];
  brief: string | null;
  status: string;
  naskah: Record<string, unknown> | null;
  desain: Record<string, unknown> | null;
  jadwal: Record<string, unknown> | null;
  kode_referal: string | null;
  jumlah_slide: number | null;
  video?: Record<string, unknown> | null;
  pemeriksaan: Record<string, unknown> | null;
  catatan_revisi: string | null;
}

/** Produk aktif + harga jual (rumus sama dengan fungsi SQL buat_pesanan). */
async function muatToko(db: Db) {
  const [{ data: produk, error: e1 }, { data: atur, error: e2 }, { data: batch }] = await Promise.all([
    db.from('produk').select('id,nama,kategori,deskripsi,label,stok,harga_aed,gambar_url').eq('aktif', true).order('id'),
    db.from('pengaturan').select('kunci,nilai'),
    db.from('batch').select('nama,tutup_pada').eq('aktif', true).order('tutup_pada', { ascending: false }).limit(1),
  ]);
  if (e1 || e2) throw new Error(`Gagal membaca data toko: ${(e1 ?? e2)!.message}`);
  const p = Object.fromEntries((atur ?? []).map((r: { kunci: string; nilai: number }) => [r.kunci, Number(r.nilai)]));
  const hargaJual = (aed: number) => {
    const modal = Math.round(aed * p.kurs_aed_idr * 100) / 100;
    const fee = Math.max((modal * p.fee_persen) / 100, p.fee_minimum);
    const bersih = Math.round((modal + fee) * 100) / 100;
    return Math.ceil(bersih / p.pembulatan) * p.pembulatan;
  };
  const daftar: FaktaProduk[] = (produk ?? []).map((r: Record<string, unknown>) => ({
    id: Number(r.id),
    nama: String(r.nama),
    kategori: String(r.kategori),
    deskripsi: (r.deskripsi as string) ?? null,
    label: (r.label as string) ?? null,
    stok: Number(r.stok),
    harga_aed: Number(r.harga_aed),
    harga_jual: hargaJual(Number(r.harga_aed)),
    ada_foto: !!r.gambar_url,
  }));
  const tutup = batch?.[0]?.tutup_pada ? new Date(batch[0].tutup_pada as string) : null;
  return { produk: daftar, tutup };
}

interface KodeAktif {
  kode: string;
  diskon_persen: number;
}

/** Kode referal aktif + persen diskon untuk pembeli (TANPA komisi/pemilik — itu rahasia internal). */
async function muatKode(db: Db): Promise<KodeAktif[]> {
  const { data } = await db.from('kode_referal').select('kode,diskon_persen').eq('aktif', true).order('kode');
  return (data ?? []).map((r: Record<string, unknown>) => ({ kode: String(r.kode), diskon_persen: Number(r.diskon_persen) }));
}

const teksKode = (k: KodeAktif[]) =>
  k.length ? k.map((x) => `- ${x.kode}: pembeli hemat ${x.diskon_persen}% dari subtotal`).join('\n') : '- (belum ada kode aktif)';

/** Ambil kode referal yang disebut di teks (mis. arahan pemilik). */
const kodeDisebut = (teks: string, k: KodeAktif[]) => k.filter((x) => new RegExp(`\\b${x.kode}\\b`, 'i').test(teks)).map((x) => x.kode);

const formatRp = (n: number) => 'Rp' + n.toLocaleString('id-ID');
const tglWib = (d: Date) => d.toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'full', timeStyle: 'short' });
const hariIniWib = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

function teksProduk(daftar: FaktaProduk[]) {
  return daftar
    .map(
      (p) =>
        `- id ${p.id} | ${p.nama} | ${p.kategori} | harga ${formatRp(p.harga_jual)} | stok ${p.stok}` +
        (p.label ? ` | label: ${p.label}` : '') +
        (p.deskripsi ? ` | ${p.deskripsi}` : ''),
    )
    .join('\n');
}

// ---------------------------------------------------------
// Prompt bersama — identitas usaha & aturan yang tidak boleh dilanggar
// ---------------------------------------------------------
function konteksToko(tutup: Date | null) {
  return `Kamu adalah karyawan AI di STARJASTIP, usaha jasa titip (jastip) oleh-oleh khas Uni Emirat Arab (UAE) untuk pembeli di Indonesia.

Fakta usaha:
- Sistem Pre-Order (PO) per batch. ${tutup ? `PO batch saat ini ditutup ${tglWib(tutup)} WIB.` : 'Saat ini belum ada batch PO yang dibuka.'}
- Barang dibeli langsung di toko di UAE dan dibawa sendiri oleh pemilik di bagasi, jadi TANPA ongkir internasional.
- Harga di website sudah termasuk biaya jastip. Pembayaran via QRIS. Pemesanan lewat website STARJASTIP.
- Pembeli kebanyakan orang Indonesia yang membuka Instagram dari HP.

Gaya bahasa: Bahasa Indonesia santai, hangat dan sopan, seperti admin olshop yang ramah. Emoji secukupnya. Kalimat pendek karena story hanya dilihat beberapa detik.

Aturan yang tidak boleh dilanggar:
- Harga HANYA boleh diambil persis dari daftar produk yang diberikan. Jangan mengarang harga, diskon, promo, gratis ongkir dalam negeri, stok, bonus, atau testimoni pembeli.
- Satu-satunya diskon yang ada adalah KODE REFERAL resmi yang disebut di tugas (dimasukkan pembeli saat checkout, persen hemat persis sesuai data). Jangan mengarang kode atau persen lain.
- Jangan membuat klaim kesehatan/medis, "pasti halal", "termurah", "paling murah se-Indonesia", atau sertifikasi yang tidak ada di data.
- Jangan menyebut nama toko jastip lain atau menjelekkan pihak lain.
- Jangan menjanjikan tanggal barang tiba.`;
}

// ---------------------------------------------------------
// Pemanggilan AI lewat OpenRouter + ROTASI MODEL OTOMATIS
//
// Urutan model yang dicoba:
//   0. FreeModel (UTAMA, jika FREEMODEL_API_KEY diisi) — FREEMODEL_MODEL dulu, lalu model lain di akun
//   1. OPENROUTER_MODEL (jika diisi)
//   2. Gemini / Groq (jika key-nya diisi)
//   3. openrouter/free + semua model gratis lain dari katalog OpenRouter (dicek tiap 1 jam)
//   4. OPENROUTER_MODEL_CADANGAN (opsional, model BERBAYAR — hanya jika diisi)
// Model yang kena limit / error / jawabannya rusak "diistirahatkan" sementara
// di tabel status_model_ai, lalu pekerjaan otomatis pindah ke model berikutnya.
// ---------------------------------------------------------
const MODEL_ROUTER = 'openrouter/free';
const KUNCI_AKUN = '__kuota_harian_gratis__'; // penanda kuota gratis akun habis
const BATAS_WAKTU_MS = 100_000; // tidak memulai model baru setelah ini (Edge Function dibatasi ±150 detik)
const BATAS_TOTAL_MS = 128_000; // semua percobaan model harus selesai sebelum ini
const BATAS_PERCOBAAN = 8;

let dbAi: Db; // diisi di awal setiap request
let modelTerakhir = ''; // model yang menjawab terakhir (untuk log)

/** Ambil objek JSON dari jawaban model (buang ```json ... ``` atau teks pembuka). */
function ambilJson(teks: string): unknown {
  const bersih = teks.replace(/```(?:json)?/gi, '').trim();
  try {
    return JSON.parse(bersih);
  } catch {
    const a = bersih.indexOf('{');
    const b = bersih.lastIndexOf('}');
    if (a >= 0 && b > a) return JSON.parse(bersih.slice(a, b + 1));
    throw new Error('bukan JSON');
  }
}

interface InfoModel {
  id: string;
  nama: string;
  konteks: number;
  json: boolean;
  gambar: boolean; // bisa membaca gambar (vision)
}
let cacheKatalog: { waktu: number; daftar: InfoModel[] } | null = null;

/** Katalog model gratis OpenRouter (endpoint publik, tanpa API key), disimpan 1 jam. */
async function katalogGratis(): Promise<InfoModel[]> {
  if (cacheKatalog && Date.now() - cacheKatalog.waktu < 3600_000) return cacheKatalog.daftar;
  try {
    const res = await fetch('https://openrouter.ai/api/v1/models', { signal: AbortSignal.timeout(15_000) });
    if (!res.ok) return cacheKatalog?.daftar ?? [];
    const { data } = await res.json();
    const daftar: InfoModel[] = ((data ?? []) as Record<string, any>[])
      .filter((m) => {
        const gratis = String(m.id).endsWith(':free') || (Number(m.pricing?.prompt) === 0 && Number(m.pricing?.completion) === 0);
        const keluar: string[] = m.architecture?.output_modalities ?? ['text'];
        const masuk: string[] = m.architecture?.input_modalities ?? ['text'];
        // Hanya model TEKS murni (buang model musik/gambar/suara seperti Lyria, TTS, image-gen).
        const teksSaja = keluar.length > 0 && keluar.every((x) => x === 'text');
        const bukanTeks = /lyria|music|audio|tts|speech|whisper|image|embed|guard|moderation/i.test(String(m.id));
        return (
          gratis && teksSaja && !bukanTeks && masuk.includes('text') && m.id !== MODEL_ROUTER && (m.context_length ?? 0) >= 16000
        );
      })
      .map((m) => {
        const sp: string[] = m.supported_parameters ?? [];
        return {
          id: String(m.id),
          nama: String(m.name ?? m.id),
          konteks: Number(m.context_length ?? 0),
          json: sp.includes('structured_outputs') || sp.includes('response_format'),
          gambar: ((m.architecture?.input_modalities ?? []) as string[]).includes('image'),
        };
      })
      // yang mendukung format JSON & konteks besar didahulukan
      .sort((a, b) => Number(b.json) - Number(a.json) || b.konteks - a.konteks);
    cacheKatalog = { waktu: Date.now(), daftar };
    return daftar;
  } catch {
    return cacheKatalog?.daftar ?? [];
  }
}

interface StatusModel {
  model: string;
  istirahat_sampai: string | null;
  alasan: string | null;
  sukses: number;
  gagal: number;
  terakhir_dipakai: string | null;
}

async function muatStatus(): Promise<Map<string, StatusModel>> {
  const { data } = await dbAi.from('status_model_ai').select('*');
  return new Map(((data ?? []) as StatusModel[]).map((r) => [r.model, r]));
}

const sedangIstirahat = (s?: StatusModel) => !!s?.istirahat_sampai && new Date(s.istirahat_sampai).getTime() > Date.now();

/** Catat hasil pemakaian model; istirahatMenit > 0 = jangan dipakai dulu selama itu. */
async function catatModel(model: string, berhasil: boolean, istirahatMenit = 0, alasan = '') {
  const { data: lama } = await dbAi.from('status_model_ai').select('sukses,gagal').eq('model', model).maybeSingle();
  await dbAi.from('status_model_ai').upsert({
    model,
    sukses: (lama?.sukses ?? 0) + (berhasil ? 1 : 0),
    gagal: (lama?.gagal ?? 0) + (berhasil ? 0 : 1),
    istirahat_sampai: istirahatMenit > 0 ? new Date(Date.now() + istirahatMenit * 60_000).toISOString() : null,
    alasan: berhasil ? null : alasan.slice(0, 300),
    terakhir_dipakai: new Date().toISOString(),
  });
}

/** Kuota harian gratis OpenRouter direset pukul 00:00 UTC (07:00 WIB). */
function menitSampaiReset() {
  const besok = new Date();
  besok.setUTCHours(24, 0, 0, 0);
  return Math.ceil((besok.getTime() - Date.now()) / 60_000) + 1;
}

// ---------------------------------------------------------
// Penyedia AI gratis tambahan (opsional, aktif jika API key-nya diisi di Secrets):
//   GEMINI_API_KEY → Google Gemini (aistudio.google.com/apikey) — kuota gratis harian jauh lebih besar
//   GROQ_API_KEY   → Groq (console.groq.com/keys) — sangat cepat, gratis tanpa kartu
//   FREEMODEL_API_KEY → FreeModel (freemodel.in) — penyedia UTAMA, banyak model
// Semuanya memakai format OpenAI-compatible, jadi cara panggilnya sama dengan OpenRouter.
// ---------------------------------------------------------
type Penyedia = 'freemodel' | 'openrouter' | 'gemini' | 'groq';
const PENYEDIA: Record<Penyedia, { url: string; kunci: string; label: string }> = {
  freemodel: { url: 'https://freemodel.in/v1', kunci: 'FREEMODEL_API_KEY', label: 'FreeModel' },
  openrouter: { url: 'https://openrouter.ai/api/v1', kunci: 'OPENROUTER_API_KEY', label: 'OpenRouter' },
  gemini: { url: 'https://generativelanguage.googleapis.com/v1beta/openai', kunci: 'GEMINI_API_KEY', label: 'Google Gemini' },
  groq: { url: 'https://api.groq.com/openai/v1', kunci: 'GROQ_API_KEY', label: 'Groq' },
};
const kunciPenyedia = (p: Penyedia) => Deno.env.get(PENYEDIA[p].kunci)?.trim() || '';

// Cadangan jika daftar model penyedia gagal diambil.
const MODEL_BAWAAN: Record<'gemini' | 'groq', string[]> = {
  gemini: ['gemini-flash-latest', 'gemini-flash-lite-latest'],
  groq: ['openai/gpt-oss-120b', 'llama-3.3-70b-versatile', 'openai/gpt-oss-20b'],
};
const cacheModelPenyedia = new Map<string, { waktu: number; daftar: string[] }>();

/** Daftar model teks dari Gemini/Groq (endpoint /models OpenAI-compatible), disimpan 1 jam. */
async function modelPenyedia(p: 'gemini' | 'groq'): Promise<string[]> {
  const kunci = kunciPenyedia(p);
  if (!kunci) return [];
  const cache = cacheModelPenyedia.get(p);
  if (cache && Date.now() - cache.waktu < 3600_000) return cache.daftar;
  let daftar: string[] = [];
  try {
    const res = await fetch(`${PENYEDIA[p].url}/models`, {
      headers: { Authorization: `Bearer ${kunci}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) {
      const ids = (((await res.json()).data ?? []) as { id: string }[]).map((m) => String(m.id).replace(/^models\//, ''));
      if (p === 'gemini') {
        // Model chat Gemini (flash dulu: kuota gratis paling besar), buang model gambar/suara/embedding/eksperimen.
        const skor = (id: string) => (/flash-lite/.test(id) ? 1 : /flash/.test(id) ? 0 : 2) + (/latest/.test(id) ? -0.5 : 0);
        daftar = ids
          .filter((id) => /^gemini-/.test(id) && !/image|tts|audio|live|embed|native|vision|robotics|computer|exp|thinking/.test(id))
          .sort((a, b) => skor(a) - skor(b) || b.localeCompare(a));
      } else {
        const suka = ['gpt-oss-120b', 'llama-3.3-70b', 'kimi', 'qwen', 'llama-4', 'gpt-oss-20b'];
        const skor = (id: string) => {
          const i = suka.findIndex((s) => id.includes(s));
          return i < 0 ? suka.length : i;
        };
        daftar = ids
          .filter((id) => !/whisper|tts|playai|orpheus|guard|distil|compound|allam|prompt|safeguard/.test(id))
          .sort((a, b) => skor(a) - skor(b));
      }
    }
  } catch {
    /* pakai cadangan */
  }
  if (!daftar.length) daftar = MODEL_BAWAAN[p];
  daftar = daftar.slice(0, 6);
  cacheModelPenyedia.set(p, { waktu: Date.now(), daftar });
  return daftar;
}

// ---------------------------------------------------------
// FreeModel (penyedia UTAMA). GET /v1/models butuh scope models:read;
// jika tidak bisa, pakai daftar model paket gratis di bawah.
// ---------------------------------------------------------
interface ModelFm {
  id: string;
  gambar: boolean;
  json: boolean;
  /** Model paket gratis (memakai "free tokens", bukan token paket). */
  gratis?: boolean;
}
const FM_BAWAAN: ModelFm[] = [
  { id: 'claude-haiku-5.5', gambar: true, json: true },
  { id: 'gpt-6.2-astra', gambar: true, json: true },
  { id: 'grok-4.7', gambar: true, json: true },
  { id: 'deepseek-v4.1-flash-1017', gambar: true, json: true },
  { id: 'glm-5.3-flash', gambar: false, json: true },
];
let cacheFm: { waktu: number; daftar: ModelFm[] } | null = null;

async function modelFreemodel(): Promise<ModelFm[]> {
  const kunci = kunciPenyedia('freemodel');
  if (!kunci) return [];
  if (cacheFm && Date.now() - cacheFm.waktu < 3600_000) return cacheFm.daftar;
  let daftar: ModelFm[] = [];
  try {
    const res = await fetch(`${PENYEDIA.freemodel.url}/models`, {
      headers: { Authorization: `Bearer ${kunci}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) {
      daftar = (((await res.json()).data ?? []) as Record<string, any>[])
        .map((m) => {
          const cap = m.capabilities;
          const punya = (x: string) => (Array.isArray(cap) ? cap.includes(x) : !!cap?.[x]);
          const id = String(m.id);
          const tingkat = JSON.stringify([m.tier, m.plan, m.plans, m.free, m.is_free, m.pricing_tier]);
          return {
            id,
            gambar: punya('vision'),
            json: punya('json_mode'),
            gratis: FM_BAWAAN.some((b) => b.id === id) || m.free === true || m.is_free === true || /"free"/i.test(tingkat),
          };
        })
        .filter((m) => m.id && !/embed|tts|whisper|image-gen|audio/i.test(m.id));
      // model paket gratis yang sudah dikenal didahulukan (urutan FM_BAWAAN)
      const urut = (id: string) => {
        const i = FM_BAWAAN.findIndex((b) => b.id === id);
        return i < 0 ? FM_BAWAAN.length : i;
      };
      daftar.sort((a, b) => urut(a.id) - urut(b.id) || Number(b.json) - Number(a.json));
    }
  } catch {
    /* pakai cadangan */
  }
  if (!daftar.length) daftar = FM_BAWAAN.map((m) => ({ ...m, gratis: true }));
  // FREEMODEL_MODEL boleh berisi beberapa model dipisah koma, urut sesuai prioritas.
  // Model yang tidak ada di daftar dianggap teks saja (tidak dipakai untuk membaca gambar).
  const pilihan = (Deno.env.get('FREEMODEL_MODEL') ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  if (pilihan.length) {
    const depan = pilihan.map((id) => daftar.find((m) => m.id === id) ?? { id, gambar: false, json: true, gratis: false });
    daftar = [...depan, ...daftar.filter((m) => !pilihan.includes(m.id))];
  }
  // Sertakan cukup banyak model paket (berbayar) agar tetap ada cadangan saat token gratis habis.
  daftar = daftar.slice(0, Math.max(14, pilihan.length));
  cacheFm = { waktu: Date.now(), daftar };
  return daftar;
}

/** Penanda: token GRATIS FreeModel habis → lewati model gratis saja, model paket tetap dipakai. */
const KUNCI_FM_GRATIS = '__freemodel_token_gratis__';

/** Kunci status untuk mengistirahatkan SATU penyedia sekaligus (mis. kuota token FreeModel habis). */
const kunciIstirahatPenyedia = (p: Penyedia) => `__penyedia__:${p}`;

/** Retry-After (detik) → menit, minimal 1. */
function menitRetryAfter(res: Response, bawaan: number) {
  const d = Number(res.headers.get('Retry-After'));
  return Number.isFinite(d) && d > 0 ? Math.max(1, Math.ceil(d / 60)) : bawaan;
}

interface Kandidat {
  id: string; // kunci status (unik lintas penyedia)
  model: string; // nama model di penyedia
  penyedia: Penyedia;
  berbayar: boolean;
  json: boolean;
  nama: string;
  gambar: boolean; // bisa membaca gambar
  gratisFm?: boolean; // model paket gratis FreeModel
}

/**
 * Daftar model yang akan dicoba, berurutan:
 *   FreeModel (UTAMA) → OPENROUTER_MODEL → Gemini → Groq → OpenRouter gratis → OPENROUTER_MODEL_CADANGAN (berbayar)
 */
async function daftarKandidat(): Promise<Kandidat[]> {
  const adaOr = !!kunciPenyedia('openrouter');
  const [fm, katalog, gemini, groq] = await Promise.all([
    modelFreemodel(),
    adaOr ? katalogGratis() : Promise.resolve([]),
    modelPenyedia('gemini'),
    modelPenyedia('groq'),
  ]);
  const utama = Deno.env.get('OPENROUTER_MODEL')?.trim();
  const cadangan = Deno.env.get('OPENROUTER_MODEL_CADANGAN')?.trim();
  const daftar: Kandidat[] = [];
  const tambah = (k: Kandidat) => {
    if (!daftar.some((x) => x.id === k.id)) daftar.push(k);
  };
  const or = (model: string, berbayar: boolean) =>
    tambah({
      id: model,
      model,
      penyedia: 'openrouter',
      berbayar,
      json: model === MODEL_ROUTER || !!katalog.find((m) => m.id === model)?.json,
      nama: katalog.find((m) => m.id === model)?.nama ?? model,
      gambar: !!katalog.find((m) => m.id === model)?.gambar,
    });
  for (const m of fm)
    tambah({ id: `freemodel:${m.id}`, model: m.id, penyedia: 'freemodel', berbayar: false, json: m.json, nama: `FreeModel · ${m.id}`, gambar: m.gambar, gratisFm: !!m.gratis });
  if (adaOr && utama) or(utama, !katalog.some((m) => m.id === utama) && utama !== MODEL_ROUTER);
  for (const m of gemini) tambah({ id: `gemini:${m}`, model: m, penyedia: 'gemini', berbayar: false, json: true, nama: `Gemini · ${m}`, gambar: true });
  for (const m of groq) tambah({ id: `groq:${m}`, model: m, penyedia: 'groq', berbayar: false, json: true, nama: `Groq · ${m}`, gambar: /llama-4|vision/.test(m) });
  if (adaOr) {
    or(MODEL_ROUTER, false);
    for (const m of katalog) or(m.id, false);
    if (cadangan) or(cadangan, true);
  }
  return daftar;
}

type HasilCoba =
  | { ok: true; hasil: unknown; dipakai: string }
  | { ok: false; pesan: string; istirahatMenit: number; kuotaAkun?: boolean; fatal?: boolean; seluruhPenyedia?: boolean; gratisFmHabis?: boolean };

/** Error khas FreeModel ({error:{code}}) → istirahat model / seluruh penyedia. null = pakai penanganan umum. */
function errorFreemodel(res: Response, kode: string, pesan: string, modelGratis = false): HasilCoba | null {
  const semua = (menit: number, p: string): HasilCoba => ({ ok: false, pesan: p, istirahatMenit: menit, seluruhPenyedia: true });
  // Token GRATIS habis/dijeda ≠ token paket habis: hanya model gratis yang diistirahatkan.
  const soalGratis = modelGratis || /free/i.test(`${kode} ${pesan}`);
  if (soalGratis && (res.status === 402 || (res.status === 503 && kode === 'free_tokens_paused')))
    return { ok: false, pesan: `token gratis FreeModel habis/dijeda (${kode || res.status}) — pindah ke model paket`, istirahatMenit: res.status === 402 ? 6 * 60 : menitRetryAfter(res, 5), gratisFmHabis: true };
  const satu = (menit: number, p: string): HasilCoba => ({ ok: false, pesan: p, istirahatMenit: menit });
  if (res.status === 401) return semua(24 * 60, 'FREEMODEL_API_KEY tidak valid (401) — cek Secret di Supabase');
  if (kode === 'telegram_verification_required')
    return semua(60, 'Akun FreeModel belum verifikasi Telegram — selesaikan verifikasi di dashboard freemodel.in');
  if (res.status === 403 && kode === 'upgrade_required') return satu(24 * 60, 'model ini khusus paket berbayar FreeModel');
  if (res.status === 402) return semua(24 * 60, `kuota token FreeModel habis (${kode || '402'})`);
  if (res.status === 429) {
    if (kode === 'upstream_capacity_exhausted') return satu(menitRetryAfter(res, 5), 'model FreeModel sedang penuh (429)');
    if (kode === 'too_many_concurrent') return satu(1, 'terlalu banyak permintaan bersamaan (429)');
    return semua(menitRetryAfter(res, 2), `FreeModel kena batas per menit (${kode || '429'})`);
  }
  if (res.status === 503 && kode === 'free_tokens_paused') return semua(menitRetryAfter(res, 5), 'token gratis FreeModel sedang dijeda (503)');
  if (res.status === 503 || res.status === 502) return satu(menitRetryAfter(res, 5), `model FreeModel sedang tidak tersedia (${res.status})`);
  if (res.status === 404) return satu(24 * 60, `model tidak ditemukan di FreeModel: ${pesan}`);
  if (res.status === 422) return satu(24 * 60, `isi tidak didukung model ini (422): ${pesan}`);
  return null;
}

/** Model gratis kadang "macet" mengulang kalimat/paragraf yang sama — buang ulangannya. */
function buangUlangan(teks: string) {
  const norm = (x: string) => x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const dilihat = new Set<string>();
  const unik = (k: string) => {
    const n = norm(k);
    if (n.length < 12) return true; // terlalu pendek untuk dianggap ulangan
    if (dilihat.has(n)) return false;
    dilihat.add(n);
    return true;
  };
  // Kalimat dipisah hanya pada . ! ? yang diikuti spasi — URL & "Rp407.000" tidak terpotong.
  const rapikanBaris = (baris: string) => baris.split(/(?<=[.!?])[ \t]+/).filter(unik).join(' ').trimEnd();
  return teks
    .split(/\n{2,}/)
    .map((par) => par.split('\n').map(rapikanBaris).filter(Boolean).join('\n').trim())
    .filter(Boolean)
    .join('\n\n');
}

/**
 * Baca jawaban streaming (SSE, format OpenAI) → gabungkan isi teksnya.
 * Batas: tidak ada data sama sekali selama `diamMs`, atau melewati `tenggat` (epoch ms).
 * Dipakai untuk FreeModel: jawaban panjang bisa lebih dari 45 detik, dan kalau koneksi
 * diputus di tengah jalan token tetap ditagih tapi hasilnya hilang.
 */
async function bacaStream(res: Response, tenggat: number, diamMs: number, batal: AbortController) {
  const reader = res.body!.getReader();
  const dec = new TextDecoder();
  let sisa = '';
  let teks = '';
  let model = '';
  let error: { message?: string; code?: string } | null = null;
  let selesai = false;
  // "Diam" dihitung dari terakhir ada ISI jawaban (teks/penalaran), bukan sekadar data:
  // penyedia bisa mengirim ping keep-alive terus-menerus padahal model belum menjawab.
  let terakhirIsi = Date.now();
  let isiPenalaran = 0;
  while (!selesai) {
    const tunggu = Math.min(diamMs - (Date.now() - terakhirIsi), tenggat - Date.now());
    if (tunggu <= 0) {
      batal.abort();
      return { teks, model, error, habisWaktu: true, isiPenalaran };
    }
    let jeda: number | undefined;
    const hasil = await Promise.race([
      reader.read(),
      new Promise<'waktu'>((r) => (jeda = setTimeout(() => r('waktu'), tunggu))),
    ]).catch(() => 'waktu' as const);
    clearTimeout(jeda);
    if (hasil === 'waktu') {
      batal.abort();
      return { teks, model, error, habisWaktu: true, isiPenalaran };
    }
    if (hasil.done) break;
    sisa += dec.decode(hasil.value, { stream: true });
    const baris = sisa.split('\n');
    sisa = baris.pop() ?? '';
    for (const b of baris) {
      const l = b.trim();
      if (!l.startsWith('data:')) continue;
      const d = l.slice(5).trim();
      if (d === '[DONE]') {
        selesai = true;
        break;
      }
      try {
        const j = JSON.parse(d);
        if (j.error) error = j.error;
        if (j.model) model = String(j.model);
        const delta = j.choices?.[0]?.delta ?? {};
        const c = delta.content ?? j.choices?.[0]?.message?.content;
        if (typeof c === 'string' && c) {
          teks += c;
          terakhirIsi = Date.now();
        }
        const r = delta.reasoning_content ?? delta.reasoning;
        if (typeof r === 'string' && r) {
          isiPenalaran += r.length;
          terakhirIsi = Date.now();
        }
      } catch {
        /* potongan bukan JSON — abaikan */
      }
    }
  }
  try {
    await reader.cancel();
  } catch {
    /* sudah tertutup */
  }
  return { teks, model, error, habisWaktu: false, isiPenalaran };
}

/** Coba SATU model (maks. 2 kali jika jawabannya rusak). `tenggat` = batas akhir (epoch ms). */
async function cobaModel(
  k: Kandidat,
  sistem: string,
  isi: string,
  schema: Record<string, unknown>,
  gambar?: string,
  tenggat = Date.now() + 45_000,
): Promise<HasilCoba> {
  const stream = k.penyedia === 'freemodel';
  const model = k.model;
  const apiKey = kunciPenyedia(k.penyedia);
  const namaPenyedia = PENYEDIA[k.penyedia].label;
  // FreeModel: response_format hanya untuk model ber-kapabilitas json_mode (jawaban tetap divalidasi di bawah).
  let pakaiFormat = k.penyedia !== 'freemodel' || k.json;
  let percobaanJawaban = 0;
  while (percobaanJawaban < 2) {
    let res: Response;
    const batal = new AbortController();
    const sisaMs = tenggat - Date.now();
    if (sisaMs < 5_000) return { ok: false, pesan: 'waktu habis sebelum model dicoba', istirahatMenit: 0 };
    const jamTunggu = setTimeout(() => batal.abort(), sisaMs);
    try {
      res = await fetch(`${PENYEDIA[k.penyedia].url}/chat/completions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: sistem },
            gambar
              ? { role: 'user', content: [{ type: 'text', text: isi }, { type: 'image_url', image_url: { url: gambar } }] }
              : { role: 'user', content: isi },
          ],
          ...(pakaiFormat ? { response_format: { type: 'json_schema', json_schema: { name: 'hasil', strict: true, schema } } } : {}),
          ...(stream ? { stream: true } : {}),
        }),
        signal: batal.signal,
      });
    } catch {
      clearTimeout(jamTunggu);
      return { ok: false, pesan: `tidak merespons (timeout ${Math.round(sisaMs / 1000)} dtk)`, istirahatMenit: 15 };
    }

    let data: any;
    const jenis = res.headers.get('content-type') ?? '';
    if (res.ok && stream && jenis.includes('text/event-stream')) {
      // Jawaban dikirim sedikit demi sedikit: selama masih mengalir, terus ditunggu sampai tenggat.
      const s = await bacaStream(res, tenggat, 30_000, batal);
      clearTimeout(jamTunggu);
      if (s.error) data = { error: s.error };
      else if (s.habisWaktu)
        return {
          ok: false,
          pesan: s.teks.length || s.isiPenalaran
            ? `jawaban belum selesai saat waktu habis (${s.teks.length} karakter jawaban, ${s.isiPenalaran} karakter penalaran)`
            : 'tersambung tapi model tidak mengirim jawaban sama sekali (30 dtk)',
          istirahatMenit: 10,
        };
      else data = { model: s.model, choices: [{ message: { content: s.teks } }] };
    } else {
      data = await res.json().catch(() => ({}));
      clearTimeout(jamTunggu);
    }

    if (!res.ok) {
      const errAsli = Array.isArray(data) ? data[0]?.error : data?.error; // Gemini kadang membalas array
      const pesan = String(errAsli?.message ?? res.statusText);
      if (k.penyedia === 'freemodel') {
        if (res.status === 400 && pakaiFormat) {
          pakaiFormat = false; // format JSON ditolak → andalkan prompt saja
          continue;
        }
        const r = errorFreemodel(res, String(errAsli?.code ?? ''), pesan, !!k.gratisFm);
        if (r) return r;
      }
      if (res.status === 401 || res.status === 403) {
        if (k.penyedia === 'openrouter') return { ok: false, fatal: true, pesan: 'OPENROUTER_API_KEY tidak valid', istirahatMenit: 0 };
        // Key Gemini/Groq salah → istirahatkan model ini saja, penyedia lain tetap jalan.
        return { ok: false, pesan: `${PENYEDIA[k.penyedia].kunci} tidak valid / ditolak (${res.status})`, istirahatMenit: 24 * 60 };
      }
      if (res.status === 400 && pakaiFormat && (k.penyedia !== 'openrouter' || /response_format|json_schema|structured/i.test(pesan))) {
        pakaiFormat = false; // model tidak mendukung format JSON → andalkan prompt saja
        continue;
      }
      if (k.penyedia !== 'openrouter' && res.status === 429) {
        // Gemini/Groq: kuota harian habis → istirahat 3 jam; batas per menit → 2 menit.
        return /day|daily|harian|exhausted/i.test(pesan)
          ? { ok: false, pesan: `kuota harian ${namaPenyedia} habis`, istirahatMenit: 180 }
          : { ok: false, pesan: `${namaPenyedia} sedang ramai (429)`, istirahatMenit: 2 };
      }
      if (res.status === 404 && /data policy|privacy/i.test(pesan)) {
        return {
          ok: false,
          fatal: true,
          pesan: 'Model gratis diblokir pengaturan privasi OpenRouter. Buka openrouter.ai/settings/privacy lalu izinkan model gratis.',
          istirahatMenit: 0,
        };
      }
      if (res.status === 429 && /per-day|per day|daily/i.test(pesan)) {
        return { ok: false, kuotaAkun: true, pesan: 'kuota harian model gratis akun habis', istirahatMenit: 0 };
      }
      if (res.status === 429) return { ok: false, pesan: 'sedang ramai / kena batas per menit (429)', istirahatMenit: 10 };
      if (res.status === 402) return { ok: false, pesan: 'butuh saldo OpenRouter (402)', istirahatMenit: 24 * 60 };
      if (res.status === 400 || res.status === 404) return { ok: false, pesan: `tidak cocok (${res.status}): ${pesan}`, istirahatMenit: 24 * 60 };
      return { ok: false, pesan: `error ${res.status}: ${pesan}`, istirahatMenit: 5 };
    }
    // OpenRouter kadang membalas 200 tapi berisi error dari penyedia model.
    if (data?.error) return { ok: false, pesan: `error penyedia: ${data.error.message ?? ''}`, istirahatMenit: 5 };

    percobaanJawaban++;
    try {
      const hasil = ambilJson(String(data?.choices?.[0]?.message?.content ?? '')) as Record<string, unknown>;
      const kurang = (schema.required as string[]).filter((k) => !(k in hasil));
      if (kurang.length) throw new Error(`kolom ${kurang.join(', ')} tidak ada`);
      return { ok: true, hasil, dipakai: k.penyedia === 'openrouter' ? String(data?.model ?? model) : `${namaPenyedia} · ${model}` };
    } catch (e) {
      if (percobaanJawaban >= 2) return { ok: false, pesan: `jawaban tidak valid (${(e as Error).message})`, istirahatMenit: 30 };
    }
  }
  return { ok: false, pesan: 'gagal', istirahatMenit: 5 };
}

/** `gambar` (data URI) → hanya model yang bisa membaca gambar yang dicoba. */
async function tanyaAi<T>(
  system: string,
  isi: string,
  schema: Record<string, unknown>,
  _effort: 'low' | 'medium' | 'high',
  gambar?: string,
): Promise<T> {
  if ((Object.keys(PENYEDIA) as Penyedia[]).every((p) => !kunciPenyedia(p))) {
    throw new Error(
      'Belum ada API key AI. Isi FREEMODEL_API_KEY (utama), OPENROUTER_API_KEY, GEMINI_API_KEY, atau GROQ_API_KEY di Supabase → Edge Functions → Secrets',
    );
  }

  // Model gratis kadang mengabaikan format, jadi skema juga ditulis di prompt.
  const sistem = `${system}\n\nJawab HANYA dengan satu objek JSON valid (tanpa teks lain, tanpa markdown) yang sesuai skema ini:\n${JSON.stringify(schema)}`;

  const mulai = Date.now();
  const status = await muatStatus();
  let kuotaHabis = sedangIstirahat(status.get(KUNCI_AKUN));
  let errTerakhir = '';
  let dicoba = 0;

  for (const k of await daftarKandidat()) {
    if (Date.now() - mulai > BATAS_WAKTU_MS || dicoba >= BATAS_PERCOBAAN) break;
    if (sedangIstirahat(status.get(k.id))) continue;
    if (sedangIstirahat(status.get(kunciIstirahatPenyedia(k.penyedia)))) continue;
    if (k.gratisFm && sedangIstirahat(status.get(KUNCI_FM_GRATIS))) continue;
    if (gambar && !k.gambar) continue;
    // kuota gratis OpenRouter habis → lewati model gratis OpenRouter (Gemini/Groq & model berbayar tetap dicoba)
    if (k.penyedia === 'openrouter' && !k.berbayar && kuotaHabis) continue;
    dicoba++;

    // FreeModel (streaming) maks. 75 detik per model, penyedia lain 45 detik —
    // supaya satu model lambat tidak menghabiskan seluruh waktu & model berikutnya sempat dicoba.
    const akhir = mulai + BATAS_TOTAL_MS;
    const tenggat = Math.min(akhir, Date.now() + (k.penyedia === 'freemodel' ? 75_000 : 45_000));
    const r = await cobaModel(k, sistem, isi, schema, gambar, tenggat);
    if (r.ok) {
      await catatModel(k.id, true);
      modelTerakhir = r.dipakai;
      return r.hasil as T;
    }
    if (r.fatal) throw new Error(r.pesan);
    errTerakhir = `${k.id}: ${r.pesan}`;
    if (r.kuotaAkun) {
      kuotaHabis = true;
      await catatModel(KUNCI_AKUN, false, menitSampaiReset(), r.pesan);
      continue;
    }
    if (r.gratisFmHabis) {
      await catatModel(KUNCI_FM_GRATIS, false, r.istirahatMenit, r.pesan);
      status.set(KUNCI_FM_GRATIS, { model: KUNCI_FM_GRATIS, istirahat_sampai: new Date(Date.now() + r.istirahatMenit * 60_000).toISOString(), alasan: r.pesan, sukses: 0, gagal: 0, terakhir_dipakai: null });
      continue;
    }
    if (r.seluruhPenyedia) {
      // istirahatkan semua model penyedia ini sekaligus, lalu langsung pindah ke penyedia lain
      const kunci = kunciIstirahatPenyedia(k.penyedia);
      await catatModel(kunci, false, r.istirahatMenit, r.pesan);
      status.set(kunci, { model: kunci, istirahat_sampai: new Date(Date.now() + r.istirahatMenit * 60_000).toISOString(), alasan: r.pesan, sukses: 0, gagal: 0, terakhir_dipakai: null });
      continue;
    }
    await catatModel(k.id, false, r.istirahatMenit, r.pesan);
  }

  if (gambar && dicoba === 0) {
    throw new Error('Belum ada model AI yang bisa membaca gambar. Isi Secret FREEMODEL_API_KEY atau GEMINI_API_KEY agar bukti bayar bisa dicek otomatis.');
  }
  if (kuotaHabis) {
    const saran = !kunciPenyedia('gemini')
      ? 'Tambahkan Secret GEMINI_API_KEY (gratis, kuota jauh lebih besar), '
      : 'Kuota Gemini/Groq juga sedang habis. ';
    throw new Error(
      `Kuota harian model gratis OpenRouter habis (direset pukul 07:00 WIB). ${saran}` +
        'atau top up OpenRouter minimal $10 sekali agar kuota gratis naik jadi 1.000/hari.',
    );
  }
  if (dicoba >= BATAS_PERCOBAAN || Date.now() - mulai > BATAS_WAKTU_MS) {
    throw new Error(
      `Beberapa model sibuk, sudah pindah ${dicoba}x${errTerakhir ? ` (terakhir: ${errTerakhir})` : ''}. Klik Lanjutkan untuk mencoba model berikutnya.`,
    );
  }
  throw new Error(`Semua model AI sedang istirahat. ${errTerakhir ? `Terakhir: ${errTerakhir}` : 'Coba lagi beberapa menit lagi.'}`);
}

/** Laporan model untuk panel admin. */
async function laporanModel(apiKey: string | undefined) {
  const [kandidat, status] = await Promise.all([daftarKandidat(), muatStatus()]);
  let akun: Record<string, unknown> | null = null;
  if (apiKey) {
    try {
      const r = await fetch('https://openrouter.ai/api/v1/key', {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(10_000),
      });
      if (r.ok) {
        const d = (await r.json()).data ?? {};
        akun = { tier_gratis: d.is_free_tier ?? null, pemakaian: d.usage ?? null, sisa_limit: d.limit_remaining ?? null };
      }
    } catch {
      /* abaikan */
    }
  }
  const kuota = status.get(KUNCI_AKUN);
  return {
    kunci_terpasang: !!apiKey,
    penyedia: (Object.keys(PENYEDIA) as Penyedia[]).map((p) => {
      const s = status.get(kunciIstirahatPenyedia(p));
      return {
        id: p,
        label: PENYEDIA[p].label,
        kunci: PENYEDIA[p].kunci,
        aktif: !!kunciPenyedia(p),
        istirahat_sampai: sedangIstirahat(s) ? s!.istirahat_sampai : null,
        alasan: sedangIstirahat(s) ? s!.alasan : null,
      };
    }),
    akun,
    kuota_gratis_habis: sedangIstirahat(kuota),
    kuota_reset: sedangIstirahat(kuota) ? kuota!.istirahat_sampai : null,
    model: kandidat.map((k) => {
      const s = status.get(k.id);
      return {
        id: k.id,
        nama: k.nama,
        berbayar: k.berbayar,
        json: k.json,
        siap: !sedangIstirahat(s),
        istirahat_sampai: sedangIstirahat(s) ? s!.istirahat_sampai : null,
        alasan: s?.alasan ?? null,
        sukses: s?.sukses ?? 0,
        gagal: s?.gagal ?? 0,
        terakhir_dipakai: s?.terakhir_dipakai ?? null,
      };
    }),
  };
}

// Pembantu skema: semua properti wajib & tanpa properti tambahan (syarat structured outputs)
const obj = (properties: Record<string, unknown>) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
const str = (description: string) => ({ type: 'string', description });
const arr = (items: unknown, description = '') => ({ type: 'array', items, description });

const potong = (s: unknown, n: number) => String(s ?? '').trim().slice(0, n);
/** Pastikan nilai berupa array (model gratis kadang mengirim null/string). */
const daftar = <T = unknown,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const angka = (v: unknown) => daftar(v).map(Number).filter((n) => Number.isInteger(n));

// ---------------------------------------------------------
// 1) BIMA — Manajer: rencana konten
// ---------------------------------------------------------
async function buatRencana(db: Db, jumlah: number, mulai: string, arahan: string) {
  const [{ produk, tutup }, kode] = await Promise.all([muatToko(db), muatKode(db)]);
  if (produk.length === 0) throw new Error('Belum ada produk aktif');
  const kodeDiminta = kodeDisebut(arahan, kode);

  const { data: lama } = await db
    .from('tugas_konten')
    .select('tanggal_tayang,tema,produk_ids')
    .gte('tanggal_tayang', new Date(Date.now() - 21 * 864e5).toISOString().slice(0, 10))
    .order('tanggal_tayang');

  const schema = obj({
    ringkasan: str('Ringkasan strategi minggu ini untuk pemilik, 1-3 kalimat'),
    tugas: arr(
      obj({
        tanggal_tayang: str('Tanggal tayang, format YYYY-MM-DD'),
        jam_tayang: str('Jam tayang WIB, format HH:MM'),
        tema: str('Judul tema konten, singkat'),
        tujuan: { type: 'string', enum: ['kenalan', 'jualan', 'urgensi', 'edukasi'] },
        produk_ids: arr({ type: 'integer' }, '1-4 id produk dari daftar'),
        kode_referal: { type: 'string', enum: ['', ...kode.map((k) => k.kode)], description: 'Kode referal yang dipromosikan konten ini, kosong jika tidak ada' },
        jumlah_slide: { type: 'integer', description: '1 = satu poster lengkap; 3-5 = story bersambung' },
        brief: str('Arahan untuk tim (penulis & desainer), 1-3 kalimat'),
      }),
    ),
  });

  const isi = `Hari ini ${hariIniWib()}. Susun rencana ${jumlah} konten IG Story mulai tanggal ${mulai} (biasanya 1 konten per hari; boleh beberapa konten di hari yang sama jika arahan pemilik memintanya, mis. 1 poster untuk tiap kode referal).

Kode referal resmi yang aktif (pembeli memasukkannya saat checkout):
${teksKode(kode)}
${
  kodeDiminta.length
    ? `PEMILIK MEMINTA KODE: ${kodeDiminta.join(', ')}. Buat tepat 1 konten untuk SETIAP kode itu (isi kode_referal), dengan produk & tampilan yang sama/serupa agar adil.`
    : 'Isi kode_referal hanya jika arahan pemilik meminta promosi kode tertentu.'
}
Jika pemilik meminta "1 poster" / "poster berisi semua informasi", set jumlah_slide = 1 dan pilih 3-4 produk unggulan. Selain itu jumlah_slide 3-5.
${tutup ? `Jangan jadwalkan setelah PO ditutup (${tutup.toISOString().slice(0, 10)}). Makin dekat tanggal tutup, makin kuat ajakan "segera pesan".` : ''}

Campurkan jenis konten: kenalan produk, best seller, edukasi singkat (mis. beda jenis kurma, cara pakai bakhoor), urgensi PO, dan cara pesan.
Pilih jam tayang yang ramai (sekitar 11:30-13:00 atau 19:00-21:00 WIB). Utamakan produk dengan stok cukup dan berlabel BEST SELLER/BARU, tapi tetap bervariasi.

Konten yang sudah ada 3 minggu terakhir (hindari mengulang tema/produk yang sama):
${(lama ?? []).map((t: Record<string, unknown>) => `- ${t.tanggal_tayang}: ${t.tema} (produk ${(t.produk_ids as number[]).join(', ')})`).join('\n') || '- belum ada'}

${arahan ? `Arahan khusus dari pemilik: ${arahan}\n` : ''}
Daftar produk aktif:
${teksProduk(produk)}`;

  const hasil = await tanyaAi<{ ringkasan: string; tugas: Record<string, unknown>[] }>(
    `${konteksToko(tutup)}\n\nPeranmu: BIMA, Manajer Konten. Kamu menyusun rencana konten dan membagi tugas ke Sekar (penulis), Arka (desainer), dan Laras (admin sosmed).`,
    isi,
    schema,
    'medium',
  );

  const idValid = new Set(produk.map((p) => p.id));
  const kodeValid = new Set(kode.map((k) => k.kode));
  const batasTutup = tutup ? tutup.toISOString().slice(0, 10) : null;
  const baris = daftar<Record<string, unknown>>(hasil.tugas)
    .filter((t) => /^\d{4}-\d{2}-\d{2}$/.test(String(t.tanggal_tayang)))
    .filter((t) => !batasTutup || String(t.tanggal_tayang) <= batasTutup)
    .slice(0, jumlah)
    .map((t) => ({
      tanggal_tayang: t.tanggal_tayang,
      jam_tayang: /^\d{2}:\d{2}$/.test(String(t.jam_tayang)) ? t.jam_tayang : '19:00',
      tema: potong(t.tema, 120),
      tujuan: ['kenalan', 'jualan', 'urgensi', 'edukasi'].includes(String(t.tujuan)) ? t.tujuan : 'jualan',
      produk_ids: angka(t.produk_ids).filter((id) => idValid.has(id)).slice(0, 4),
      kode_referal: kodeValid.has(String(t.kode_referal).toUpperCase()) ? String(t.kode_referal).toUpperCase() : null,
      jumlah_slide: Math.min(5, Math.max(1, Math.round(Number(t.jumlah_slide) || 4))),
      brief: potong(t.brief, 600),
    }))
    .filter((t) => t.produk_ids.length > 0);

  // Pastikan setiap kode yang diminta pemilik benar-benar kebagian 1 konten
  // (model gratis kadang lupa / mengulang kode yang sama).
  if (kodeDiminta.length && baris.length) {
    const sisa = kodeDiminta.filter((k) => !baris.some((b) => b.kode_referal === k));
    const dobel = baris.filter((b, i) => !b.kode_referal || baris.findIndex((x) => x.kode_referal === b.kode_referal) !== i);
    for (const b of dobel) if (sisa.length) b.kode_referal = sisa.shift()!;
    for (const k of sisa) if (baris.length < 7) baris.push({ ...baris[0], kode_referal: k });
  }

  if (baris.length === 0) throw new Error('Bima belum bisa menyusun rencana (cek tanggal mulai & tanggal tutup PO)');
  const { data: dibuat, error } = await db.from('tugas_konten').insert(baris).select('id');
  if (error) throw new Error(`Gagal menyimpan rencana: ${error.message}`);
  await db.from('log_kantor_ai').insert({
    karyawan: 'Bima',
    pesan: `Menyusun ${baris.length} rencana konten. ${potong(hasil.ringkasan, 400)} · model: ${modelTerakhir}`,
  });
  return { jumlah: dibuat?.length ?? 0, ringkasan: hasil.ringkasan };
}

// ---------------------------------------------------------
// 2) SEKAR — Penulis naskah
// ---------------------------------------------------------
/** Info kode referal untuk prompt Sekar/Arka/Laras/Bima. */
function teksKupon(k: KodeAktif | null) {
  return k
    ? `\nKODE REFERAL konten ini: ${k.kode} — pembeli yang memasukkan kode ${k.kode} saat checkout hemat ${k.diskon_persen}% dari subtotal. Tonjolkan kode ini (tulis persis "${k.kode}"). Website otomatis menampilkan kotak kupon berisi kode & persennya.`
    : '';
}

async function kuponTugas(db: Db, t: Tugas): Promise<KodeAktif | null> {
  if (!t.kode_referal) return null;
  return (await muatKode(db)).find((k) => k.kode === t.kode_referal) ?? null;
}

const jumlahSlide = (t: Tugas) => Math.min(5, Math.max(1, Number(t.jumlah_slide) || 4));

async function tulisNaskah(t: Tugas, produk: FaktaProduk[], tutup: Date | null, kupon: KodeAktif | null) {
  const terpilih = produk.filter((p) => t.produk_ids.includes(p.id));
  const n1 = jumlahSlide(t) === 1;
  const schema = obj({
    hook: str('Kalimat pembuka yang bikin orang berhenti scroll'),
    slides: arr(obj({ judul: str('Maks 45 karakter'), isi: str('Maks 140 karakter') }), n1 ? 'TEPAT 1 slide (poster)' : '3-5 slide story'),
    caption: str('Caption untuk feed/arsip highlight, 2-4 kalimat + ajakan'),
    hashtag: arr({ type: 'string' }, '5-8 hashtag tanpa spasi'),
    drama: arr(
      obj({ siapa: { type: 'string', enum: ['star', 'teman'] }, teks: str('Maks 60 karakter, bahasa gaul santai') }),
      'Naskah drama pendek untuk video Raka, 3-5 baris',
    ),
  });
  const revisi =
    t.status === 'revisi' && t.naskah
      ? `\n\nINI REVISI. Naskah sebelumnya:\n${JSON.stringify(t.naskah)}\nCatatan revisi dari pemilik: ${t.catatan_revisi ?? '-'}\n${
          t.pemeriksaan ? `Catatan pemeriksaan Bima: ${JSON.stringify(t.pemeriksaan)}` : ''
        }\nPerbaiki sesuai catatan.`
      : '';
  const isi = `Tulis naskah IG Story untuk tayang ${t.tanggal_tayang} pukul ${t.jam_tayang} WIB.
Tema: ${t.tema}
Tujuan: ${t.tujuan}
Arahan Bima: ${t.brief ?? '-'}

Produk yang dibahas (pakai harga persis seperti ini):
${teksProduk(terpilih)}

${teksKupon(kupon)}
Ketentuan: ${
    n1
      ? 'TEPAT 1 slide berupa POSTER LENGKAP. judul = headline singkat yang menarik; isi = 1 kalimat ajakan. Info lain (PO tutup, tanpa ongkir, QRIS, foto & harga produk, cara pesan, link) sudah otomatis ada di poster, jangan diulang.'
      : `${jumlahSlide(t)} slide (boleh 3-5). Slide terakhir berisi ajakan memesan lewat link di story${kupon ? ` dan menyebut kode ${kupon.kode}` : ''}.`
  } Tulis harga dengan format "Rp" seperti di daftar.

Tulis juga NASKAH DRAMA singkat (kolom drama) untuk video kartun Raka.
${arahanDrama(kupon?.kode)}${revisi}`;
  const n = await tanyaAi<Record<string, unknown>>(
    `${konteksToko(tutup)}\n\nPeranmu: SEKAR, Penulis Naskah. Kamu menulis naskah IG Story yang singkat, jelas dan menjual tanpa berlebihan.`,
    isi,
    schema,
    'medium',
  );
  const slides = daftar<Record<string, unknown>>(n.slides)
    .map((x) => ({ judul: potong(x?.judul, 80), isi: potong(x?.isi, 220) }))
    .filter((x) => x.judul || x.isi);
  if (slides.length === 0) throw new Error('Naskah dari AI kosong, coba lagi');
  return {
    hook: potong(n.hook, 200),
    slides: slides.slice(0, 6),
    caption: potong(n.caption, 1500),
    hashtag: daftar(n.hashtag)
      .map((h) => potong(h, 40).replace(/\s+/g, ''))
      .filter(Boolean)
      .slice(0, 10),
    drama: dramaValid(n.drama),
  };
}

/** Premis drama acak supaya naskah tiap video beda-beda (tim diminta "berpikir liar"). */
const PREMIS_DRAMA = [
  'parodi sinetron lebay: teman syok dramatis sampai "zoom in" ke muka, ada plot twist kecil',
  'gaya berita BREAKING NEWS: teman jadi reporter yang melaporkan Kak Star sedang menikmati produk',
  'kuis/game show: teman jadi pembawa acara, Kak Star kontestan yang menjawab "STARJASTIP"',
  'detektif: teman menginterogasi Kak Star soal asal produk seperti kasus misteri',
  'teman sok tahu mengira produknya beli di pasar dekat rumah, lalu dikoreksi Kak Star',
  'teman lagi diet ketat tapi imannya runtuh melihat Kak Star menikmati produk',
  'teman pura-pura baru pulang dari Dubai padahal belum pernah ke sana, ketahuan Kak Star',
  'rebutan potongan/porsi terakhir, berakhir damai karena bisa pesan sendiri',
  'gaya iklan TV jadul tahun 90-an yang berlebihan dan heboh',
  'teman bicara pakai pantun, Kak Star membalas pantun juga',
  'teman ngira Kak Star habis liburan mahal ke UAE, padahal titip jastip',
  'gaya ASMR/bisik-bisik rahasia: Kak Star membocorkan "rahasia" belanja oleh-oleh UAE',
  'teman kirim chat salah sambung lalu jadi ikut pesan',
  'debat seru dua kubu (mis. kurma vs cokelat / parfum vs kurma), dua-duanya menang karena ada di STARJASTIP',
  'teman jadi kritikus kuliner/parfum super serius yang menilai dengan bahasa lebay',
  'teman panik cari oleh-oleh buat mertua/gebetan, Kak Star jadi penyelamat',
  'gaya film action/slow motion: misi mendapatkan oleh-oleh sebelum PO tutup',
  'teman ngaku-ngaku produk itu punyanya, Kak Star membuktikan sebaliknya dengan lucu',
  'gaya motivator/seminar: teman ceramah soal "hidup hemat", luluh karena tanpa ongkir',
  'gaya horor kocak: suara misterius ternyata Kak Star sedang ngemil produk',
];

function arahanDrama(kodeKupon?: string | null) {
  const acak = [...PREMIS_DRAMA].sort(() => Math.random() - 0.5);
  return `Tokoh: "star" = Kak Star (perempuan berhijab emas) yang sedang memegang/menikmati produk, dan "teman" = temannya (laki-laki).
PREMIS WAJIB untuk naskah ini (pilih SATU, kembangkan dengan liar & kreatif): ${acak[0]} — ATAU — ${acak[1]}.
Aturan: 3-5 baris, tiap baris maks 60 karakter, bahasa gaul sopan, lucu & tidak bisa ditebak. Kata STARJASTIP muncul tepat sekali (tulis persis).${
    kodeKupon ? ` Boleh sebut kode ${kodeKupon} satu kali.` : ' Jangan menyebut kode referal/diskon apa pun.'
  }
DILARANG memakai pola basi: "enak banget", "beli di mana sih", "serius?", "mau ikut pesan juga", "langsung checkout", atau alur tanya-jawab polos yang sama terus. Jangan menulis harga, jangan klaim berlebihan.`;
}

/** Rapikan naskah drama: maks 6 baris, tokoh hanya star/teman. */
function dramaValid(x: unknown) {
  return daftar<Record<string, unknown>>(x)
    .map((d) => ({ siapa: d?.siapa === 'teman' ? 'teman' : 'star', teks: potong(d?.teks, 80) }))
    .filter((d) => d.teks)
    .slice(0, 6);
}

// ---------------------------------------------------------
// 3) ARKA — Desainer: memilih tata letak tiap slide
// ---------------------------------------------------------
const TATA_LETAK = ['sampul', 'produk', 'daftar', 'hitung_mundur', 'ajakan', 'poster'];
const TEMA_WARNA = ['navy', 'malam', 'emas', 'krem', 'gurun', 'pistachio', 'cokelat', 'ungu', 'merah'];
const GAYA_POSTER = ['nota', 'tiket', 'koran', 'wanted', 'chat', 'kartu', 'hero', 'promo', 'kolase', 'sorotan', 'majalah', 'klasik'];

/** Angka acak stabil dari teks (agar pilihan cadangan tetap beragam antar konten). */
const acakDari = (teks: string) => [...teks].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);

/** Kombinasi tema+gaya poster yang sudah dipakai konten lain di tanggal yang sama. */
async function tampilanTerpakai(t: Tugas) {
  const { data } = await dbAi.from('tugas_konten').select('id,desain').eq('tanggal_tayang', t.tanggal_tayang).neq('id', t.id);
  const pakai = new Set<string>();
  for (const r of daftar<Record<string, any>>(data))
    for (const s of daftar<Record<string, any>>(r.desain?.slides)) pakai.add(`${s.tema_warna}|${s.gaya ?? ''}`);
  return pakai;
}

/** Ambil n item acak dari daftar (tanpa mengulang). */
const ambilAcak = <T,>(xs: T[], n: number) => [...xs].sort(() => Math.random() - 0.5).slice(0, n);

/** Konsep visual liar untuk Arka — diacak tiap desain supaya poster tidak template. */
const KONSEP_POSTER = [
  'poster film bioskop: judul dramatis seperti judul film, badge "SEGERA TAYANG" / "NOW SHOWING"',
  'sampul majalah gosip: headline heboh ala tabloid, badge "EKSKLUSIF"',
  'struk belanja / nota kasir Dubai: judul seperti daftar belanja, nada santai',
  'boarding pass / tiket pesawat Dubai → rumahmu: judul ala info penerbangan',
  'poster "WANTED / DICARI": produk jadi buronan paling dicari, badge "PALING DICARI"',
  'menu restoran mewah: judul seperti nama hidangan chef, bahasa elegan',
  'kartu undangan pernikahan/pesta: "Anda diundang mencicipi…"',
  'berita koran pagi: headline BERITA UTAMA dengan gaya jurnalis',
  'resep rahasia keluarga: judul seperti catatan resep nenek',
  'paspor / stempel imigrasi: produk "lolos bagasi" dari UAE',
  'papan skor / pertandingan: produk vs produk, siapa juara',
  'kartu ucapan / surat cinta untuk pecinta coklat/kurma/parfum',
  'iklan jadul 90-an: kalimat super lebay dan bangga',
  'peta harta karun: "harta karun dari gurun" yang akhirnya ditemukan',
  'kartu koleksi langka (trading card): produk punya "kekuatan" & tingkat kelangkaan',
  'konser/festival: line-up produk seperti daftar bintang tamu',
];

/** Arahan kreatif Arka: 2 konsep acak + saran warna/gaya acak + larangan judul basi. */
function arahanPoster() {
  const [k1, k2] = ambilAcak(KONSEP_POSTER, 2);
  const [tw1, tw2] = ambilAcak(TEMA_WARNA, 2);
  const [g1, g2] = ambilAcak(GAYA_POSTER.slice(0, 6), 2);
  return `ARAH KREATIF WAJIB (pilih SATU, wujudkan lewat judul, badge, isi & emoji — berpikir liar, jangan seperti iklan biasa): ${k1} — ATAU — ${k2}.
Saran tampilan segar kali ini: tema_warna ${tw1} atau ${tw2}, gaya ${g1} atau ${g2} (gaya format unik; boleh lain jika jelas lebih cocok, tapi JANGAN selalu navy/hero). Judul & isi HARUS cocok dengan gaya yang dipilih (mis. gaya chat → judul berupa pertanyaan pembeli; koran → headline berita; wanted → julukan buronan).
DILARANG judul/teks basi: "Oleh-Oleh Asli dari UAE", "PO Sekarang", "Jangan Sampai Kehabisan", "Promo Spesial", "Order Sekarang", "Langsung dari Dubai" — buat yang tidak bisa ditebak.`;
}

/** Tema+gaya poster dari 8 konten terakhir (lintas tanggal) agar tidak berulang. */
async function tampilanTerbaru(t: Tugas) {
  const { data } = await dbAi.from('tugas_konten').select('id,desain,video').neq('id', t.id).order('dibuat_pada', { ascending: false }).limit(8);
  const poster = new Set<string>();
  const video = new Set<string>();
  for (const r of daftar<Record<string, any>>(data)) {
    for (const s of daftar<Record<string, any>>(r.desain?.slides)) poster.add(`${s.tema_warna}|${s.gaya ?? ''}`);
    if (r.video?.gaya) video.add(String(r.video.gaya));
  }
  return { poster, video };
}

async function buatDesain(t: Tugas, produk: FaktaProduk[], tutup: Date | null, kupon: KodeAktif | null) {
  const terpilih = produk.filter((p) => t.produk_ids.includes(p.id));
  const n1 = jumlahSlide(t) === 1 || daftar(t.naskah?.slides).length === 1;
  const [terpakai, terbaru] = await Promise.all([tampilanTerpakai(t), tampilanTerbaru(t)]);
  const schema = obj({
    konsep: str('Penjelasan singkat konsep visual, 1-2 kalimat'),
    slides: arr(
      obj({
        tata_letak: { type: 'string', enum: TATA_LETAK },
        tema_warna: { type: 'string', enum: TEMA_WARNA },
        gaya: { type: 'string', enum: GAYA_POSTER, description: 'Hanya untuk tata_letak poster' },
        judul: str('Maks 40 karakter'),
        isi: str('Maks 120 karakter, boleh kosong'),
        badge: str('Label kecil maks 20 karakter, mis. "BEST SELLER", boleh kosong'),
        produk_ids: arr({ type: 'integer' }, 'produk: 1 id; daftar: 2-3 id; poster: 3-4 id; lainnya: kosong'),
        emoji: str('Satu emoji pendukung'),
      }),
    ),
  });
  const isi = `Ubah naskah Sekar menjadi desain IG Story 1080x1920 untuk brand STARJASTIP (kesan Timur Tengah modern dan premium).

Tata letak yang tersedia (website akan merender otomatis, harga & foto produk diambil dari database, maskot kartun "Kak Star" ikut tampil):
- sampul: judul besar + badge, pembuka story
- produk: 1 produk dengan foto besar & harga
- daftar: 2-3 produk dengan harga
- hitung_mundur: sisa hari sampai PO ditutup
- ajakan: ajakan pesan lewat link (slide terakhir)${kupon ? ' + kotak kupon kode referal otomatis' : ''}
- poster: SATU poster lengkap — headline, PO tutup, 3-4 foto produk + harga, keunggulan, ${kupon ? 'kotak kupon kode referal, ' : ''}cara pesan & link.

Tema warna (pilih sesuai suasana produk/momen):
- navy: navy + emas + siluet kota Dubai (elegan, default brand)
- malam: langit malam berbintang (mewah, cocok coklat & parfum)
- emas: latar emas + pola Arab (glamor, promo besar)
- krem: putih-krem lembut (bersih, cocok kurma & makanan)
- gurun: senja gurun oranye + bukit pasir (hangat, khas UAE)
- pistachio: hijau pistachio (cocok coklat kunafa pistachio)
- cokelat: cokelat pekat + lelehan cokelat & emas (cocok coklat/kurma, kesan premium)
- ungu: ungu mewah + cahaya bokeh (cocok parfum, oud, bakhoor)
- merah: merah meriah + konfeti (cocok promo, diskon, urgensi PO hampir tutup)
Gaya poster FORMAT UNIK (utamakan ini — bentuknya benar-benar beda dari iklan biasa): nota (struk kasir Dubai bergerigi: daftar produk + harga + ONGKIR Rp0 + total), tiket (boarding pass DXB → rumahmu, produk = isi bagasi), koran (halaman depan koran "Harian Starjastip": headline raksasa + foto berita + kolom harga), wanted (poster DICARI ala koboi, harga = "tebusan"), chat (tangkapan layar chat WhatsApp tanya-jawab dengan admin: judul = pertanyaan pembeli, isi = jawaban admin), kartu (kartu koleksi berkilau dengan statistik produk).
Gaya poster biasa (VARIASIKAN — jangan selalu hero; klasik hanya jika produknya banyak): hero (1 produk jagoan foto raksasa + lencana harga berbentuk bintang, judul di kartu kaca), promo (gaya flyer diskon: pita miring, judul KAPITAL tebal, foto produk dikipas, "mulai dari Rp"), kolase (foto-foto polaroid berselotip ditempel acak seperti scrapbook), sorotan (1 produk foto besar + stiker harga, sisanya kecil), majalah (judul besar rata kiri + daftar bernomor seperti menu), klasik (grid 4 produk).
${terpakai.size ? `Tampilan yang SUDAH dipakai konten lain di hari yang sama (JANGAN diulang): ${[...terpakai].join(', ')}.\n` : ''}${terbaru.poster.size ? `Tampilan (tema|gaya) konten-konten terakhir — hindari agar feed tidak monoton: ${[...terbaru.poster].join(', ')}.\n` : ''}
${arahanPoster()}
${teksKupon(kupon)}
${n1 ? 'Konten ini 1 POSTER: buat TEPAT 1 slide dengan tata_letak "poster".\n' : ''}
Aturan: jumlah slide sama dengan naskah. Variasikan tema_warna antar slide agar tidak monoton. Ringkas teks naskah agar muat (judul maks 40, isi maks 120 karakter) tanpa mengubah fakta. Jangan menulis harga di teks karena harga sudah ditampilkan otomatis.

Naskah Sekar:
${JSON.stringify(t.naskah)}

Produk:
${teksProduk(terpilih)}${t.status === 'revisi' || t.catatan_revisi ? `\n\nCatatan revisi dari pemilik: ${t.catatan_revisi ?? '-'}` : ''}`;
  const hasil = await tanyaAi<{ konsep: string; slides: Record<string, unknown>[] }>(
    `${konteksToko(tutup)}\n\nPeranmu: ARKA, Desainer Grafis yang nyeleneh & berani. Kamu benci desain template: tiap karya harus punya ide unik yang bikin orang berhenti scroll, tapi tetap mudah dibaca dari HP dan jujur sesuai data.`,
    isi,
    schema,
    'medium',
  );
  // Rapikan hasil agar aman dirender.
  const idValid = new Set(terpilih.map((p) => p.id));
  const acak = acakDari(t.id);
  let slides = daftar<Record<string, unknown>>(hasil.slides)
    .slice(0, 6)
    .map((s, i) => ({
      tata_letak: TATA_LETAK.includes(String(s.tata_letak)) ? String(s.tata_letak) : 'sampul',
      tema_warna: TEMA_WARNA.includes(String(s.tema_warna)) ? String(s.tema_warna) : TEMA_WARNA[(acak + i) % TEMA_WARNA.length],
      gaya: GAYA_POSTER.includes(String(s.gaya)) ? String(s.gaya) : GAYA_POSTER[acak % GAYA_POSTER.length],
      judul: potong(s.judul, 60),
      isi: potong(s.isi, 160),
      badge: potong(s.badge, 24),
      produk_ids: angka(s.produk_ids).filter((id) => idValid.has(id)).slice(0, 4),
      emoji: potong(s.emoji, 8),
    }));
  if (n1) {
    // Poster tunggal: paksa 1 slide "poster" berisi produk pilihan Bima.
    const s = slides.find((x) => x.tata_letak === 'poster') ?? slides[0];
    let tema = s?.tema_warna ?? TEMA_WARNA[acak % TEMA_WARNA.length];
    let gaya = s?.gaya ?? GAYA_POSTER[acak % GAYA_POSTER.length];
    // Hindari tampilan kembar dengan poster lain di hari yang sama (mis. 3 poster kode referal).
    if (terpakai.has(`${tema}|${gaya}`)) {
      const semua = TEMA_WARNA.flatMap((tw) => GAYA_POSTER.map((g) => [tw, g] as const));
      const bebas = semua.filter(([tw, g]) => !terpakai.has(`${tw}|${g}`) && ![...terpakai].some((x) => x.startsWith(`${tw}|`)));
      const calon = bebas.length ? bebas : semua.filter(([tw, g]) => !terpakai.has(`${tw}|${g}`));
      const pilih = calon[acak % Math.max(1, calon.length)];
      if (pilih) [tema, gaya] = pilih;
    }
    slides = [
      {
        tata_letak: 'poster',
        tema_warna: tema,
        gaya,
        judul: s?.judul || potong(daftar<Record<string, unknown>>(t.naskah?.slides)[0]?.judul, 60) || 'Oleh-Oleh Asli dari UAE',
        isi: s?.isi ?? '',
        badge: s?.badge ?? '',
        produk_ids: s?.produk_ids.length ? s.produk_ids : t.produk_ids.filter((id) => idValid.has(id)).slice(0, 4),
        emoji: s?.emoji ?? '',
      },
    ];
  }
  // Kupon diambil dari database (bukan dari AI) agar kode & persennya pasti benar.
  return { konsep: potong(hasil.konsep, 300), slides, kupon: kupon ?? null };
}

// ---------------------------------------------------------
// 4) LARAS — Admin Sosmed: jadwal & persiapan posting
// ---------------------------------------------------------
async function buatJadwal(t: Tugas, tutup: Date | null, kupon: KodeAktif | null) {
  const schema = obj({
    tanggal_tayang: str('YYYY-MM-DD'),
    jam_tayang: str('HH:MM WIB'),
    link_tujuan: { type: 'string', enum: ['katalog', 'beranda'] },
    teks_stiker_link: str('Teks stiker link, maks 30 karakter, mis. "PESAN DI SINI"'),
    stiker_interaktif: str('Ide stiker polling/kuis/pertanyaan untuk salah satu slide, atau kosong'),
    langkah_posting: arr({ type: 'string' }, 'Checklist singkat untuk pemilik saat mengunggah'),
    balasan_dm: str('Template balasan DM untuk orang yang bertanya soal konten ini'),
  });
  const isi = `Siapkan publikasi IG Story ini. Rencana awal: ${t.tanggal_tayang} pukul ${t.jam_tayang} WIB (boleh disesuaikan jika ada alasan kuat, tetap di hari yang sama).
Tema: ${t.tema}
Naskah: ${JSON.stringify(t.naskah)}
Desain: ${JSON.stringify(t.desain)}${teksKupon(kupon)}${kupon ? `
Link stiker otomatis memakai link referal (?ref=${kupon.kode}) sehingga kode langsung terpasang di checkout. Template balasan DM wajib menyebut kode ${kupon.kode}.` : ""}

Pemilik akan mengunggah sendiri lewat Instagram / Meta Business Suite, jadi buat checklist yang praktis (urutan slide, stiker link di slide terakhir, stiker interaktif, simpan ke Highlight bila cocok). Template balasan DM harus mengarahkan ke website untuk memesan dan tidak boleh menjanjikan hal di luar fakta usaha.`;
  const hasil = await tanyaAi<Record<string, unknown>>(
    `${konteksToko(tutup)}\n\nPeranmu: LARAS, Admin Media Sosial. Kamu memastikan konten tayang di waktu yang tepat dan siap diunggah tanpa bingung.`,
    isi,
    schema,
    'low',
  );
  return {
    ...hasil,
    tanggal_tayang: /^\d{4}-\d{2}-\d{2}$/.test(String(hasil.tanggal_tayang)) ? hasil.tanggal_tayang : t.tanggal_tayang,
    jam_tayang: /^\d{2}:\d{2}$/.test(String(hasil.jam_tayang)) ? hasil.jam_tayang : t.jam_tayang,
    link_tujuan: hasil.link_tujuan === 'beranda' ? 'beranda' : 'katalog',
    teks_stiker_link: potong(hasil.teks_stiker_link, 30) || 'PESAN DI SINI',
    stiker_interaktif: potong(hasil.stiker_interaktif, 300),
    langkah_posting: daftar(hasil.langkah_posting).map((l) => potong(l, 300)).filter(Boolean),
    balasan_dm: potong(hasil.balasan_dm, 1000),
  };
}

// ---------------------------------------------------------
// 5) BIMA — Pemeriksaan akhir (cek harga otomatis + tinjauan AI)
// ---------------------------------------------------------
function cekHarga(t: Tugas, produk: FaktaProduk[]): string[] {
  const boleh = new Set(produk.map((p) => p.harga_jual));
  const teks = JSON.stringify([t.naskah, t.desain, t.jadwal]);
  const masalah: string[] = [];
  for (const m of teks.matchAll(/Rp\s?([\d.]+)/gi)) {
    const nilai = Number(m[1].replace(/\./g, ''));
    if (nilai > 0 && !boleh.has(nilai)) masalah.push(`Harga "${m[0]}" tidak cocok dengan harga produk mana pun di website`);
  }
  return [...new Set(masalah)];
}

async function periksa(t: Tugas, produk: FaktaProduk[], tutup: Date | null, kupon: KodeAktif | null) {
  const otomatis = cekHarga(t, produk);
  const terpilih = produk.filter((p) => t.produk_ids.includes(p.id));
  const schema = obj({
    lolos: { type: 'boolean' },
    skor: { type: 'integer', description: 'Kualitas 1-10' },
    masalah: arr({ type: 'string' }, 'Masalah yang HARUS diperbaiki; kosong jika tidak ada'),
    catatan: str('Catatan singkat untuk pemilik, 1-2 kalimat'),
  });
  const isi = `Periksa konten ini sebelum diserahkan ke pemilik untuk disetujui.
Cek: fakta & harga sesuai data, tidak melanggar aturan, bahasa enak dibaca, ajakan jelas, sesuai brief.

Brief: ${t.tema} — ${t.brief ?? '-'}${teksKupon(kupon)}
Produk (data resmi):
${teksProduk(terpilih)}
Naskah: ${JSON.stringify(t.naskah)}
Desain: ${JSON.stringify(t.desain)}
Jadwal: ${JSON.stringify(t.jadwal)}
${otomatis.length ? `\nPemeriksaan otomatis menemukan:\n- ${otomatis.join('\n- ')}` : ''}`;
  const hasil = await tanyaAi<{ lolos: boolean; skor: number; masalah: string[]; catatan: string }>(
    `${konteksToko(tutup)}\n\nPeranmu: BIMA, Manajer Konten. Sekarang kamu memeriksa hasil kerja tim dengan teliti tapi tidak rewel; tandai lolos=false hanya untuk masalah nyata.`,
    isi,
    schema,
    'medium',
  );
  const masalah = [...otomatis, ...daftar(hasil.masalah).map((m) => potong(m, 300)).filter(Boolean)];
  return {
    catatan: potong(hasil.catatan, 500),
    masalah,
    lolos: hasil.lolos === true && otomatis.length === 0,
    skor: Math.min(10, Math.max(1, Math.round(Number(hasil.skor) || 5))),
  };
}

// =========================================================
// TAHAP 2 — NADIA (CS Chat) & DIMAS (Analis)
// =========================================================

/** Jumlah Rupiah dalam teks yang tidak ada di daftar angka yang diizinkan. */
function rupiahAsing(teks: string, boleh: Set<number>): string[] {
  const asing: string[] = [];
  for (const m of teks.matchAll(/Rp\s?([\d.]+)/gi)) {
    const nilai = Number(m[1].replace(/\./g, ''));
    if (nilai > 0 && !boleh.has(nilai)) asing.push(m[0]);
  }
  return [...new Set(asing)];
}

/** Sembunyikan nomor HP & email sebelum teks dikirim ke model AI. */
function samarkan(teks: string) {
  return teks
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]')
    .replace(/(\+?\d[\d\s-]{8,}\d)/g, '[nomor]');
}

const STATUS_LUNAS = ['dibayar', 'dibelikan', 'dikirim', 'selesai'];
const LABEL_STATUS: Record<string, string> = {
  menunggu_pembayaran: 'menunggu pembayaran',
  dibayar: 'sudah dibayar, menunggu dibelikan di UAE',
  dibelikan: 'sudah dibelikan di UAE, menunggu dibawa pulang',
  dikirim: 'sudah dikirim ke alamat pembeli',
  selesai: 'selesai',
  dibatalkan: 'dibatalkan',
};

const FAQ_TOKO = `Ketentuan toko (dari halaman Syarat & Ketentuan):
- Harga sudah termasuk jasa titip. Tidak ada ongkir internasional. Ongkir domestik dari kota kedatangan ke alamat pembeli (jika ada) diinformasikan admin via WhatsApp.
- Pembayaran via QRIS, lunas atau DP sesuai kesepakatan dengan admin. Pesanan diproses setelah pembayaran dikonfirmasi admin. Pesanan yang belum dibayar 2×24 jam dapat dibatalkan.
- Estimasi barang tiba di Indonesia 1–2 minggu setelah PO ditutup, lalu dikirim ke alamat pembeli. Estimasi bisa berubah (jadwal penerbangan dll).
- Barang TIDAK bisa dibatalkan setelah dibelikan di UAE. Jika barang tidak tersedia di toko, dana item itu dikembalikan penuh atau ditawarkan pengganti.
- Cara pesan: buka website → pilih produk di Katalog → Keranjang → Checkout isi data → bayar QRIS → konfirmasi via WhatsApp. Status pesanan bisa dicek di menu "Cek Pesanan" (kode pesanan + 4 digit terakhir nomor WA).`;

// ---------------------------------------------------------
// 6) NADIA — CS Chat: draf balasan untuk pesan pembeli
// ---------------------------------------------------------
/** Nadia menyusun draf balasan (tanpa menyimpan). `percakapan` = riwayat chat beberapa baris. */
async function susunBalasan(db: Db, pesanAsli: string, kodeInput: string, situs: string, percakapan = false) {
  const [{ produk, tutup }, kodeAktif] = await Promise.all([muatToko(db), muatKode(db)]);
  // Kode referal yang DISEBUT pembeli di chat → link otomatis memasang kodenya di checkout.
  // Kode tidak pernah ditawarkan ke pembeli yang tidak menyebutnya (komisinya milik pemilik kode).
  const refPembeli = kodeDisebut(pesanAsli, kodeAktif);
  const qRef = refPembeli.length ? `?ref=${refPembeli[refPembeli.length - 1]}` : '';
  const pesan = samarkan(pesanAsli);

  // Kode pesanan dari isian atau terdeteksi di pesan pembeli.
  const kode = (kodeInput || pesanAsli.match(/STJ-\d{6}-[A-Z0-9]{4}/i)?.[0] || '').toUpperCase();
  let infoPesanan = '';
  const bolehRp = new Set<number>();
  for (const p of produk) for (let q = 1; q <= 10; q++) bolehRp.add(p.harga_jual * q);

  if (kode) {
    const { data: ps } = await db
      .from('pesanan')
      .select('kode,status,subtotal,diskon,total,dibuat_pada,item_pesanan(nama_produk,qty,harga_jual)')
      .eq('kode', kode)
      .maybeSingle();
    if (ps) {
      const item = daftar<Record<string, unknown>>(ps.item_pesanan);
      [ps.subtotal, ps.diskon, ps.total].forEach((n) => bolehRp.add(Number(n)));
      item.forEach((i) => {
        bolehRp.add(Number(i.harga_jual));
        bolehRp.add(Number(i.harga_jual) * Number(i.qty));
      });
      // Hanya data pesanan yang dibutuhkan — TANPA nama, alamat, atau nomor WA pembeli.
      infoPesanan = `Data pesanan ${ps.kode} (resmi dari database):
- Status: ${LABEL_STATUS[ps.status as string] ?? ps.status}
- Dibuat: ${tglWib(new Date(ps.dibuat_pada as string))} WIB
- Item: ${item.map((i) => `${i.nama_produk} ×${i.qty} @ ${formatRp(Number(i.harga_jual))}`).join('; ')}
- Subtotal ${formatRp(Number(ps.subtotal))}${Number(ps.diskon) > 0 ? `, diskon ${formatRp(Number(ps.diskon))}` : ''}, total ${formatRp(Number(ps.total))}`;
    } else {
      infoPesanan = `Kode pesanan ${kode} TIDAK ditemukan di database. Minta pembeli mengecek ulang kodenya.`;
    }
  }

  const schema = obj({
    balasan: str('Draf balasan siap kirim ke pembeli (WhatsApp/DM IG), maks 900 karakter'),
    niat: { type: 'string', enum: ['tanya_produk', 'cara_pesan', 'status_pesanan', 'pembayaran', 'keluhan', 'lainnya'] },
    perlu_admin: { type: 'boolean', description: 'true jika butuh keputusan/tindakan manusia (refund, komplain, nego, data tidak ada)' },
    alasan_perlu_admin: str('Jika perlu_admin true: apa yang harus dicek/diputuskan pemilik. Kosongkan jika false.'),
    produk_ids: arr({ type: 'integer' }, 'id produk yang dibahas, boleh kosong'),
  });

  const isi = `Hari ini ${hariIniWib()}. ${
    percakapan
      ? 'Riwayat chat WhatsApp (baris "Pembeli:" dari pembeli, "Toko:" balasan kita sebelumnya). Balas pesan TERAKHIR pembeli dengan memperhatikan konteks:'
      : 'Pesan dari pembeli:'
  }
"""
${pesan}
"""

${infoPesanan || 'Pembeli tidak menyebut kode pesanan.'}

Link yang boleh dipakai (tulis PERSIS seperti ini): katalog ${situs}/katalog${qRef} · beranda ${situs}/${qRef} · cek pesanan ${situs}/cek-pesanan
${
  refPembeli.length
    ? `Pembeli menyebut kode referal resmi ${refPembeli.join(', ')} (${kodeAktif
        .filter((k) => refPembeli.includes(k.kode))
        .map((k) => `${k.kode}: hemat ${k.diskon_persen}% dari subtotal`)
        .join('; ')}). Kode itu SAH. Saat memberi link katalog/beranda, pakai link di atas (kodenya otomatis terpasang di checkout) dan ingatkan diskonnya.`
    : 'Pembeli tidak menyebut kode referal. JANGAN menawarkan atau mengarang kode referal/diskon apa pun. Jika pembeli menanyakan kode yang tidak ada di daftar resmi, bilang kodenya tidak berlaku.'
}

${FAQ_TOKO}

Daftar produk aktif (harga resmi):
${teksProduk(produk)}`;

  const hasil = await tanyaAi<{
    balasan: string;
    niat: string;
    perlu_admin: boolean;
    alasan_perlu_admin: string;
    produk_ids: number[];
  }>(
    `${konteksToko(tutup)}

Peranmu: NADIA, Customer Service. Kamu menyiapkan DRAF balasan chat pembeli; pemilik toko yang akan membaca dan mengirimnya.
- Jawab hanya berdasarkan data di atas. Jika informasinya tidak ada (mis. ongkir domestik ke kota tertentu, produk yang tidak ada di katalog, stok di toko UAE), katakan akan dicek admin dan set perlu_admin=true.
- Jangan menjanjikan refund, diskon, atau pengecualian aturan; itu keputusan pemilik (perlu_admin=true).
- Untuk keluhan: minta maaf dengan tulus, tunjukkan empati, katakan akan segera ditindaklanjuti (perlu_admin=true).
- Jangan meminta data pribadi lewat chat kecuali kode pesanan.
- JANGAN pernah menyebut id produk, angka stok, atau istilah teknis database ke pembeli. Sebut nama produk & harga Rupiah saja.
- Jika ditanya "ada apa saja", sebutkan kategori beserta 2–3 contoh produk populer (nama + harga), lalu arahkan ke link katalog.
- Bahasa Indonesia santai yang natural seperti admin olshop; boleh 1–2 emoji. Jangan meminta kode pesanan kecuali pembeli menanyakan pesanannya.
- Sapa dengan "Kak", singkat, ramah, dan akhiri dengan ajakan/langkah berikutnya yang jelas.`,
    isi,
    schema,
    'low',
  );

  const balasan = buangUlangan(potong(hasil.balasan, 1500));
  if (!balasan) throw new Error('Nadia belum berhasil menyusun balasan, coba lagi');
  const asing = rupiahAsing(balasan, bolehRp);
  const peringatan = asing.map((r) => `Harga "${r}" tidak cocok dengan data website — cek sebelum dikirim`);
  if (kode && !infoPesanan.startsWith('Data')) peringatan.push(`Kode ${kode} tidak ditemukan`);
  const niat = ['tanya_produk', 'cara_pesan', 'status_pesanan', 'pembayaran', 'keluhan', 'lainnya'].includes(hasil.niat)
    ? hasil.niat
    : 'lainnya';
  const perluAdmin = hasil.perlu_admin === true || niat === 'keluhan' || peringatan.length > 0;
  return { balasan, niat, perluAdmin, alasan: potong(hasil.alasan_perlu_admin, 500) || null, peringatan, kode };
}

async function balasChat(db: Db, pesanAsli: string, kodeInput: string, situs: string) {
  const r = await susunBalasan(db, pesanAsli, kodeInput, situs);
  const { niat, perluAdmin } = r;
  const { data: baris, error } = await db
    .from('balasan_cs')
    .insert({
      pesan: potong(pesanAsli, 2000),
      kode_pesanan: r.kode || null,
      balasan: r.balasan,
      niat,
      perlu_admin: perluAdmin,
      alasan: r.alasan,
      peringatan: r.peringatan,
    })
    .select('*')
    .single();
  if (error) throw new Error(`Gagal menyimpan balasan: ${error.message}`);
  await db.from('log_kantor_ai').insert({
    karyawan: 'Nadia',
    pesan: `Menyiapkan balasan chat (${niat.replace('_', ' ')})${perluAdmin ? ' — perlu dicek admin' : ''} · model: ${modelTerakhir}`,
  });
  return baris;
}

// ---------------------------------------------------------
// 6b) NADIA di Kotak Masuk WhatsApp: draf dari riwayat chat & kirim (API resmi)
// ---------------------------------------------------------
const JENDELA_24_JAM = 24 * 3600_000;

async function drafWa(db: Db, percakapanId: string, situs: string) {
  const { data: pc } = await db.from('percakapan_wa').select('*').eq('id', percakapanId).maybeSingle();
  if (!pc) throw new Error('Percakapan tidak ditemukan');
  const { data: pesan } = await db
    .from('pesan_wa')
    .select('arah,isi,wa_message_id,dibuat_pada')
    .eq('percakapan_id', percakapanId)
    .order('dibuat_pada', { ascending: false })
    .limit(12);
  const riwayat = daftar<{ arah: string; isi: string; wa_message_id: string | null }>(pesan).reverse();
  const terakhirMasuk = [...riwayat].reverse().find((m) => m.arah === 'masuk');
  if (!terakhirMasuk) throw new Error('Belum ada pesan dari pembeli untuk dibalas');
  // Hanya isi chat yang dikirim ke AI — tanpa nama & nomor pembeli (nomor/email di isi chat disamarkan).
  const teksRiwayat = riwayat.map((m) => `${m.arah === 'masuk' ? 'Pembeli' : 'Toko'}: ${potong(m.isi, 600)}`).join('\n');
  const r = await susunBalasan(db, teksRiwayat, '', situs, true);
  const { data: baru, error } = await db
    .from('percakapan_wa')
    .update({
      draf: r.balasan,
      draf_niat: r.niat,
      draf_perlu_admin: r.perluAdmin,
      draf_catatan: r.alasan,
      draf_peringatan: r.peringatan,
      draf_untuk: terakhirMasuk.wa_message_id,
    })
    .eq('id', percakapanId)
    .select('*')
    .single();
  if (error) throw new Error(`Gagal menyimpan draf: ${error.message}`);
  await db.from('log_kantor_ai').insert({
    karyawan: 'Nadia',
    pesan: `Menyiapkan draf balasan WhatsApp (${r.niat.replace('_', ' ')})${r.perluAdmin ? ' — perlu dicek admin' : ''} · model: ${modelTerakhir}`,
  });
  return baru;
}

/**
 * Jalur kirim WhatsApp:
 *   'resmi' → WhatsApp Cloud API (butuh WA_TOKEN & WA_PHONE_NUMBER_ID)
 *   'webjs' → masuk antrean, dikirim bot whatsapp-web.js di komputer Anda (folder wa-bot/)
 * Secret WA_JALUR boleh diisi untuk memaksa; jika kosong: 'resmi' bila WA_TOKEN ada, selain itu 'webjs'.
 */
const jalurWa = () => Deno.env.get('WA_JALUR') ?? (Deno.env.get('WA_TOKEN') ? 'resmi' : 'webjs');

async function kirimWa(db: Db, percakapanId: string, isi: string) {
  const { data: pc } = await db.from('percakapan_wa').select('id,no_wa,terakhir_masuk_pada').eq('id', percakapanId).maybeSingle();
  if (!pc) throw new Error('Percakapan tidak ditemukan');
  // Aturan WhatsApp (dan pengaman anti-blokir untuk bot): hanya membalas dalam 24 jam sejak pesan terakhir pembeli.
  const masuk = pc.terakhir_masuk_pada ? new Date(pc.terakhir_masuk_pada as string).getTime() : 0;
  if (Date.now() - masuk > JENDELA_24_JAM) {
    throw new Error('Sudah lewat 24 jam sejak pesan terakhir pembeli. Balas dari aplikasi WA Business di HP atau tunggu pembeli chat lagi.');
  }

  if (jalurWa() === 'webjs') {
    // Masuk antrean; bot wa-bot mengirimkannya (dengan jeda & status mengetik).
    const sekarang = new Date().toISOString();
    const { data: pesan, error } = await db
      .from('pesan_wa')
      .insert({ percakapan_id: percakapanId, arah: 'keluar', isi, status: 'antri', sumber: 'api', dibuat_pada: sekarang })
      .select('*')
      .single();
    if (error) throw new Error(`Gagal memasukkan antrean: ${error.message}`);
    await db
      .from('percakapan_wa')
      .update({ pesan_terakhir: isi.slice(0, 200), terakhir_pada: sekarang, belum_dibaca: 0, draf: null, draf_untuk: null, draf_peringatan: [], draf_catatan: null })
      .eq('id', percakapanId);
    return pesan;
  }

  const token = Deno.env.get('WA_TOKEN');
  const idNomor = Deno.env.get('WA_PHONE_NUMBER_ID');
  if (!token || !idNomor) throw new Error('WA_TOKEN / WA_PHONE_NUMBER_ID belum diisi di Supabase → Edge Functions → Secrets');
  const res = await fetch(`https://graph.facebook.com/${Deno.env.get('WA_API_VERSION') ?? 'v23.0'}/${idNomor}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to: pc.no_wa, type: 'text', text: { body: isi, preview_url: true } }),
    signal: AbortSignal.timeout(20_000),
  });
  const hasil = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = (hasil as { error?: { message?: string; error_data?: { details?: string } } }).error;
    throw new Error(`WhatsApp menolak pesan: ${e?.error_data?.details ?? e?.message ?? res.status}`);
  }
  const waId = (hasil as { messages?: { id: string }[] }).messages?.[0]?.id ?? null;
  const sekarang = new Date().toISOString();
  const { data: pesan, error } = await db
    .from('pesan_wa')
    .insert({ percakapan_id: percakapanId, arah: 'keluar', wa_message_id: waId, isi, status: 'terkirim', sumber: 'api', dibuat_pada: sekarang })
    .select('*')
    .single();
  if (error) throw new Error(`Terkirim, tapi gagal dicatat: ${error.message}`);
  await db
    .from('percakapan_wa')
    .update({ pesan_terakhir: isi.slice(0, 200), terakhir_pada: sekarang, belum_dibaca: 0, draf: null, draf_untuk: null, draf_peringatan: [], draf_catatan: null })
    .eq('id', percakapanId);
  return pesan;
}

/**
 * Mode "Nadia balas otomatis" (dipicu bot wa-bot setelah pembeli selesai mengetik).
 * Dikirim langsung, termasuk keluhan & yang ditandai "perlu admin" (atas izin pemilik; dicatat di log
 * agar ditindaklanjuti). Hanya ditahan jadi draf bila harga tidak cocok dengan data website
 * atau pembeli mengirim gambar/suara/file (AI tidak bisa melihat isinya).
 */
async function balasOtomatis(db: Db, percakapanId: string, situs: string) {
  const { data: setel } = await db.from('status_wa_bot').select('*').eq('id', 1).maybeSingle();

  const pesanTerakhir = async () =>
    (
      await db
        .from('pesan_wa')
        .select('arah,tipe,wa_message_id,media_path,media_mime')
        .eq('percakapan_id', percakapanId)
        .order('dibuat_pada', { ascending: false })
        .limit(1)
        .maybeSingle()
    ).data as { arah: string; tipe: string | null; wa_message_id: string | null; media_path: string | null; media_mime: string | null } | null;
  const akhir = await pesanTerakhir();
  if (!akhir || akhir.arah !== 'masuk') return { dikirim: false, alasan: 'Chat sudah dibalas' };

  // Pembeli mengirim gambar → Rani cek apakah ini bukti bayar (jalan walau mode balas otomatis mati).
  if (setel?.cek_bayar_otomatis !== false && akhir.tipe === 'image' && akhir.media_path) {
    const { data: pcb } = await db.from('percakapan_wa').select('id,no_wa,nama').eq('id', percakapanId).maybeSingle();
    const bukti = pcb ? await cekBuktiBayar(db, pcb as { id: string; no_wa: string }, { ...akhir, media_path: akhir.media_path }) : null;
    if (bukti && bukti.jenis !== 'bukan_bukti') return await tanggapiBukti(db, percakapanId, akhir.wa_message_id, bukti, situs, !!setel?.balas_otomatis);
  }

  if (!setel?.balas_otomatis) return { dikirim: false, alasan: 'Mode balas otomatis mati' };

  // Ambil alih manusia: pembeli minta admin, atau admin baru membalas sendiri dari HP → Nadia diam.
  const { data: riwayat } = await db
    .from('pesan_wa')
    .select('arah,sumber,isi,dibuat_pada')
    .eq('percakapan_id', percakapanId)
    .order('dibuat_pada', { ascending: false })
    .limit(30);
  const sekarang = Date.now();
  const baris = daftar<{ arah: string; sumber: string | null; isi: string | null; dibuat_pada: string }>(riwayat);
  const dalam = (iso: string, jam: number) => sekarang - new Date(iso).getTime() < jam * 3600_000;
  if (baris.some((m) => m.arah === 'masuk' && dalam(m.dibuat_pada, 24) && MINTA_ADMIN.test(m.isi ?? ''))) {
    return { dikirim: false, alasan: 'Pembeli minta bicara dengan admin — balas manual' };
  }
  if (baris.some((m) => m.arah === 'keluar' && m.sumber === 'aplikasi' && dalam(m.dibuat_pada, 2))) {
    return { dikirim: false, alasan: 'Admin sedang menangani chat ini (membalas dari HP < 2 jam lalu)' };
  }

  const pc = await drafWa(db, percakapanId, situs);
  const { data: info } = await db.from('percakapan_wa').select('nama').eq('id', percakapanId).maybeSingle();
  const siapa = (info?.nama as string) || 'pembeli';
  const tinggalkan = async (alasan: string) => {
    await db
      .from('log_kantor_ai')
      .insert({ karyawan: 'Nadia', pesan: `Chat WA dari ${siapa} tidak dibalas otomatis (${alasan}) — draf menunggu dicek admin` });
    return { dikirim: false, alasan };
  };
  if (akhir.tipe && akhir.tipe !== 'chat') return tinggalkan('pembeli mengirim gambar/suara/file');
  const peringatan = (pc.draf_peringatan as string[] | null) ?? [];
  if (peringatan.some((p) => p.startsWith('Harga'))) return tinggalkan('harga tidak cocok dengan data website');
  if (!pc.draf) return tinggalkan('draf kosong');

  // Selama AI menyusun, mungkin pembeli chat lagi atau admin sudah membalas dari HP → jangan kirim draf basi.
  const kini = await pesanTerakhir();
  if (!kini || kini.arah !== 'masuk' || kini.wa_message_id !== pc.draf_untuk)
    return { dikirim: false, alasan: 'Ada pesan baru, draf dilewati' };

  await kirimWa(db, percakapanId, pc.draf as string);
  await db.from('log_kantor_ai').insert({
    karyawan: 'Nadia',
    pesan: pc.draf_perlu_admin
      ? `Membalas otomatis chat WA dari ${siapa} — PERLU DITINDAKLANJUTI: ${pc.draf_catatan || pc.draf_niat}`
      : `Membalas otomatis chat WA dari ${siapa}`,
  });
  return { dikirim: true };
}

// ---------------------------------------------------------
// 6c) RANI — cek bukti bayar QRIS dari WhatsApp
// AI (vision) hanya MEMBACA gambar: nominal, penerima, berhasil/tidak.
// Keputusan lunas dibuat kode di sini: nominal harus SAMA PERSIS dengan total
// pesanan yang masih "menunggu pembayaran" milik pembeli itu, dan penerimanya
// merchant QRIS toko. Selain itu → admin cek manual.
// ---------------------------------------------------------
const MERCHANT_QRIS = () => Deno.env.get('QRIS_MERCHANT') ?? 'STAR CELL';
const NMID_QRIS = () => Deno.env.get('QRIS_NMID') ?? 'ID1026493966745';
const normNo = (v: string) => {
  const d = String(v ?? '').replace(/\D/g, '');
  return d.startsWith('0') ? `62${d.slice(1)}` : d;
};
const hurufAngka = (v: string) => String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

function keBase64(buf: ArrayBuffer) {
  const b = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

interface PesananTunggu {
  id: string;
  kode: string;
  total: number;
  status: string;
  nama: string;
}

type HasilBukti =
  | { jenis: 'lunas'; pesanan: PesananTunggu; nominal: number }
  | {
      jenis: 'cek_manual';
      alasan: string;
      pesanan: PesananTunggu | null;
      nominal: number;
      /** total tagihan − nominal di bukti (positif = kurang bayar, negatif = lebih bayar). */
      selisih?: number;
      /** pesanan yang dimaksud sudah tercatat lunas sebelumnya */
      sudahLunas?: boolean;
    }
  | { jenis: 'bukan_bukti' };

const POLA_KODE = /STJ-\d{6}-[A-Z0-9]{4}/g;
const kePesanan = (p: Record<string, any>): PesananTunggu => ({
  id: p.id,
  kode: p.kode,
  total: Number(p.total),
  status: p.status,
  nama: p.pemesan?.nama ?? '',
});

async function cekBuktiBayar(
  db: Db,
  pc: { id: string; no_wa: string },
  msg: { wa_message_id: string | null; media_path: string; media_mime: string | null },
): Promise<HasilBukti | null> {
  // 1) Kode pesanan yang dimaksud pembeli: kode TERBARU di chat (termasuk keterangan gambar ini).
  const { data: chat } = await db
    .from('pesan_wa')
    .select('isi')
    .eq('percakapan_id', pc.id)
    .eq('arah', 'masuk')
    .order('dibuat_pada', { ascending: false })
    .limit(30);
  let kode = daftar<{ isi: string }>(chat)
    .map((m) => (m.isi ?? '').toUpperCase().match(POLA_KODE)?.at(-1))
    .find(Boolean) as string | undefined;

  // 2) Tagihan yang masih menunggu pembayaran milik nomor WA ini (cadangan jika tidak ada kode).
  const { data: ps } = await db
    .from('pesanan')
    .select('id,kode,total,status,dibuat_pada,pemesan(nama,no_wa)')
    .eq('status', 'menunggu_pembayaran')
    .gte('dibuat_pada', new Date(Date.now() - 45 * 864e5).toISOString())
    .order('dibuat_pada', { ascending: false })
    .limit(200);
  const nomor = normNo(pc.no_wa);
  const tagihanNomor = daftar<Record<string, any>>(ps)
    .filter((p) => normNo(p.pemesan?.no_wa) === nomor)
    .map(kePesanan);
  if (!kode && !tagihanNomor.length) return null; // tidak ada tagihan → perlakukan seperti gambar biasa

  // Pesanan dari kode di chat dicari SEBELUM membaca gambar, agar tetap tertaut walau AI gagal.
  const cariKode = async (k: string) => {
    const { data: pk } = await db.from('pesanan').select('id,kode,total,status,pemesan(nama,no_wa)').eq('kode', k).maybeSingle();
    return pk ? kePesanan(pk as Record<string, any>) : null;
  };
  const pesananKode = kode ? await cariKode(kode) : null;

  // 3) Baca gambar dengan AI (model yang bisa melihat gambar).
  const { data: file, error } = await db.storage.from('wa-media').download(msg.media_path);
  const cadangan = pesananKode ?? tagihanNomor[0] ?? null;
  if (error || !file) return { jenis: 'cek_manual', alasan: 'gambar bukti tidak bisa dibuka', pesanan: cadangan, nominal: 0 };
  if (file.size > 5 * 1024 * 1024) return { jenis: 'cek_manual', alasan: 'gambar terlalu besar untuk dicek AI', pesanan: cadangan, nominal: 0 };
  const dataUri = `data:${msg.media_mime || 'image/jpeg'};base64,${keBase64(await file.arrayBuffer())}`;

  const schema = obj({
    bukti_bayar: { type: 'boolean', description: 'true jika gambar adalah bukti/struk transfer atau pembayaran QRIS' },
    berhasil: { type: 'boolean', description: 'true jika tertulis berhasil/sukses/success (bukan pending/gagal)' },
    nominal: { type: 'integer', description: 'Jumlah yang dibayar dalam Rupiah tanpa titik (mis. 122000); 0 jika tidak terbaca' },
    penerima: str('Nama MERCHANT/penerima (mis. baris "Merchant Name"/"Nama merchant"/"Penerima"), BUKAN nama aplikasi/acquirer seperti GoPay/DANA/OVO; kosong jika tidak ada'),
    nmid: str('NMID/Merchant PAN/ID merchant jika tertulis (mis. ID10...); kosong jika tidak ada'),
    waktu: str('Tanggal & jam transaksi seperti tertulis; kosong jika tidak ada'),
    kode_di_gambar: str('Kode berawalan STJ- yang tertulis di gambar (mis. di berita/catatan transfer); kosong jika tidak ada'),
    mencurigakan: { type: 'boolean', description: 'true HANYA jika ada tanda nyata gambar diedit/palsu atau angka terpotong' },
    alasan_curiga: str('Jika mencurigakan: jelaskan singkat; jika tidak: kosong'),
  });
  let baca: {
    bukti_bayar: boolean;
    berhasil: boolean;
    nominal: number;
    penerima: string;
    nmid: string;
    waktu: string;
    kode_di_gambar: string;
    mencurigakan: boolean;
    alasan_curiga: string;
  };
  try {
    baca = await tanyaAi(
      `Peranmu: RANI, Admin Pesanan STARJASTIP. Kamu membaca bukti pembayaran dengan teliti dan jujur. Jangan menebak angka yang tidak terbaca.
PENTING: hari ini ${tglWib(new Date())} WIB — tahun ${new Date().getFullYear()} BUKAN masa depan. Jam di struk bisa berbeda beberapa jam karena zona waktu (WIB/WITA/WIT, atau pembeli sedang di luar negeri seperti UAE GMT+4); itu wajar.
Tandai mencurigakan HANYA untuk tanda visual nyata pemalsuan (huruf/angka tidak sejajar, font berbeda, bekas tempelan/edit, angka terpotong). Tanggal, jam, dan tahun BUKAN alasan untuk menandai mencurigakan.`,
      'Baca gambar ini. Apakah ini bukti pembayaran? Tulis nominal yang dibayar (bukan saldo, bukan biaya admin), nama penerima/merchant, status, waktu transaksi, dan kode STJ- jika ada di berita transfer.',
      schema,
      'low',
      dataUri,
    );
  } catch (e) {
    return { jenis: 'cek_manual', alasan: `AI belum bisa membaca gambar: ${(e as Error).message}`, pesanan: cadangan, nominal: 0 };
  }
  if (!baca.bukti_bayar) return { jenis: 'bukan_bukti' };
  const kodeGambar = kode ? undefined : String(baca.kode_di_gambar ?? '').toUpperCase().match(POLA_KODE)?.[0];
  kode ??= kodeGambar;

  const nominal = Math.round(Number(baca.nominal) || 0);
  const ringkas = `Rp${nominal.toLocaleString('id-ID')} ke "${baca.penerima || '-'}" (${baca.waktu || 'waktu tidak terbaca'})`;

  // 4) Tentukan pesanan yang dibayar.
  let target: PesananTunggu | null = null;
  if (kode) {
    // Pembeli menyebut kode → HANYA pesanan itu yang dibandingkan (tidak menebak pesanan lain).
    target = kodeGambar ? await cariKode(kodeGambar) : pesananKode;
    if (!target) return { jenis: 'cek_manual', alasan: `kode pesanan ${kode} tidak ditemukan — ${ringkas}`, pesanan: tagihanNomor[0] ?? null, nominal };
  } else {
    const cocok = tagihanNomor.filter((p) => p.total === nominal);
    if (cocok.length > 1)
      return { jenis: 'cek_manual', alasan: `nominal ${ringkas} sama dengan beberapa pesanan (${cocok.map((p) => p.kode).join(', ')})`, pesanan: null, nominal };
    target = cocok[0] ?? (tagihanNomor.length === 1 ? tagihanNomor[0] : null);
    if (!target)
      return {
        jenis: 'cek_manual',
        alasan: `nominal ${ringkas} tidak sama dengan tagihan mana pun (${tagihanNomor.map((p) => `${p.kode} ${formatRp(p.total)}`).join(', ')})`,
        pesanan: null,
        nominal,
      };
  }

  // 5) Bandingkan total tagihan pesanan itu dengan nominal transfer di gambar.
  if (target.status !== 'menunggu_pembayaran') {
    return target.status === 'dibatalkan'
      ? { jenis: 'cek_manual', alasan: `pesanan ${target.kode} berstatus dibatalkan — ${ringkas}`, pesanan: target, nominal }
      : { jenis: 'cek_manual', alasan: `pesanan ${target.kode} sudah tercatat lunas sebelumnya; bukti baru ${ringkas} (bayar dobel?)`, pesanan: target, nominal, sudahLunas: true };
  }
  const selisih = target.total - nominal;
  const alasan = !baca.berhasil
    ? `status transaksi bukan "berhasil" — ${ringkas}`
    : !nominal
      ? 'nominal di bukti tidak terbaca'
      : selisih !== 0
        ? `nominal ${ringkas} ≠ total ${target.kode} ${formatRp(target.total)} (${selisih > 0 ? 'kurang' : 'lebih'} ${formatRp(Math.abs(selisih))})`
        : !(hurufAngka(baca.penerima).includes(hurufAngka(MERCHANT_QRIS())) || (!!baca.nmid && hurufAngka(baca.nmid) === hurufAngka(NMID_QRIS())))
          ? `penerima bukan ${MERCHANT_QRIS()} — ${ringkas}`
          : baca.mencurigakan === true
            ? `AI curiga gambar tidak asli: ${baca.alasan_curiga || '-'}`
            : '';
  if (alasan) return { jenis: 'cek_manual', alasan, pesanan: target, nominal, selisih: nominal && selisih ? selisih : undefined };

  // 6) Cocok persis → lunas (hanya jika masih menunggu pembayaran).
  const catatan = `✅ Lunas otomatis (Rani AI, ${tglWib(new Date())} WIB): bukti QRIS ${ringkas} = total ${formatRp(target.total)}. Cocokkan dengan mutasi QRIS sebelum belanja.`;
  const { data: lama } = await db.from('pesanan').select('catatan_admin').eq('id', target.id).maybeSingle();
  const { data: ubah, error: e2 } = await db
    .from('pesanan')
    .update({
      status: 'dibayar',
      dikonfirmasi_oleh: 'Rani (AI)',
      dikonfirmasi_pada: new Date().toISOString(),
      bukti_bayar_path: msg.media_path,
      wa_lunas_dikirim_pada: new Date().toISOString(), // Rani sendiri yang mengabari pembeli
      catatan_admin: [lama?.catatan_admin, catatan].filter(Boolean).join('\n'),
    })
    .eq('id', target.id)
    .eq('status', 'menunggu_pembayaran')
    .select('id');
  if (e2 || !ubah?.length) return { jenis: 'cek_manual', alasan: `gagal mengubah status: ${e2?.message ?? 'status sudah berubah'}`, pesanan: target, nominal };
  return { jenis: 'lunas', pesanan: target, nominal };
}

/** Ucapan terima kasih + notifikasi ke pemilik setelah Rani mengecek bukti bayar. */
async function tanggapiBukti(
  db: Db,
  percakapanId: string,
  untuk: string | null,
  b: Exclude<HasilBukti, { jenis: 'bukan_bukti' }>,
  situs: string,
  kirim: boolean,
) {
  const p = b.pesanan;
  const sapa = p?.nama ? ` ${p.nama.trim().split(/\s+/)[0]}` : '';
  const lunas = b.jenis === 'lunas';
  const balasan = lunas
    ? `Terima kasih Kak${sapa} 🙏 Pembayaran ${formatRp(b.nominal)} untuk pesanan *${p!.kode}* sudah kami terima dan sesuai dengan total tagihan, status pesanan sekarang *Sudah dibayar* ✅\n\nBarang akan kami belikan langsung di UAE. Status pesanan bisa dicek kapan saja di ${situs}/cek-pesanan 😊`
    : b.sudahLunas
      ? `Terima kasih Kak${sapa} 🙏 Pesanan *${p!.kode}* sudah tercatat lunas sebelumnya. Kalau ini pembayaran tambahan, admin akan mengecek dan mengabari Kakak ya 😊`
      : b.selisih && p
        ? `Terima kasih Kak${sapa} 🙏 Bukti pembayarannya sudah kami terima. Nominal di bukti ${formatRp(b.nominal)}, sedangkan total pesanan *${p.kode}* ${formatRp(p.total)} (${b.selisih > 0 ? 'kurang' : 'lebih'} ${formatRp(Math.abs(b.selisih))}). Admin akan mengecek dan mengabari Kakak secepatnya ya 😊`
        : `Terima kasih Kak${sapa} 🙏 Bukti pembayarannya sudah kami terima. Admin akan mengecek dan mengonfirmasi pesanan${p ? ` *${p.kode}*` : ''} secepatnya ya 😊`;

  if (!lunas && p) {
    // Simpan bukti di pesanan agar admin tinggal mencocokkan.
    await db.from('pesanan').update({ bukti_bayar_path: (await pesanTerakhirMedia(db, percakapanId)) ?? null }).eq('id', p.id).is('bukti_bayar_path', null);
    // Alasan cek manual juga ditulis di catatan admin pesanan.
    const { data: lama } = await db.from('pesanan').select('catatan_admin').eq('id', p.id).maybeSingle();
    const baris = `🧾 Rani (${tglWib(new Date())} WIB): perlu cek manual — ${b.alasan}`;
    await db
      .from('pesanan')
      .update({ catatan_admin: [lama?.catatan_admin, baris].filter(Boolean).join('\n').slice(-4000) })
      .eq('id', p.id);
  }
  await db.from('log_kantor_ai').insert({
    karyawan: 'Rani',
    pesan: lunas
      ? `Bukti bayar ${p!.kode} cocok (${formatRp(b.nominal)}) → status diubah ke "Sudah dibayar". Cocokkan dengan mutasi QRIS sebelum belanja.`
      : `PERLU DITINDAKLANJUTI: bukti bayar${p ? ` ${p.kode}` : ''} perlu dicek manual — ${b.alasan}`,
  });

  let dikirim = false;
  // Konfirmasi lunas selalu dikirim Rani (walau Nadia balas otomatis OFF); selain itu ikut setelan.
  if (kirim || lunas) {
    await kirimWa(db, percakapanId, balasan);
    dikirim = true;
  } else {
    await db
      .from('percakapan_wa')
      .update({ draf: balasan, draf_niat: 'pembayaran', draf_perlu_admin: !lunas, draf_catatan: lunas ? null : b.alasan, draf_peringatan: [], draf_untuk: untuk })
      .eq('id', percakapanId);
  }
  // Teks untuk notifikasi WA ke pemilik (dikirim bot ke NOTIF_KE / chat sendiri).
  const notif = lunas
    ? `💰 *Pembayaran diterima otomatis*\n${p!.kode} · ${p!.nama} · ${formatRp(b.nominal)}\nStatus → Sudah dibayar. Cocokkan dengan mutasi QRIS sebelum belanja.\n${situs}/admin/pesanan/${p!.id}`
    : `🧾 *Bukti bayar perlu dicek manual*\n${p ? `${p.kode} · ${p.nama} · total ${formatRp(p.total)}\n` : ''}Alasan: ${b.alasan}${p ? `\n${situs}/admin/pesanan/${p.id}` : ''}`;
  return { dikirim, bukti: b.jenis, notif, alasan: b.jenis === 'lunas' ? null : b.alasan, kode: p?.kode ?? null };
}

async function pesanTerakhirMedia(db: Db, percakapanId: string) {
  const { data } = await db
    .from('pesan_wa')
    .select('media_path')
    .eq('percakapan_id', percakapanId)
    .eq('arah', 'masuk')
    .not('media_path', 'is', null)
    .order('dibuat_pada', { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data?.media_path as string | undefined) ?? null;
}

/** Pembeli menulis kata "admin" (mis. "ADMIN", "mau ngobrol sama admin") → ditangani manusia. */
const MINTA_ADMIN = new RegExp(String.raw`(^|[^a-z])admin([^a-z]|$)`, 'i');

/** Bot wa-bot memanggil fungsi ini dengan service role / secret key Supabase. */
async function kunciBot(token: string) {
  if (!token) return false;
  if (token === Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')) return true;
  // Kunci rahasia format baru (sb_secret_...) atau service_role JWT lama yang berbeda dari env:
  // buktikan dengan membaca tabel yang dikunci RLS (hanya kunci rahasia asli yang lolos).
  if (!token.startsWith('sb_secret_') && isiJwt(token).role !== 'service_role') return false;
  const uji = createClient(Deno.env.get('SUPABASE_URL')!, token, { auth: { persistSession: false } });
  const { data, error } = await uji.from('status_wa_bot').select('id').eq('id', 1);
  if (error) console.error('kunciBot:', error.message);
  return !error && (data?.length ?? 0) === 1;
}

// ---------------------------------------------------------
// 7) DIMAS — Analis: laporan penjualan
// Semua ANGKA dihitung di sini dari database; AI hanya menafsirkan.
// ---------------------------------------------------------
interface BarisPesanan {
  status: string;
  total: number;
  diskon: number | null;
  komisi_referal: number | null;
  kode_referal: string | null;
  kurs_aed_idr: number;
  dibuat_pada: string;
  item_pesanan: { produk_id: number | null; nama_produk: string; qty: number; harga_jual: number; harga_aed: number }[];
}

const tglWibDari = (iso: string) => new Date(new Date(iso).getTime() + 7 * 3600_000).toISOString().slice(0, 10);
const geserTgl = (tgl: string, hari: number) => new Date(Date.parse(`${tgl}T00:00:00Z`) + hari * 864e5).toISOString().slice(0, 10);

function hitungStatistik(rows: BarisPesanan[], produk: FaktaProduk[], dari: string, sampai: string) {
  const lunas = rows.filter((r) => STATUS_LUNAS.includes(r.status));
  const tidakBatal = rows.filter((r) => r.status !== 'dibatalkan');
  const menunggu = rows.filter((r) => r.status === 'menunggu_pembayaran');
  const jumlah = (a: BarisPesanan[], f: (r: BarisPesanan) => number) => a.reduce((s, r) => s + f(r), 0);
  const omzet = jumlah(lunas, (r) => Number(r.total));
  const katMap = new Map(produk.map((p) => [p.id, p.kategori]));

  const perProduk = new Map<string, { nama: string; qty: number; omzet: number }>();
  const perKategori = new Map<string, { kategori: string; qty: number; omzet: number }>();
  let labaKotor = 0;
  for (const r of lunas) {
    for (const i of r.item_pesanan ?? []) {
      const nilai = Number(i.harga_jual) * Number(i.qty);
      const p = perProduk.get(i.nama_produk) ?? { nama: i.nama_produk, qty: 0, omzet: 0 };
      p.qty += Number(i.qty);
      p.omzet += nilai;
      perProduk.set(i.nama_produk, p);
      const kat = (i.produk_id && katMap.get(Number(i.produk_id))) || 'Lainnya';
      const k = perKategori.get(kat) ?? { kategori: kat, qty: 0, omzet: 0 };
      k.qty += Number(i.qty);
      k.omzet += nilai;
      perKategori.set(kat, k);
      labaKotor += (Number(i.harga_jual) - Number(i.harga_aed) * Number(r.kurs_aed_idr)) * Number(i.qty);
    }
    labaKotor -= Number(r.diskon ?? 0) + Number(r.komisi_referal ?? 0);
  }

  const terjualId = new Set(tidakBatal.flatMap((r) => (r.item_pesanan ?? []).map((i) => Number(i.produk_id))));
  const perHari = new Map<string, { tanggal: string; pesanan: number; omzet: number }>();
  for (let t = dari; t <= sampai; t = geserTgl(t, 1)) perHari.set(t, { tanggal: t, pesanan: 0, omzet: 0 });
  for (const r of lunas) {
    const h = perHari.get(tglWibDari(r.dibuat_pada));
    if (h) {
      h.pesanan++;
      h.omzet += Number(r.total);
    }
  }
  const perReferal = new Map<string, { kode: string; pesanan: number; omzet: number }>();
  for (const r of lunas) {
    const kode = r.kode_referal ?? 'Tanpa kode';
    const x = perReferal.get(kode) ?? { kode, pesanan: 0, omzet: 0 };
    x.pesanan++;
    x.omzet += Number(r.total);
    perReferal.set(kode, x);
  }

  return {
    pesanan_masuk: rows.length,
    pesanan_lunas: lunas.length,
    dibatalkan: rows.length - tidakBatal.length,
    menunggu_bayar: { jumlah: menunggu.length, nilai: jumlah(menunggu, (r) => Number(r.total)) },
    omzet,
    rata_rata: lunas.length ? Math.round(omzet / lunas.length) : 0,
    laba_kotor: Math.round(labaKotor),
    total_diskon: jumlah(lunas, (r) => Number(r.diskon ?? 0)),
    total_komisi: jumlah(lunas, (r) => Number(r.komisi_referal ?? 0)),
    tingkat_bayar: tidakBatal.length ? Math.round((lunas.length / tidakBatal.length) * 100) : 0,
    produk_terlaris: [...perProduk.values()].sort((a, b) => b.qty - a.qty || b.omzet - a.omzet).slice(0, 8),
    kategori: [...perKategori.values()].sort((a, b) => b.omzet - a.omzet),
    per_hari: [...perHari.values()],
    referal: [...perReferal.values()].sort((a, b) => b.omzet - a.omzet),
    produk_belum_laku: produk.filter((p) => !terjualId.has(p.id)).map((p) => p.nama).slice(0, 12),
    stok_menipis: produk.filter((p) => p.stok <= 5).map((p) => ({ nama: p.nama, stok: p.stok })),
  };
}

async function ambilPesanan(db: Db, dari: string, sampai: string): Promise<BarisPesanan[]> {
  const { data, error } = await db
    .from('pesanan')
    .select('status,total,diskon,komisi_referal,kode_referal,kurs_aed_idr,dibuat_pada,item_pesanan(produk_id,nama_produk,qty,harga_jual,harga_aed)')
    .gte('dibuat_pada', `${dari}T00:00:00+07:00`)
    .lt('dibuat_pada', `${geserTgl(sampai, 1)}T00:00:00+07:00`)
    .limit(5000);
  if (error) throw new Error(`Gagal membaca pesanan: ${error.message}`);
  return (data ?? []) as unknown as BarisPesanan[];
}

async function buatLaporan(db: Db, dari: string, sampai: string) {
  if (dari > sampai) throw new Error('Tanggal awal harus sebelum tanggal akhir');
  const hari = Math.round((Date.parse(sampai) - Date.parse(dari)) / 864e5) + 1;
  if (hari > 366) throw new Error('Periode laporan maksimal 1 tahun');
  const dariLalu = geserTgl(dari, -hari);
  const sampaiLalu = geserTgl(dari, -1);

  const { produk, tutup } = await muatToko(db);
  const [rows, rowsLalu, { data: konten }] = await Promise.all([
    ambilPesanan(db, dari, sampai),
    ambilPesanan(db, dariLalu, sampaiLalu),
    db.from('tugas_konten').select('status').gte('tanggal_tayang', dari).lte('tanggal_tayang', sampai),
  ]);
  const stat = hitungStatistik(rows, produk, dari, sampai);
  const lalu = hitungStatistik(rowsLalu, produk, dariLalu, sampaiLalu);
  const k = daftar<{ status: string }>(konten);
  const data = {
    periode: { dari, sampai, hari },
    ...stat,
    pembanding: { dari: dariLalu, sampai: sampaiLalu, pesanan_lunas: lalu.pesanan_lunas, omzet: lalu.omzet },
    konten: {
      direncanakan: k.length,
      disetujui: k.filter((x) => x.status === 'disetujui').length,
      diposting: k.filter((x) => x.status === 'diposting').length,
    },
  };

  const schema = obj({
    ringkasan: str('Ringkasan kondisi penjualan untuk pemilik, 2-3 kalimat'),
    temuan: arr({ type: 'string' }, '3-5 temuan penting dari data'),
    rekomendasi: arr(
      obj({
        judul: str('Tindakan yang disarankan, singkat'),
        alasan: str('Alasan berdasarkan data, 1-2 kalimat'),
        prioritas: { type: 'string', enum: ['tinggi', 'sedang', 'rendah'] },
      }),
      '3-5 rekomendasi',
    ),
    arahan_bima: str('Arahan konten IG Story minggu depan untuk Bima (manajer konten), 1-3 kalimat, maks 450 karakter'),
  });

  const isi = `Hari ini ${hariIniWib()}. Analisis data penjualan periode ${dari} s/d ${sampai} (${hari} hari).
Pembanding: periode sebelumnya ${dariLalu} s/d ${sampaiLalu}.
Angka uang dalam Rupiah. "laba_kotor" = selisih harga jual dengan modal barang (kurs) dikurangi diskon & komisi referal, BELUM termasuk biaya lain.
"menunggu_bayar" = pesanan yang belum dibayar (bisa di-follow up).

DATA (resmi, dihitung dari database):
${JSON.stringify(data)}`;

  const hasil = await tanyaAi<{
    ringkasan: string;
    temuan: string[];
    rekomendasi: { judul: string; alasan: string; prioritas: string }[];
    arahan_bima: string;
  }>(
    `${konteksToko(tutup)}

Peranmu: DIMAS, Analis Bisnis. Kamu membaca data penjualan dan memberi saran yang praktis untuk usaha jastip kecil.
- Pakai HANYA angka yang ada di DATA; jangan menghitung proyeksi atau mengarang angka baru. Boleh menyebut persentase perubahan jika jelas dari data.
- Jika datanya sedikit atau nol, katakan terus terang dan fokus pada saran untuk mendatangkan pesanan pertama.
- Saran harus bisa dikerjakan pemilik minggu ini (konten IG, follow up pembayaran, produk yang ditonjolkan, restock, dll).
- Jangan menyarankan diskon palsu, testimoni palsu, atau klaim yang melanggar aturan di atas.`,
    isi,
    schema,
    'medium',
  );

  const analisis = {
    ringkasan: potong(hasil.ringkasan, 800),
    temuan: daftar(hasil.temuan).map((t) => potong(t, 400)).filter(Boolean).slice(0, 6),
    rekomendasi: daftar<Record<string, unknown>>(hasil.rekomendasi)
      .map((r) => ({
        judul: potong(r.judul, 160),
        alasan: potong(r.alasan, 400),
        prioritas: ['tinggi', 'sedang', 'rendah'].includes(String(r.prioritas)) ? String(r.prioritas) : 'sedang',
      }))
      .filter((r) => r.judul)
      .slice(0, 6),
    arahan_bima: potong(hasil.arahan_bima, 500),
  };
  if (!analisis.ringkasan) throw new Error('Dimas belum berhasil menyusun laporan, coba lagi');

  const { data: baris, error } = await db
    .from('laporan_analis')
    .insert({ dari, sampai, data, analisis })
    .select('*')
    .single();
  if (error) throw new Error(`Gagal menyimpan laporan: ${error.message}`);
  await db.from('log_kantor_ai').insert({
    karyawan: 'Dimas',
    pesan: `Menyusun laporan ${dari} s/d ${sampai}: ${stat.pesanan_lunas} pesanan lunas, omzet ${formatRp(stat.omzet)} · model: ${modelTerakhir}`,
  });
  return baris;
}

// ---------------------------------------------------------
// 8) PUTRI — Riset Tren: momen kalender + data penjualan → ide konten
// Catatan: model AI TIDAK mengakses internet. "Tren" disusun dari kalender
// momen, data penjualan toko, pengetahuan umum model, dan catatan pemilik.
// ---------------------------------------------------------

/** Momen penting (tanggal YYYY-MM-DD). Hari besar Islam = PERKIRAAN, ikuti pengumuman resmi. */
const MOMEN_TETAP: { tanggal: string; nama: string }[] = [
  { tanggal: '2026-12-12', nama: 'Harbolnas 12.12' },
  { tanggal: '2026-12-22', nama: 'Hari Ibu' },
  { tanggal: '2026-12-25', nama: 'Natal & libur akhir tahun' },
  { tanggal: '2026-12-31', nama: 'Malam Tahun Baru' },
  { tanggal: '2027-01-01', nama: 'Tahun Baru 2027' },
  { tanggal: '2027-01-06', nama: "Isra Mi'raj (perkiraan)" },
  { tanggal: '2027-02-06', nama: 'Imlek' },
  { tanggal: '2027-02-08', nama: 'Awal Ramadan 1448 H (perkiraan)' },
  { tanggal: '2027-02-14', nama: 'Valentine' },
  { tanggal: '2027-03-10', nama: 'Idul Fitri 1448 H (perkiraan)' },
  { tanggal: '2027-05-16', nama: 'Idul Adha 1448 H (perkiraan)' },
  { tanggal: '2027-06-06', nama: 'Tahun Baru Islam 1449 H (perkiraan)' },
  { tanggal: '2027-08-17', nama: 'HUT RI' },
  { tanggal: '2027-12-12', nama: 'Harbolnas 12.12' },
  { tanggal: '2027-12-25', nama: 'Natal & libur akhir tahun' },
];

function momenMendatang(hariIni: string, rentangHari: number, tutup: Date | null) {
  const batas = geserTgl(hariIni, rentangHari);
  const daftarMomen = MOMEN_TETAP.filter((m) => m.tanggal >= hariIni && m.tanggal <= batas).map((m) => ({ ...m }));
  // Gajian (tanggal 25) & awal bulan
  for (let t = hariIni; t <= batas; t = geserTgl(t, 1)) {
    if (t.endsWith('-25')) daftarMomen.push({ tanggal: t, nama: 'Gajian (tanggal 25)' });
    if (t.endsWith('-01')) daftarMomen.push({ tanggal: t, nama: 'Awal bulan' });
  }
  if (tutup) {
    const tglTutup = tglWibDari(tutup.toISOString());
    if (tglTutup >= hariIni && tglTutup <= batas) daftarMomen.push({ tanggal: tglTutup, nama: 'PO batch ditutup (hari terakhir pesan)' });
  }
  return daftarMomen.sort((a, b) => a.tanggal.localeCompare(b.tanggal));
}

async function risetTren(db: Db, catatan: string) {
  const hariIni = hariIniWib();
  const { produk, tutup } = await muatToko(db);
  const momen = momenMendatang(hariIni, 45, tutup);
  const [rows, { data: konten }] = await Promise.all([
    ambilPesanan(db, geserTgl(hariIni, -29), hariIni),
    db.from('tugas_konten').select('tanggal_tayang,tema').gte('tanggal_tayang', geserTgl(hariIni, -21)).order('tanggal_tayang'),
  ]);
  const stat = hitungStatistik(rows, produk, geserTgl(hariIni, -29), hariIni);

  const schema = obj({
    ringkasan: str('Gambaran singkat peluang 2-6 minggu ke depan, 2-3 kalimat'),
    momen: arr(
      obj({
        tanggal: str('YYYY-MM-DD, harus dari daftar momen'),
        nama: str('Nama momen'),
        sudut: str('Sudut pandang jualan oleh-oleh UAE untuk momen ini, 1-2 kalimat'),
        produk_ids: arr({ type: 'integer' }, '1-3 id produk yang cocok'),
        mulai_promosi: str('Kapan mulai dipromosikan, YYYY-MM-DD'),
      }),
      '3-6 momen paling relevan',
    ),
    ide: arr(
      obj({
        judul: str('Ide konten IG Story, singkat'),
        format: { type: 'string', enum: ['edukasi', 'jualan', 'urgensi', 'kenalan', 'interaktif'] },
        alasan: str('Kenapa ide ini berpeluang, 1 kalimat'),
        produk_ids: arr({ type: 'integer' }, '0-3 id produk'),
      }),
      '5-8 ide konten',
    ),
    arahan_bima: str('Arahan untuk Bima (manajer konten) minggu ini, 1-3 kalimat, maks 450 karakter'),
  });

  const isi = `Hari ini ${hariIni}.

Momen 45 hari ke depan (tanggal hari besar Islam masih perkiraan):
${momen.map((m) => `- ${m.tanggal}: ${m.nama}`).join('\n') || '- tidak ada'}

Penjualan 30 hari terakhir (resmi dari database): ${stat.pesanan_lunas} pesanan lunas.
Terlaris: ${stat.produk_terlaris.map((p) => `${p.nama} (${p.qty})`).join(', ') || 'belum ada'}.
Belum ada yang pesan: ${stat.produk_belum_laku.join(', ') || '-'}.
Stok menipis: ${stat.stok_menipis.map((s) => s.nama).join(', ') || '-'}.

Konten 3 minggu terakhir (jangan diulang):
${daftar<Record<string, unknown>>(konten).map((t) => `- ${t.tanggal_tayang}: ${t.tema}`).join('\n') || '- belum ada'}

${catatan ? `Catatan tren dari pemilik (yang ia lihat di TikTok/IG/marketplace):\n${catatan}\n` : ''}
Daftar produk aktif:
${teksProduk(produk)}`;

  const hasil = await tanyaAi<{
    ringkasan: string;
    momen: Record<string, unknown>[];
    ide: Record<string, unknown>[];
    arahan_bima: string;
  }>(
    `${konteksToko(tutup)}

Peranmu: PUTRI, Riset Tren. Kamu mencari peluang konten & jualan dari momen kalender, kebiasaan belanja orang Indonesia (oleh-oleh, hampers, gajian, mudik), dan data penjualan toko.
- Kamu TIDAK punya akses internet. Jangan mengaku melihat data viral/real-time, jangan menyebut angka statistik pasar, jangan mengarang nama akun/influencer/tren spesifik.
- Pakai hanya momen dari daftar; jika memakai catatan pemilik, sebutkan bahwa itu dari catatan pemilik.
- Pilih produk hanya dari daftar (pakai id). Ingat PO punya tanggal tutup; momen setelah tutup PO dipakai untuk "pre-order batch berikutnya" atau dilewati.`,
    isi,
    schema,
    'medium',
  );

  const idValid = new Set(produk.map((p) => p.id));
  const tglMomen = new Set(momen.map((m) => m.tanggal));
  const riset = {
    ringkasan: potong(hasil.ringkasan, 800),
    momen: daftar<Record<string, unknown>>(hasil.momen)
      .filter((m) => tglMomen.has(String(m.tanggal)))
      .map((m) => ({
        tanggal: String(m.tanggal),
        nama: potong(m.nama, 120),
        sudut: potong(m.sudut, 400),
        produk_ids: angka(m.produk_ids).filter((id) => idValid.has(id)).slice(0, 3),
        mulai_promosi: /^\d{4}-\d{2}-\d{2}$/.test(String(m.mulai_promosi)) ? String(m.mulai_promosi) : null,
      }))
      .slice(0, 6),
    ide: daftar<Record<string, unknown>>(hasil.ide)
      .map((i) => ({
        judul: potong(i.judul, 160),
        format: ['edukasi', 'jualan', 'urgensi', 'kenalan', 'interaktif'].includes(String(i.format)) ? String(i.format) : 'jualan',
        alasan: potong(i.alasan, 300),
        produk_ids: angka(i.produk_ids).filter((id) => idValid.has(id)).slice(0, 3),
      }))
      .filter((i) => i.judul)
      .slice(0, 8),
    arahan_bima: potong(hasil.arahan_bima, 500),
  };
  if (!riset.ringkasan && riset.ide.length === 0) throw new Error('Putri belum berhasil menyusun riset, coba lagi');

  const { data: baris, error } = await db
    .from('riset_tren')
    .insert({ catatan: catatan || null, kalender: momen, hasil: riset })
    .select('*')
    .single();
  if (error) throw new Error(`Gagal menyimpan riset: ${error.message}`);
  await db.from('log_kantor_ai').insert({
    karyawan: 'Putri',
    pesan: `Riset tren: ${riset.momen.length} momen & ${riset.ide.length} ide konten · model: ${modelTerakhir}`,
  });
  return baris;
}

// ---------------------------------------------------------
// RAKA — Animator Video: skenario video promosi dari konten yang sudah didesain.
// AI hanya menyusun urutan adegan & teks; website yang menganimasikan dan
// merekam MP4 (harga, foto & kode referal diambil dari data, bukan dari AI).
// ---------------------------------------------------------
const JENIS_ADEGAN = ['pembuka', 'produk', 'slide', 'kupon', 'hitung_mundur', 'penutup', 'drama', 'chat', 'kuis', 'nota', 'berita'];
const ANIMASI = ['zoom', 'geser', 'pop', 'ketik', 'putar', 'jatuh'];
const GAYA_VIDEO = ['navy', 'malam', 'gurun', 'emas', 'pistachio', 'ungu', 'merah'];
const TATA_LETAK_VIDEO = ['', 'kartu', 'penuh', 'polaroid', 'putar3d', 'split'];

/** Konsep/struktur video liar untuk Raka — diacak tiap pembuatan supaya video tidak template. */
const KONSEP_VIDEO = [
  'trailer film: pembuka seperti teaser misterius ("Di sebuah gurun…"), produk muncul satu per satu seperti pemeran',
  'unboxing imajiner: Kak Star membuka "koper dari Dubai", tiap produk keluar dengan kejutan',
  'hitung mundur TOP 3: dari juara 3 ke juara 1, produk jagoan paling akhir',
  'kuis tebak-tebakan: "Tebak ini apa?" lalu produk terungkap',
  'POV / sudut pandang pembeli: "POV: kamu baru buka paket oleh-oleh UAE"',
  'liputan berita kilat: Kak Star jadi reporter lapangan melaporkan produk',
  'sebelum-sesudah: hidup tanpa oleh-oleh UAE vs dengan oleh-oleh UAE',
  'tutorial super cepat: "3 cara menikmati …" dengan produk sebagai bintangnya',
  'drama dulu: buka langsung dengan adegan drama kocak, baru produk',
  'ASMR / satisfying: narasi pelan berbisik, animasi zoom lambat yang memanjakan mata',
  'mitos vs fakta: luruskan anggapan salah (mis. "jastip pasti mahal ongkir") — fakta: tanpa ongkir',
  'perjalanan: rute Dubai → bagasi → rumahmu, tiap adegan satu "pemberhentian"',
  'battle/duel: produk vs produk bertanding, penonton yang memilih',
  'surat untuk diri sendiri: "Untuk kamu yang lagi bingung cari oleh-oleh…"',
];

/** Arahan kreatif Raka: 2 konsep acak + gaya warna/animasi acak + larangan hook basi. */
function arahanVideo(gayaTerbaru: Set<string>) {
  const [k1, k2] = ambilAcak(KONSEP_VIDEO, 2);
  const segar = GAYA_VIDEO.filter((g) => !gayaTerbaru.has(g));
  const [g1, g2] = ambilAcak(segar.length >= 2 ? segar : GAYA_VIDEO, 2);
  const [a1, a2] = ambilAcak(ANIMASI.filter((a) => a !== 'zoom'), 2);
  return `KONSEP WAJIB video ini (pilih SATU, kembangkan dengan liar — urutan adegan, teks layar, ucapan & narasi harus mengikuti konsep itu): ${k1} — ATAU — ${k2}.
WAJIB pakai minimal 1 adegan format unik: ${ambilAcak(['chat', 'kuis', 'nota', 'berita'], 2).join(' atau ')} (boleh lebih) — jangan hanya pembuka-produk-penutup.
Saran tampilan segar: gaya ${g1} atau ${g2}${gayaTerbaru.size ? ` (video-video terakhir sudah memakai: ${[...gayaTerbaru].join(', ')} — hindari)` : ''}; tonjolkan animasi ${a1} & ${a2}, jangan semua adegan zoom.
DILARANG hook/teks basi: "Halo Kak!", "Oleh-oleh asli dari UAE", "Jangan sampai kehabisan", "Yuk order sekarang", "PO dibuka", "Pesan sekarang!" — buat pembuka yang tidak bisa ditebak.`;
}

async function buatVideo(db: Db, id: string, arahan: string, mode = 'animasi') {
  const { data, error } = await db.from('tugas_konten').select('*').eq('id', id).maybeSingle();
  if (error || !data) throw new Error('Tugas tidak ditemukan');
  const t = data as Tugas;
  t.produk_ids = (t.produk_ids ?? []).map(Number);
  if (mode === 'cerita') return buatCerita(db, t, arahan);
  const slides = daftar<Record<string, unknown>>((t.desain as Record<string, unknown> | null)?.slides);

  const [{ produk, tutup }, kupon, terbaru] = await Promise.all([muatToko(db), kuponTugas(db, t), tampilanTerbaru(t)]);
  if ((t.video as Record<string, unknown> | null)?.gaya) terbaru.video.add(String((t.video as Record<string, unknown>).gaya));
  const terpilih = produk.filter((p) => t.produk_ids.includes(p.id));
  // Naskah drama lama yang masih pola basi ("beli di mana", dst.) tidak dipakai → Raka menulis yang baru.
  const dramaLama = dramaValid((t.naskah as Record<string, unknown> | null)?.drama);
  const basi = /beli di ?mana|enak banget|ikut pesan|langsung checkout/i.test(dramaLama.map((d) => d.teks).join(' '));
  const dramaSekar = basi ? [] : dramaLama;
  const schema = obj({
    konsep: str('Konsep video 1 kalimat'),
    gaya: { type: 'string', enum: GAYA_VIDEO, description: 'Gaya warna video' },
    adegan: arr(
      obj({
        jenis: { type: 'string', enum: JENIS_ADEGAN },
        teks: str('Teks besar di layar, maks 40 karakter'),
        subteks: str('Teks kecil, maks 70 karakter, boleh kosong'),
        produk_id: { type: 'integer', description: 'Untuk jenis "produk": id produk; selain itu 0' },
        slide_ke: { type: 'integer', description: 'Untuk jenis "slide": nomor slide desain Arka (mulai 1); selain itu 0' },
        durasi: { type: 'number', description: 'Detik, 1.5 - 4 (drama/chat: ±2 detik per baris, maks 10; kuis 5-6; nota 4-5; berita 3-4)' },
        animasi: { type: 'string', enum: ANIMASI },
        ucapan: str('Hanya untuk adegan pembuka: sapaan maskot Kak Star di balon kata, maks 50 karakter; selain itu kosong'),
        tata_letak: { type: 'string', enum: TATA_LETAK_VIDEO, description: 'Untuk jenis "produk": tata letak adegan; selain itu kosong' },
        narasi: str('Kalimat yang DIUCAPKAN pengisi suara (Kak Star) selama adegan ini: bahasa lisan santai & ceria, kira-kira 2,5 kata per detik durasi, maks 120 karakter. Untuk jenis "drama" kosongkan (dialog yang diucapkan).'),
        dialog: arr(
          obj({ siapa: { type: 'string', enum: ['star', 'teman'] }, teks: str('Maks 60 karakter') }),
          'drama: 3-5 baris percakapan (star/teman). chat: 3-5 pesan (teman = pembeli, star = admin STARJASTIP). kuis: 2-4 PILIHAN JAWABAN, tepat satu ber-siapa "star" (jawaban benar), sisanya "teman". Selain itu []',
        ),
      }),
      '4-8 adegan, total 12-25 detik',
    ),
  });
  const isi = `Buat skenario VIDEO promosi IG Story/Reels 9:16 (12-20 detik, DENGAN SUARA NARASI: tiap adegan punya kalimat narasi yang dibacakan suara AI Kak Star; dialog drama dibacakan 2 suara) dari konten "${t.tema}".

Jenis adegan yang bisa dianimasikan website:
- pembuka: hook besar yang bikin berhenti scroll (adegan PERTAMA, 2-3 detik)
- produk: 1 produk (foto, nama & harga otomatis dari data). Isi produk_id.
- drama: adegan kartun 2 tokoh (Kak Star memegang produk + temannya), kartu produk + harga muncul otomatis. Isi produk_id & dialog. ${dramaSekar.length ? `PAKAI naskah drama dari Sekar ini (boleh dirapikan sedikit): ${JSON.stringify(dramaSekar)}` : `Tulis dialog baru (siapa: star/teman). ${arahanDrama(kupon?.kode).replace(/\n/g, ' ')}`}
${slides.length ? `- slide: menampilkan poster/slide desain Arka nomor slide_ke (ada ${slides.length} slide). TIDAK WAJIB — pakai maksimal 1 slide, atau tidak sama sekali jika video sudah kuat tanpa poster.` : '- slide: JANGAN dipakai (belum ada desain).'}
- chat: layar chat WhatsApp — pesan pembeli & admin muncul satu-satu, lalu kartu produk + harga otomatis. Isi produk_id & dialog (teman = pembeli, star = admin). Pesan harus FAKTA (tanpa ongkir, asli UAE, PO tutup, cara pesan), BUKAN testimoni karangan.
- kuis: pertanyaan (teks) + 2-4 pilihan (dialog), batas waktu berjalan, jawaban benar menyala hijau, lalu nama produk + harga. Isi produk_id. Jawaban benar harus sesuai data produk.
- nota: struk kasir keluar dari mesin, berisi produk-produk video + harga + ONGKIR Rp0 + total, ditutup stempel "TANPA ONGKIR". Isi produk_id & teks judul.
- berita: gaya BREAKING NEWS TV — foto produk sebagai liputan LIVE, headline (teks), ticker berjalan (subteks). Isi produk_id.
- kupon: kotak kupon kode referal berkedip${kupon ? '' : ' (JANGAN dipakai: konten ini tidak punya kode referal)'}
- hitung_mundur: angka sisa hari sampai PO ditutup${tutup ? '' : ' (JANGAN dipakai: belum ada batch)'}
- penutup: ajakan pesan + link (adegan TERAKHIR)
Video dibawakan maskot kartun "Kak Star" (perempuan berhijab emas): di adegan pembuka ia melambai dan berkata sesuatu lewat balon kata (isi kolom ucapan, singkat & sesuai konsep — jangan sapaan standar).
Gaya warna video (pilih yang cocok dengan produk/momen, ikuti saran tampilan segar di bawah): navy (navy + siluet kota Dubai), malam (langit malam berbintang, mewah), gurun (senja gurun oranye, hangat khas UAE), emas (latar emas glamor, promo besar), pistachio (hijau pistachio + lelehan cokelat, cocok untuk coklat kunafa/Dubai), ungu (ungu mewah + cahaya bokeh, cocok untuk parfum/oud), merah (merah + konfeti, cocok untuk promo/diskon/urgensi).
Animasi teks: zoom (pelan membesar), geser (masuk dari samping), pop (memantul), ketik (huruf muncul satu-satu, cocok untuk pembuka), putar (berputar masuk seperti kartu 3D), jatuh (jatuh dari atas lalu memantul).
Tata letak adegan produk (isi tata_letak, VARIASIKAN — jangan pakai yang sama berturut-turut): kartu (foto persegi di tengah), penuh (foto besar memenuhi layar), polaroid (foto berbingkai miring), putar3d (kartu foto berputar 3D lalu berkilau — paling mencolok), split (foto di atas, panel harga besar di bawah).
Variasikan struktur video, jangan selalu sama: kadang dibuka dengan drama, kadang produk dulu; poster/slide tidak harus ada.
${arahanVideo(terbaru.video)}
Jangan menulis atau MENGUCAPKAN angka harga di teks maupun narasi (harga tampil otomatis dari data). Narasi harus nyambung dari adegan ke adegan seperti satu iklan utuh, ditutup ajakan pesan di STARJASTIP. Teks pendek dan mudah dibaca dalam 2 detik.${teksKupon(kupon)}

Naskah Sekar: ${JSON.stringify(t.naskah)}
Desain Arka: ${JSON.stringify(slides.map((s, i) => ({ ke: i + 1, tata_letak: s.tata_letak, judul: s.judul })))}
Produk:
${teksProduk(terpilih)}${arahan ? `\n\nArahan pemilik: ${arahan}` : ''}`;

  const hasil = await tanyaAi<{ konsep: string; gaya: string; adegan: Record<string, unknown>[] }>(
    `${konteksToko(tutup)}\n\nPeranmu: RAKA, Animator Video yang nyeleneh & penuh ide. Kamu benci video template: tiap video punya konsep unik yang bikin orang nonton sampai habis, tetapi tetap rapi dan jujur sesuai data.`,
    isi,
    schema,
    'medium',
  );

  const idValid = new Set(terpilih.map((p) => p.id));
  const adegan = daftar<Record<string, unknown>>(hasil.adegan)
    .slice(0, 10)
    .map((a) => {
      const jenis = JENIS_ADEGAN.includes(String(a.jenis)) ? String(a.jenis) : 'pembuka';
      return {
        jenis,
        teks: potong(a.teks, 60),
        subteks: potong(a.subteks, 100),
        produk_id: idValid.has(Number(a.produk_id)) ? Number(a.produk_id) : ['produk', 'drama', 'chat', 'kuis', 'nota', 'berita'].includes(jenis) ? (terpilih[0]?.id ?? 0) : 0,
        slide_ke: Math.min(slides.length, Math.max(jenis === 'slide' ? 1 : 0, Math.round(Number(a.slide_ke) || 0))),
        durasi: jenis === 'drama' ? 0 : Math.min(jenis === 'nota' ? 6 : 4, Math.max(1.5, Number(a.durasi) || 2.5)),
        animasi: ANIMASI.includes(String(a.animasi)) ? String(a.animasi) : 'zoom',
        ucapan: jenis === 'pembuka' ? potong(a.ucapan, 70) : '',
        narasi: jenis === 'drama' ? '' : potong(a.narasi, 160),
        tata_letak: jenis === 'produk' && TATA_LETAK_VIDEO.includes(String(a.tata_letak)) ? String(a.tata_letak) : '',
        dialog: jenis === 'drama' ? (dramaValid(a.dialog).length >= 2 ? dramaValid(a.dialog) : dramaSekar) : jenis === 'chat' || jenis === 'kuis' ? dramaValid(a.dialog) : [],
      };
    })
    .map((a) =>
      a.jenis === 'drama'
        ? { ...a, durasi: Math.min(12, Math.max(4, a.dialog.length * 2.1 + 0.4)) }
        : a.jenis === 'chat'
          ? { ...a, durasi: Math.min(10, Math.max(4, (a.dialog.length + 1) * 1.6 + 0.6)) }
          : a.jenis === 'kuis'
            ? { ...a, durasi: 5.5, dialog: a.dialog.slice(0, 4) }
            : a.jenis === 'nota'
              ? { ...a, durasi: Math.max(4.5, a.durasi) }
              : a,
    )
    .filter((a) => (a.jenis !== 'kupon' || kupon) && (a.jenis !== 'hitung_mundur' || tutup) && (a.jenis !== 'produk' || a.produk_id) && (a.jenis !== 'drama' || a.dialog.length >= 2) && (a.jenis !== 'chat' || a.dialog.length >= 2) && (a.jenis !== 'kuis' || (a.dialog.length >= 2 && a.dialog.filter((d) => d.siapa === 'star').length === 1)) && (!['chat', 'kuis', 'nota', 'berita'].includes(a.jenis) || a.produk_id) && (a.jenis !== 'slide' || slides.length));

  // Pastikan struktur video selalu lengkap: pembuka → ... → (kupon) → penutup.
  if (adegan[0]?.jenis !== 'pembuka')
    adegan.unshift({ jenis: 'pembuka', teks: potong(t.tema, 40), subteks: '', produk_id: 0, slide_ke: 0, durasi: 2.5, animasi: 'ketik', ucapan: '', narasi: '', tata_letak: '', dialog: [] });
  // Naskah drama Sekar selalu dipakai jika Raka lupa memasukkannya (setelah pembuka).
  if (dramaSekar.length >= 2 && !adegan.some((a) => a.jenis === 'drama') && terpilih[0])
    adegan.splice(1, 0, {
      jenis: 'drama', teks: '', subteks: '', produk_id: terpilih[0].id, slide_ke: 0,
      durasi: Math.min(12, dramaSekar.length * 2.1 + 0.4), animasi: 'zoom', ucapan: '', narasi: '', tata_letak: '', dialog: dramaSekar,
    });
  if (!adegan.some((a) => a.jenis === 'produk' || a.jenis === 'slide' || a.jenis === 'drama'))
    for (const p of terpilih.slice(0, 3)) adegan.push({ jenis: 'produk', teks: p.nama.slice(0, 40), subteks: '', produk_id: p.id, slide_ke: 0, durasi: 2.2, animasi: 'zoom', ucapan: '', narasi: '', tata_letak: '', dialog: [] });
  const tanpaPenutup = adegan.filter((a) => a.jenis !== 'penutup');
  if (kupon && !tanpaPenutup.some((a) => a.jenis === 'kupon'))
    tanpaPenutup.push({ jenis: 'kupon', teks: `Pakai kode ${kupon.kode}`, subteks: '', produk_id: 0, slide_ke: 0, durasi: 3, animasi: 'pop', ucapan: '', narasi: '', tata_letak: '', dialog: [] });
  const penutup = adegan.find((a) => a.jenis === 'penutup') ?? {
    jenis: 'penutup', teks: 'Pesan sekarang!', subteks: 'Klik link di story', produk_id: 0, slide_ke: 0, durasi: 3, animasi: 'pop', ucapan: '', narasi: '', tata_letak: '', dialog: [],
  };
  const dibuat = new Date().toISOString();
  const gaya = GAYA_VIDEO.includes(String(hasil.gaya)) ? String(hasil.gaya) : GAYA_VIDEO[acakDari(dibuat) % GAYA_VIDEO.length];
  const video = { konsep: potong(hasil.konsep, 300), gaya, adegan: [...tanpaPenutup, penutup].slice(0, 10), kupon: kupon ?? null, dibuat_pada: dibuat };

  const { data: baru, error: e2 } = await db.from('tugas_konten').update({ video }).eq('id', id).select('*').maybeSingle();
  if (e2) throw new Error(`Gagal menyimpan skenario video: ${e2.message}`);
  const total = video.adegan.reduce((s, a) => s + a.durasi, 0);
  await db.from('log_kantor_ai').insert({
    tugas_id: id,
    karyawan: 'Raka',
    pesan: `Menyusun video "${t.tema}" (${video.adegan.length} adegan, ±${Math.round(total)} detik) · model: ${modelTerakhir}`,
  });
  return baru;
}

// ---------------------------------------------------------
// VIDEO CERITA (gaya konten "curhat relatable" di Reels/TikTok):
// gambar adegan 3D ala film animasi buatan AI (FreeModel) + teks per kalimat
// dengan kata kunci kuning + narasi berirama + musik latar.
// Raka menulis cerita & deskripsi gambar; gambar dibuat per adegan (aksi gambar_cerita).
// Produk SELALU tampil dari foto & harga asli di adegan akhir (bukan dari gambar AI).
// ---------------------------------------------------------
const PREMIS_CERITA = [
  'titip oleh-oleh ke teman yang ke Dubai, yang datang malah barang beda / pesanan dilupakan',
  'lihat coklat Dubai viral di medsos, cari di mana-mana tidak ketemu atau harganya bikin kaget',
  'bingung mau kasih oleh-oleh apa ke mertua/keluarga saat kumpul, takut terlihat asal-asalan',
  'teman kantor pamer oleh-oleh UAE, tokoh utama penasaran ingin punya juga',
  'pikir jastip luar negeri pasti mahal ongkir, ternyata barangnya dibawa langsung di bagasi',
  'mau kado spesial untuk pasangan/ibu yang tidak pasaran',
  'kangen rasa Timur Tengah setelah umrah/liburan, tapi tidak ada yang jual yang asli',
  'beli versi "KW" di marketplace, rasanya kecewa, lalu temannya membongkar rahasia',
];

async function buatCerita(db: Db, t: Tugas, arahan: string) {
  const [{ produk, tutup }, kupon] = await Promise.all([muatToko(db), kuponTugas(db, t)]);
  const terpilih = produk.filter((p) => t.produk_ids.includes(p.id));
  if (!terpilih.length) throw new Error('Pilih minimal 1 produk di konten ini dulu');
  const [p1, p2] = ambilAcak(PREMIS_CERITA, 2);
  const schema = obj({
    konsep: str('Judul lagu orisinal + ide ceritanya, 1 kalimat, mis. "Lagu \'Titipan Nyasar\' — Mira dapat oleh-oleh salah"'),
    tokoh: str(
      'Deskripsi visual SEMUA tokoh dalam BAHASA INGGRIS, sangat spesifik & konsisten (gender, usia, hijab/rambut, warna & model baju, aksesori), mis. "Mira: Indonesian woman, 25, beige hijab, cream oversized blazer, round face; Dina: ..." — maks 3 tokoh, fiktif',
    ),
    adegan: arr(
      obj({
        teks: str('SATU BARIS LIRIK lagu (tampil di layar & dinyanyikan), berima dengan baris sebelah, 6-12 kata, maks 90 karakter'),
        sorot: arr(str('kata'), '1-2 kata PENTING dari teks (persis sama tulisannya) yang diwarnai kuning'),
        prompt_gambar: str(
          'Deskripsi adegan dalam BAHASA INGGRIS untuk AI gambar: siapa (pakai nama tokoh), ekspresi, pose, lokasi, properti, sudut kamera. Tanpa tulisan/logo/kemasan bermerek.',
        ),
        durasi: { type: 'number', description: 'Detik, 2.5-4.5' },
      }),
      '5-7 baris lirik (1 baris = 1 adegan bergambar)',
    ),
    narasi_produk: str('Baris lirik REFF saat produk asli ditampilkan — hook paling nempel, sebut "Star Jastip", tanpa angka harga, maks 90 karakter'),
    ajakan: str('Baris lirik penutup (outro) yang sekaligus ajakan, mis. "Titip sekarang, ketik MAU ke Star Jastip~", maks 70 karakter'),
  });
  const isi = `Ciptakan LAGU ORISINAL pendek untuk promosi, lalu jadikan VIDEO vertikal 9:16 (±20-28 detik) ala konten lagu cerita di Reels/TikTok:
- Footage = gambar adegan 3D ala film animasi (dibuat AI dari prompt_gambar), tiap baris lirik 1 gambar.
- Lirik muncul per baris di tengah layar, 1-2 kata kunci berwarna kuning.
- Lirik DINYANYIKAN penyanyi perempuan dengan lagu easy listening (akustik santai ±85 BPM) — tulis lirik yang mengalir lembut, manis, tidak teriak-teriak.

Aturan LIRIK (penting!):
- Ini lagu ciptaan sendiri: JANGAN memakai/memelesetkan lirik atau judul lagu yang sudah ada.
- Bahasa Indonesia santai/gaul sopan, enak dinyanyikan: tiap baris 6-12 kata, suku kata antar baris kira-kira sama panjang.
- BERIMA: baris berpasangan berakhiran bunyi sama (a-a-b-b), mis. "...ke Dubai / ...yang dicari", "...lupa titipan / ...cuma gantungan".
- Struktur: BAIT (adegan-adegan, menceritakan alurnya) → REFF (narasi_produk: hook singkat yang nempel di kepala, menyebut Star Jastip) → OUTRO (ajakan).
- Boleh pakai kata isian khas lagu ("yeay", "uh-oh", "lalala") secukupnya, jangan berlebihan.

Alur cerita dalam bait:
1. HOOK masalah yang relate (baris 1 harus bikin berhenti scroll).
2. Masalah memuncak / plot twist kecil yang lucu.
3. Teman/tokoh lain kasih solusi: titip langsung lewat STARJASTIP (barang dibeli langsung di toko UAE & dibawa di bagasi, tanpa ongkir internasional, sistem PO).
4. Lega/senang.
Setelah adegan cerita, website OTOMATIS menampilkan foto & harga asli produk (narasi_produk) lalu ajakan penutup — jadi JANGAN menggambar kemasan produk di prompt_gambar (cukup "a box of chocolates", "a small gift bag", dst. tanpa merek).

Premis (pilih satu & kembangkan, boleh dipelintir): ${p1} — ATAU — ${p2}.
Aturan cerita: ini SKIT FIKTIF dengan tokoh rekaan, BUKAN testimoni pembeli asli — jangan tulis "kata pembeli kami", jangan sebut rating/ulasan. Fakta toko hanya dari data. Jangan menyebut/menulis angka harga di teks.
Aturan prompt_gambar: gaya visual sudah ditentukan sistem (3D animasi), kamu cukup menulis isi adegan. Tokoh harus SAMA di semua adegan (pakai nama dari kolom tokoh). Variasikan lokasi & sudut kamera (kamar, kafe, kantor, bandara, ruang keluarga, close-up wajah). Jangan ada tulisan/teks/logo di gambar. Sisakan area tengah-bawah agak lega untuk subtitle.${teksKupon(kupon)}

Produk yang dipromosikan:
${teksProduk(terpilih)}
Naskah Sekar (inspirasi, boleh diabaikan): ${JSON.stringify(t.naskah?.hook ?? '')}${arahan ? `\n\nArahan pemilik: ${arahan}` : ''}`;

  const hasil = await tanyaAi<{ konsep: string; tokoh: string; adegan: Record<string, unknown>[]; narasi_produk: string; ajakan: string }>(
    `${konteksToko(tutup)}\n\nPeranmu: RAKA, Animator Video & penulis cerita pendek yang jago bikin konten relatable. Ceritamu lucu, hangat, tidak lebay, dan jujur sesuai data.`,
    isi,
    schema,
    'medium',
  );

  const cerita = daftar<Record<string, unknown>>(hasil.adegan)
    .map((a) => {
      const teks = potong(a.teks, 110);
      return {
        jenis: 'cerita',
        teks,
        subteks: '',
        produk_id: 0,
        slide_ke: 0,
        durasi: Math.min(5, Math.max(2.5, Number(a.durasi) || 3.2)),
        animasi: 'zoom',
        narasi: teks,
        sorot: daftar<string>(a.sorot).map((s) => potong(s, 30)).filter((s) => s && teks.toLowerCase().includes(s.toLowerCase())).slice(0, 3),
        prompt_gambar: potong(a.prompt_gambar, 900),
        gambar_url: '',
      };
    })
    .filter((a) => a.teks && a.prompt_gambar)
    .slice(0, 7);
  if (cerita.length < 3) throw new Error('Cerita dari AI terlalu pendek, coba buat ulang');

  const kosong = { subteks: '', slide_ke: 0, ucapan: '', tata_letak: '', dialog: [] };
  const akhir = [
    ...terpilih.slice(0, 2).map((p, i) => ({
      ...kosong,
      jenis: 'produk',
      teks: p.nama.slice(0, 40),
      produk_id: p.id,
      durasi: 3,
      animasi: 'pop',
      tata_letak: 'penuh',
      narasi: i === 0 ? potong(hasil.narasi_produk, 120) : '',
    })),
    ...(kupon ? [{ ...kosong, jenis: 'kupon', teks: `Pakai kode ${kupon.kode}`, produk_id: 0, durasi: 3, animasi: 'pop', narasi: '' }] : []),
    { ...kosong, jenis: 'penutup', teks: potong(hasil.ajakan, 70) || 'Titip sekarang di STARJASTIP!', subteks: 'Klik link di bio / story', produk_id: 0, durasi: 3, animasi: 'pop', narasi: potong(hasil.ajakan, 90) },
  ];
  const dibuat = new Date().toISOString();
  const video = {
    mode: 'cerita',
    konsep: potong(hasil.konsep, 300),
    tokoh: potong(hasil.tokoh, 900),
    gaya: 'emas',
    adegan: [...cerita.map((a) => ({ ...kosong, ...a })), ...akhir],
    kupon: kupon ?? null,
    maskot: false,
    dibuat_pada: dibuat,
  };
  const { data: baru, error } = await db.from('tugas_konten').update({ video }).eq('id', t.id).select('*').maybeSingle();
  if (error) throw new Error(`Gagal menyimpan cerita video: ${error.message}`);
  await db.from('log_kantor_ai').insert({
    tugas_id: t.id,
    karyawan: 'Raka',
    pesan: `Menulis video cerita "${video.konsep}" (${cerita.length} adegan bergambar) · model: ${modelTerakhir}`,
  });
  return baru;
}

/** Gaya visual tetap untuk semua gambar cerita (konsisten antar adegan). */
const GAYA_GAMBAR_CERITA =
  'Stylized 3D animated feature-film look, cute expressive characters with large eyes, soft cinematic lighting, warm cozy color palette, shallow depth of field, highly detailed, vertical 9:16 frame';

/** Buat 1 gambar adegan cerita lewat FreeModel Images API, simpan ke Storage, catat URL-nya. */
async function gambarCerita(db: Db, id: string, ke: number) {
  const kunci = kunciPenyedia('freemodel');
  if (!kunci) throw new Error('FREEMODEL_API_KEY belum diisi di Supabase Secrets');
  const { data, error } = await db.from('tugas_konten').select('*').eq('id', id).maybeSingle();
  if (error || !data) throw new Error('Tugas tidak ditemukan');
  const video = (data as Tugas).video as Record<string, unknown> | null;
  const adegan = daftar<Record<string, unknown>>(video?.adegan);
  const a = adegan[ke];
  if (!video || video.mode !== 'cerita' || !a || a.jenis !== 'cerita') throw new Error('Adegan cerita tidak ditemukan');

  const prompt = `${GAYA_GAMBAR_CERITA}. Characters (keep exactly consistent): ${potong(video.tokoh, 900)}. Scene: ${potong(a.prompt_gambar, 900)}. Keep the lower-middle area slightly uncluttered for subtitles. Absolutely no text, letters, captions, logos, brand names or watermarks in the image.`;
  const model = Deno.env.get('FREEMODEL_IMAGE_MODEL')?.trim() || 'sunburst-2.5';
  const res = await fetch(`${PENYEDIA.freemodel.url}/images/generations`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${kunci}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, prompt: prompt.slice(0, 3900), n: 1, size: '1080x1920', response_format: 'b64_json' }),
    signal: AbortSignal.timeout(140_000),
  });
  const j = (await res.json().catch(() => null)) as Record<string, any> | null;
  if (!res.ok) {
    const kode = String(j?.error?.code ?? '');
    const pesan = String(j?.error?.message ?? res.statusText).slice(0, 200);
    if (res.status === 402) throw new Error('Saldo FreeModel tidak cukup untuk membuat gambar (gambar tidak memakai token gratis). Isi saldo di dashboard freemodel.in lalu coba lagi.');
    if (res.status === 429) throw new Error(`Batas pembuatan gambar FreeModel tercapai${kode === 'IMG_DAILY_LIMIT' ? ' untuk hari ini' : ''} — coba lagi nanti. (${pesan})`);
    if (res.status === 401) throw new Error('FREEMODEL_API_KEY ditolak — cek Secret di Supabase');
    throw new Error(`Gambar gagal dibuat FreeModel (${res.status}): ${pesan}`);
  }
  const b64 = j?.data?.[0]?.b64_json;
  if (typeof b64 !== 'string') throw new Error('FreeModel tidak mengirim gambar');
  const bin = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
  const jpg = bin[0] === 0xff && bin[1] === 0xd8;
  const webp = String.fromCharCode(...bin.subarray(8, 12)) === 'WEBP';
  const [ext, tipe] = jpg ? ['jpg', 'image/jpeg'] : webp ? ['webp', 'image/webp'] : ['png', 'image/png'];
  const path = `konten-cerita/${id}/${ke}-${Date.now()}.${ext}`;
  const up = await db.storage.from('produk').upload(path, bin, { contentType: tipe, upsert: true });
  if (up.error) throw new Error(`Gagal menyimpan gambar: ${up.error.message}`);
  const url = db.storage.from('produk').getPublicUrl(path).data.publicUrl;

  // Baca ulang lalu ubah hanya adegan ini (aman bila beberapa gambar dibuat bergantian).
  const { data: kini } = await db.from('tugas_konten').select('video').eq('id', id).maybeSingle();
  const v = (kini?.video ?? video) as Record<string, unknown>;
  const daftarBaru = daftar<Record<string, unknown>>(v.adegan);
  const lama = String(daftarBaru[ke]?.gambar_url ?? '');
  if (daftarBaru[ke]) daftarBaru[ke] = { ...daftarBaru[ke], gambar_url: url };
  const { data: baru, error: e2 } = await db.from('tugas_konten').update({ video: { ...v, adegan: daftarBaru } }).eq('id', id).select('*').maybeSingle();
  if (e2) throw new Error(`Gagal menyimpan gambar: ${e2.message}`);
  // Hapus gambar lama adegan ini (hemat Storage).
  const jejak = lama.split('/object/public/produk/')[1];
  if (jejak?.startsWith('konten-cerita/')) await db.storage.from('produk').remove([decodeURIComponent(jejak)]);
  await db.from('log_kantor_ai').insert({ tugas_id: id, karyawan: 'Raka', pesan: `Membuat gambar adegan cerita ${ke + 1} · model: ${model}` });
  return baru;
}

// ---------------------------------------------------------
// LAGU CERITA: lirik Raka dinyanyikan sungguhan oleh Lyria (model musik Google, Gemini API).
// Durasi adegan diskalakan ke panjang lagu & tiap baris lirik diberi jadwal waktu,
// supaya teks di layar muncul bersamaan dengan baris yang sedang dinyanyikan.
// ---------------------------------------------------------
const GAYA_LAGU =
  'Easy listening, warm mellow acoustic pop, relaxed tempo around 85 BPM, soft nylon-string guitar, light Rhodes piano, gentle brushed drums, ' +
  'subtle bass. Smooth, natural, soft and sweet young female vocals singing clearly in Indonesian (Bahasa Indonesia) with natural Indonesian pronunciation, ' +
  'relaxed and effortless, never shouting or forced. Catchy but calm, cozy coffee-shop feel.';

const detikKe = (d: number) => `${Math.floor(d / 60)}:${String(Math.round(d % 60)).padStart(2, '0')}`;

async function laguCerita(db: Db, id: string) {
  const kunci = Deno.env.get('GEMINI_API_KEY');
  if (!kunci) throw new Error('GEMINI_API_KEY belum diisi di Supabase Secrets (lagu dibuat dengan Lyria dari Google)');
  const { data, error } = await db.from('tugas_konten').select('video').eq('id', id).maybeSingle();
  if (error || !data) throw new Error('Tugas tidak ditemukan');
  const v = data.video as Record<string, unknown> | null;
  const adegan = daftar<Record<string, unknown>>(v?.adegan);
  if (!v || v.mode !== 'cerita' || !adegan.length) throw new Error('Lagu hanya untuk video "Lagu cerita AI" — buat videonya dulu');

  // lyria-3-clip-preview selalu 30 detik (pas untuk Reels/Story). Bisa diganti lewat Secret LYRIA_MODEL.
  const model = Deno.env.get('LYRIA_MODEL')?.trim() || 'lyria-3-clip-preview';
  const panjang = 30;
  const asli = adegan.map((a) => Math.max(1, Number(a.durasi) || 3));
  const skala = panjang / asli.reduce((s, d) => s + d, 0);
  const durasi = asli.map((d) => Math.round(d * skala * 10) / 10);
  durasi[durasi.length - 1] = Math.round((panjang - durasi.slice(0, -1).reduce((s, d) => s + d, 0)) * 10) / 10;

  let t = 0;
  let sudahReff = false;
  const baris = adegan.map((a, i) => {
    const dari = t;
    t += durasi[i];
    const lirik = potong(a.narasi || (a.jenis === 'cerita' ? a.teks : ''), 120);
    const bagian =
      a.jenis === 'cerita' ? 'Verse' : a.jenis === 'penutup' ? 'Outro' : lirik && !sudahReff ? ((sudahReff = true), 'Chorus') : 'Instrumental';
    const isi = lirik ? `sing: "${lirik}"` : 'soft instrumental with light humming, no new lyrics';
    return `[${detikKe(dari)} - ${detikKe(t)}] ${bagian}: ${isi}`;
  });
  const prompt = `Create a ${panjang}-second ORIGINAL song in Indonesian. Style: ${GAYA_LAGU}
Sing exactly these original lyrics (do not translate or change the words), following this timing so each line starts on time:
${baris.join('\n')}
End softly with a gentle final chord.`;

  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'x-goog-api-key': kunci, 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
    signal: AbortSignal.timeout(140_000),
  }).catch(() => null);
  if (!res) throw new Error('Lyria terlalu lama membuat lagu (lebih dari 140 detik) — coba lagi');
  const j = (await res.json().catch(() => null)) as Record<string, any> | null;
  if (!res.ok) {
    const pesan = String(j?.error?.message ?? res.statusText).slice(0, 250);
    if (res.status === 429 || res.status === 403 || /billing|paid|free tier|quota/i.test(pesan))
      throw new Error(`Lyria menolak (${res.status}): biasanya karena Gemini API belum ber-billing (Lyria berbayar per lagu). Detail: ${pesan}`);
    if (res.status === 404) throw new Error(`Model lagu "${model}" tidak ditemukan. Isi Secret LYRIA_MODEL dengan model Lyria yang tersedia. (${pesan})`);
    throw new Error(`Lagu gagal dibuat Lyria (${res.status}): ${pesan}`);
  }
  const parts = daftar<Record<string, any>>(j?.candidates?.[0]?.content?.parts);
  const audio = parts.find((p) => typeof p.inlineData?.data === 'string')?.inlineData;
  if (!audio) {
    const alasan = String(j?.candidates?.[0]?.finishReason ?? j?.promptFeedback?.blockReason ?? '');
    throw new Error(`Lyria tidak mengirim lagu${alasan ? ` (${alasan})` : ''} — coba lagi atau buat ulang liriknya`);
  }
  const lirikAi = parts.map((p) => (typeof p.text === 'string' ? p.text : '')).join('\n').trim();
  const mime = String(audio.mimeType || 'audio/mpeg');
  const ext = /wav/.test(mime) ? 'wav' : 'mp3';
  const bin = Uint8Array.from(atob(audio.data), (ch) => ch.charCodeAt(0));
  const path = `konten-cerita/${id}/lagu-${Date.now()}.${ext}`;
  const up = await db.storage.from('produk').upload(path, bin, { contentType: mime, upsert: true });
  if (up.error) throw new Error(`Gagal menyimpan lagu: ${up.error.message}`);
  const url = db.storage.from('produk').getPublicUrl(path).data.publicUrl;

  // Baca ulang (gambar bisa sedang dibuat bersamaan), lalu set durasi adegan mengikuti lagu.
  const { data: kini } = await db.from('tugas_konten').select('video').eq('id', id).maybeSingle();
  const vk = (kini?.video ?? v) as Record<string, unknown>;
  const lama = String(vk.lagu_url ?? '');
  const adeganBaru = daftar<Record<string, unknown>>(vk.adegan).map((a, i) => ({ ...a, durasi: durasi[i] ?? a.durasi }));
  const { data: baru, error: e2 } = await db
    .from('tugas_konten')
    .update({ video: { ...vk, adegan: adeganBaru, lagu_url: url, lagu_lirik: potong(lirikAi, 2000), lagu_detik: panjang } })
    .eq('id', id)
    .select('*')
    .maybeSingle();
  if (e2) throw new Error(`Gagal menyimpan lagu: ${e2.message}`);
  const jejak = lama.split('/object/public/produk/')[1];
  if (jejak?.startsWith('konten-cerita/')) await db.storage.from('produk').remove([decodeURIComponent(jejak)]);
  await db.from('log_kantor_ai').insert({ tugas_id: id, karyawan: 'Raka', pesan: `Menciptakan lagu ${panjang} detik untuk video cerita · model: ${model}` });
  return baru;
}

// ---------------------------------------------------------
// Menjalankan satu langkah berikutnya sesuai status tugas
// ---------------------------------------------------------
async function kerjakan(db: Db, id: string) {
  const { data, error } = await db.from('tugas_konten').select('*').eq('id', id).maybeSingle();
  if (error || !data) throw new Error('Tugas tidak ditemukan');
  const t = data as Tugas;
  t.produk_ids = (t.produk_ids ?? []).map(Number);
  const [{ produk, tutup }, kupon] = await Promise.all([muatToko(db), kuponTugas(db, t)]);

  let ubah: Record<string, unknown>;
  let karyawan: string;
  let pesan: string;
  switch (t.status) {
    case 'direncanakan':
    case 'revisi': {
      const naskah = await tulisNaskah(t, produk, tutup, kupon);
      ubah = { naskah, status: 'mendesain' };
      karyawan = 'Sekar';
      pesan = `Selesai menulis naskah "${t.tema}"${t.status === 'revisi' ? ' (revisi)' : ''}`;
      break;
    }
    case 'mendesain': {
      ubah = { desain: await buatDesain(t, produk, tutup, kupon), status: 'menjadwalkan' };
      karyawan = 'Arka';
      pesan = `Selesai mendesain story "${t.tema}"`;
      break;
    }
    case 'menjadwalkan': {
      const jadwal = await buatJadwal(t, tutup, kupon);
      ubah = { jadwal, tanggal_tayang: jadwal.tanggal_tayang, jam_tayang: jadwal.jam_tayang, status: 'memeriksa' };
      karyawan = 'Laras';
      pesan = `Menjadwalkan "${t.tema}" pada ${jadwal.tanggal_tayang} ${jadwal.jam_tayang} WIB`;
      break;
    }
    case 'memeriksa': {
      const hasil = await periksa(t, produk, tutup, kupon);
      ubah = { pemeriksaan: hasil, status: 'menunggu_persetujuan' };
      karyawan = 'Bima';
      pesan = hasil.lolos
        ? `Memeriksa "${t.tema}": lolos (skor ${hasil.skor}/10), siap Anda setujui`
        : `Memeriksa "${t.tema}": ada ${hasil.masalah.length} catatan, mohon dicek sebelum disetujui`;
      break;
    }
    default:
      throw new Error('Tugas ini tidak sedang menunggu dikerjakan tim AI');
  }

  const { data: baru, error: errUbah } = await db
    .from('tugas_konten')
    .update({ ...ubah, error: null })
    .eq('id', id)
    .eq('status', t.status) // cegah dua proses mengerjakan langkah yang sama
    .select('*')
    .maybeSingle();
  if (errUbah) throw new Error(`Gagal menyimpan hasil: ${errUbah.message}`);
  if (!baru) throw new Error('Tugas sudah diubah oleh proses lain, muat ulang halaman');
  await db.from('log_kantor_ai').insert({ tugas_id: id, karyawan, pesan: `${pesan} · model: ${modelTerakhir}` });
  return baru;
}

// ---------------------------------------------------------
// SUARA NARASI VIDEO (Gemini TTS)
// FreeModel tidak punya text-to-speech, jadi suara dibuat Gemini.
// Secret: GEMINI_API_KEY (wajib), GEMINI_TTS_MODEL (opsional).
// ---------------------------------------------------------
const SUARA_TTS: Record<string, { voice: string; gaya: string }> = {
  // Kak Star & narator: suara perempuan muda yang ceria.
  star: { voice: 'Leda', gaya: 'cheerful, warm and energetic young Indonesian woman, casual and friendly' },
  narator: { voice: 'Leda', gaya: 'enthusiastic, warm and persuasive, like a short upbeat promo ad, casual Indonesian' },
  // Video cerita TANPA lagu Lyria: lirik dibacakan lembut & santai (tidak dipaksa bernyanyi).
  cerita: {
    voice: 'Leda',
    gaya: 'soft, warm and relaxed spoken-word over easy-listening music: calm natural rhythm, gentle smile in the voice, young Indonesian woman, do not sing',
  },
  // Teman: suara laki-laki santai yang penasaran.
  teman: { voice: 'Puck', gaya: 'casual young Indonesian man, curious and a little confused' },
};

/** Pastikan audio berbentuk WAV (Gemini bisa mengirim WAV utuh atau PCM 16-bit 24 kHz mono mentah). */
function pastikanWav(b64: string) {
  const pcm = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
  if (pcm.length > 12 && String.fromCharCode(...pcm.subarray(0, 4)) === 'RIFF') return b64;
  const rate = 24000;
  const head = new DataView(new ArrayBuffer(44));
  const tulis = (o: number, s: string) => [...s].forEach((ch, i) => head.setUint8(o + i, ch.charCodeAt(0)));
  tulis(0, 'RIFF');
  head.setUint32(4, 36 + pcm.length, true);
  tulis(8, 'WAVE');
  tulis(12, 'fmt ');
  head.setUint32(16, 16, true);
  head.setUint16(20, 1, true);
  head.setUint16(22, 1, true);
  head.setUint32(24, rate, true);
  head.setUint32(28, rate * 2, true);
  head.setUint16(32, 2, true);
  head.setUint16(34, 16, true);
  tulis(36, 'data');
  head.setUint32(40, pcm.length, true);
  const wav = new Uint8Array(44 + pcm.length);
  wav.set(new Uint8Array(head.buffer), 0);
  wav.set(pcm, 44);
  return keBase64(wav.buffer);
}

/** Cari data audio base64 di jawaban Gemini (format Interactions, cadangan format generateContent). */
function cariAudio(j: Record<string, unknown> | null): string | null {
  if (!j) return null;
  for (const step of daftar<Record<string, unknown>>(j.steps)) {
    for (const c of daftar<Record<string, unknown>>(step.content)) {
      if (c.type === 'audio' && typeof c.data === 'string') return c.data;
    }
  }
  const oa = j.output_audio as Record<string, unknown> | undefined;
  if (typeof oa?.data === 'string') return oa.data;
  for (const cand of daftar<Record<string, unknown>>(j.candidates)) {
    for (const p of daftar<Record<string, unknown>>((cand.content as Record<string, unknown> | undefined)?.parts)) {
      const d = (p.inlineData ?? p.inline_data) as Record<string, unknown> | undefined;
      if (typeof d?.data === 'string') return d.data;
    }
  }
  return null;
}

async function buatSuara(teks: string, peran: string): Promise<string> {
  const kunci = Deno.env.get('GEMINI_API_KEY');
  if (!kunci) throw new Error('Suara AI belum aktif: tambahkan secret GEMINI_API_KEY di Supabase (Edge Functions → Secrets), lalu deploy ulang kantor-ai.');
  const model = Deno.env.get('GEMINI_TTS_MODEL')?.trim() || 'gemini-3.8-flash-tts';
  const s = SUARA_TTS[peran] ?? SUARA_TTS.narator;
  const r = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    headers: { 'x-goog-api-key': kunci, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      input: [{ type: 'user_input', content: [{ type: 'text', text: teks, annotations: [{ type: 'speech_metadata', style: s.gaya }] }] }],
      response_format: { type: 'audio' },
      generation_config: { speech_config: [{ voice: s.voice }] },
    }),
  });
  const j = (await r.json().catch(() => null)) as Record<string, unknown> | null;
  if (!r.ok) {
    const pesan = String((j?.error as Record<string, unknown> | undefined)?.message ?? r.statusText).slice(0, 200);
    if (r.status === 429) throw new Error(`Kuota suara Gemini sedang habis/terlalu cepat — coba lagi beberapa menit lagi. (${pesan})`);
    if (r.status === 401 || r.status === 403 || /api key/i.test(pesan)) throw new Error(`GEMINI_API_KEY ditolak Google — cek kembali kuncinya. (${pesan})`);
    if (r.status === 404) throw new Error(`Model suara "${model}" tidak ditemukan — ubah secret GEMINI_TTS_MODEL. (${pesan})`);
    throw new Error(`Gemini TTS gagal (${r.status}): ${pesan}`);
  }
  const data = cariAudio(j);
  if (!data) throw new Error('Gemini tidak mengembalikan audio');
  return pastikanWav(data);
}

// ---------------------------------------------------------
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json(405, { error: 'Metode tidak didukung' });

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');

  // Bot WhatsApp (VPS) → hanya boleh aksi balas otomatis.
  if (await kunciBot(token)) {
    let b: Record<string, unknown>;
    try {
      b = await req.json();
    } catch {
      return json(400, { error: 'Data tidak valid' });
    }
    if (b.aksi !== 'wa_otomatis' || typeof b.percakapan_id !== 'string') return json(403, { error: 'Aksi tidak diizinkan untuk bot' });
    dbAi = db;
    try {
      return json(200, {
        ok: true,
        ...(await balasOtomatis(db, b.percakapan_id, Deno.env.get('SITUS_TOKO') ?? Deno.env.get('SITE_URL') ?? 'https://starjastip.my.id')),
      });
    } catch (e) {
      console.error(e);
      return json(500, { error: (e as Error).message });
    }
  }

  // Hanya admin yang sudah verifikasi Google Authenticator.
  const { data: u, error: errUser } = await db.auth.getUser(token);
  if (errUser || !u.user) return json(401, { error: 'Sesi tidak valid, silakan login ulang' });
  if (isiJwt(token).aal !== 'aal2') return json(403, { error: 'Wajib verifikasi Google Authenticator' });
  const { data: saya } = await db.from('staf').select('peran').eq('user_id', u.user.id).maybeSingle();
  // Admin & kasir boleh memakai Kantor AI; setelan (reset model) khusus admin.
  if (saya?.peran !== 'admin' && saya?.peran !== 'kasir') return json(403, { error: 'Hanya staf yang boleh memakai Kantor AI' });
  const adalahAdmin = saya?.peran === 'admin';

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json(400, { error: 'Data tidak valid' });
  }

  dbAi = db;
  try {
    if (body.aksi === 'status_model') {
      return json(200, { ok: true, ...(await laporanModel(Deno.env.get('OPENROUTER_API_KEY'))) });
    }
    if (body.aksi === 'reset_model') {
      if (!adalahAdmin) return json(403, { error: 'Reset model khusus admin' });
      await db.from('status_model_ai').delete().neq('model', '');
      return json(200, { ok: true });
    }
    if (body.aksi === 'rencana') {
      const jumlah = Math.min(7, Math.max(1, Number(body.jumlah) || 7));
      const mulai = /^\d{4}-\d{2}-\d{2}$/.test(String(body.mulai)) ? String(body.mulai) : hariIniWib();
      return json(200, { ok: true, ...(await buatRencana(db, jumlah, mulai, potong(body.arahan, 1500))) });
    }
    if (body.aksi === 'kerjakan') {
      if (typeof body.tugas_id !== 'string') return json(400, { error: 'tugas_id wajib' });
      try {
        return json(200, { ok: true, tugas: await kerjakan(db, body.tugas_id) });
      } catch (e) {
        await db.from('tugas_konten').update({ error: (e as Error).message }).eq('id', body.tugas_id);
        throw e;
      }
    }
    if (body.aksi === 'video') {
      if (typeof body.tugas_id !== 'string') return json(400, { error: 'tugas_id wajib' });
      return json(200, { ok: true, tugas: await buatVideo(db, body.tugas_id, potong(body.arahan, 500), body.mode === 'cerita' ? 'cerita' : 'animasi') });
    }
    if (body.aksi === 'gambar_cerita') {
      if (typeof body.tugas_id !== 'string') return json(400, { error: 'tugas_id wajib' });
      const ke = Math.floor(Number(body.ke));
      if (!(ke >= 0 && ke < 20)) return json(400, { error: 'Nomor adegan tidak valid' });
      return json(200, { ok: true, tugas: await gambarCerita(db, body.tugas_id, ke) });
    }
    if (body.aksi === 'lagu_cerita') {
      if (typeof body.tugas_id !== 'string') return json(400, { error: 'tugas_id wajib' });
      return json(200, { ok: true, tugas: await laguCerita(db, body.tugas_id) });
    }
    if (body.aksi === 'suara') {
      const teks = potong(body.teks, 400);
      if (teks.length < 2) return json(400, { error: 'Teks narasi kosong' });
      const peran = ['star', 'teman', 'narator', 'cerita'].includes(String(body.peran)) ? String(body.peran) : 'narator';
      return json(200, { ok: true, audio: await buatSuara(teks, peran) });
    }
    if (body.aksi === 'cek_bukti') {
      // Staf meminta Rani mengecek (ulang) satu gambar di Kotak Masuk. Balasan dijadikan DRAF, tidak langsung dikirim.
      const id = Number(body.pesan_id);
      if (!Number.isInteger(id)) return json(400, { error: 'pesan_id wajib' });
      const { data: m } = await db.from('pesan_wa').select('percakapan_id,wa_message_id,media_path,media_mime,arah').eq('id', id).maybeSingle();
      if (!m?.media_path || m.arah !== 'masuk') return json(400, { error: 'Pesan ini bukan gambar dari pembeli' });
      const { data: pcb } = await db.from('percakapan_wa').select('id,no_wa').eq('id', m.percakapan_id).maybeSingle();
      if (!pcb) return json(404, { error: 'Percakapan tidak ditemukan' });
      const situs = /^https?:\/\/[a-z0-9.-]+(:\d+)?$/i.test(String(body.situs)) ? String(body.situs) : 'https://starjastip.my.id';
      const b = await cekBuktiBayar(db, pcb as { id: string; no_wa: string }, m as { wa_message_id: string | null; media_path: string; media_mime: string | null });
      if (!b) return json(200, { ok: true, bukti: 'tanpa_tagihan', alasan: 'Tidak ada pesanan menunggu pembayaran untuk pembeli ini (dan tidak ada kode STJ- di chat)' });
      if (b.jenis === 'bukan_bukti') return json(200, { ok: true, bukti: 'bukan_bukti', alasan: 'Menurut AI, gambar ini bukan bukti pembayaran' });
      // Lunas → Rani langsung mengabari pembeli; cek manual → hanya draf.
      return json(200, { ok: true, ...(await tanggapiBukti(db, m.percakapan_id, m.wa_message_id, b, situs, b.jenis === 'lunas')) });
    }
    if (body.aksi === 'balas_chat') {
      const pesan = potong(body.pesan, 2000);
      if (pesan.length < 2) return json(400, { error: 'Tempel pesan pembeli terlebih dahulu' });
      const kode = potong(body.kode_pesanan, 20).toUpperCase();
      const situs = /^https?:\/\/[a-z0-9.-]+(:\d+)?$/i.test(String(body.situs)) ? String(body.situs) : 'https://starjastip.my.id';
      return json(200, { ok: true, balasan: await balasChat(db, pesan, /^STJ-\d{6}-[A-Z0-9]{4}$/.test(kode) ? kode : '', situs) });
    }
    if (body.aksi === 'laporan') {
      const tgl = /^\d{4}-\d{2}-\d{2}$/;
      if (!tgl.test(String(body.dari)) || !tgl.test(String(body.sampai))) return json(400, { error: 'Tanggal tidak valid' });
      return json(200, { ok: true, laporan: await buatLaporan(db, String(body.dari), String(body.sampai)) });
    }
    if (body.aksi === 'wa_draf') {
      if (typeof body.percakapan_id !== 'string') return json(400, { error: 'percakapan_id wajib' });
      const situs = /^https?:\/\/[a-z0-9.-]+(:\d+)?$/i.test(String(body.situs)) ? String(body.situs) : 'https://starjastip.my.id';
      return json(200, { ok: true, percakapan: await drafWa(db, body.percakapan_id, situs) });
    }
    if (body.aksi === 'wa_kirim') {
      const isi = potong(body.isi, 4000);
      if (typeof body.percakapan_id !== 'string' || !isi) return json(400, { error: 'percakapan_id & isi wajib' });
      return json(200, { ok: true, pesan: await kirimWa(db, body.percakapan_id, isi) });
    }
    if (body.aksi === 'riset') {
      return json(200, { ok: true, riset: await risetTren(db, potong(body.catatan, 1000)) });
    }
    return json(400, { error: 'Aksi tidak dikenal' });
  } catch (e) {
    console.error(e);
    return json(500, { error: (e as Error).message });
  }
});
