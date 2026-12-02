// =========================================================
// Edge Function: kantor-ai — "karyawan AI" STARJASTIP (Tahap 1)
//
//   Bima  (Manajer)      : rencana konten mingguan + pemeriksaan akhir
//   Sekar (Penulis)      : naskah IG Story + caption
//   Arka  (Desainer)     : tata letak slide story (dirender di website)
//   Laras (Admin Sosmed) : jadwal, stiker link, balasan DM siap pakai
//
// Aksi (POST JSON):
//   { aksi: 'rencana', jumlah: 1-7, mulai: 'YYYY-MM-DD', arahan?: string }
//   { aksi: 'kerjakan', tugas_id: uuid }   → menjalankan SATU langkah berikutnya
//
// Secrets (Supabase → Edge Functions → Secrets):
//   OPENROUTER_API_KEY  ← kunci API dari openrouter.ai/keys
//   OPENROUTER_MODEL    ← (opsional) model yang dicoba PERTAMA
//   OPENROUTER_MODEL_CADANGAN ← (opsional) model BERBAYAR, dipakai hanya jika
//                          kuota harian model gratis habis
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
- Jangan membuat klaim kesehatan/medis, "pasti halal", "termurah", "paling murah se-Indonesia", atau sertifikasi yang tidak ada di data.
- Jangan menyebut nama toko jastip lain atau menjelekkan pihak lain.
- Jangan menjanjikan tanggal barang tiba.`;
}

// ---------------------------------------------------------
// Pemanggilan AI lewat OpenRouter + ROTASI MODEL OTOMATIS
//
// Urutan model yang dicoba:
//   1. OPENROUTER_MODEL (jika diisi)
//   2. openrouter/free (router gratis OpenRouter)
//   3. semua model gratis lain dari katalog OpenRouter (dicek tiap 1 jam)
//   4. OPENROUTER_MODEL_CADANGAN (opsional, model BERBAYAR — hanya jika diisi)
// Model yang kena limit / error / jawabannya rusak "diistirahatkan" sementara
// di tabel status_model_ai, lalu pekerjaan otomatis pindah ke model berikutnya.
// ---------------------------------------------------------
const MODEL_ROUTER = 'openrouter/free';
const KUNCI_AKUN = '__kuota_harian_gratis__'; // penanda kuota gratis akun habis
const BATAS_WAKTU_MS = 90_000; // berhenti mencoba sebelum batas waktu Edge Function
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
        return gratis && keluar.includes('text') && masuk.includes('text') && m.id !== MODEL_ROUTER && (m.context_length ?? 0) >= 16000;
      })
      .map((m) => {
        const sp: string[] = m.supported_parameters ?? [];
        return {
          id: String(m.id),
          nama: String(m.name ?? m.id),
          konteks: Number(m.context_length ?? 0),
          json: sp.includes('structured_outputs') || sp.includes('response_format'),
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

/** Daftar model yang akan dicoba, berurutan. */
async function daftarKandidat() {
  const katalog = await katalogGratis();
  const utama = Deno.env.get('OPENROUTER_MODEL')?.trim();
  const cadangan = Deno.env.get('OPENROUTER_MODEL_CADANGAN')?.trim();
  const gratis = new Set([MODEL_ROUTER, ...katalog.map((m) => m.id)]);
  const ids = [...new Set([...(utama ? [utama] : []), MODEL_ROUTER, ...katalog.map((m) => m.id), ...(cadangan ? [cadangan] : [])])];
  return ids.map((id) => ({
    id,
    berbayar: !gratis.has(id),
    json: id === MODEL_ROUTER || !!katalog.find((m) => m.id === id)?.json,
    nama: katalog.find((m) => m.id === id)?.nama ?? id,
  }));
}

type HasilCoba =
  | { ok: true; hasil: unknown; dipakai: string }
  | { ok: false; pesan: string; istirahatMenit: number; kuotaAkun?: boolean; fatal?: boolean };

/** Coba SATU model (maks. 2 kali jika jawabannya rusak). */
async function cobaModel(model: string, apiKey: string, sistem: string, isi: string, schema: Record<string, unknown>): Promise<HasilCoba> {
  let pakaiFormat = true;
  let percobaanJawaban = 0;
  while (percobaanJawaban < 2) {
    let res: Response;
    try {
      res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: sistem },
            { role: 'user', content: isi },
          ],
          ...(pakaiFormat ? { response_format: { type: 'json_schema', json_schema: { name: 'hasil', strict: true, schema } } } : {}),
        }),
        signal: AbortSignal.timeout(45_000),
      });
    } catch {
      return { ok: false, pesan: 'tidak merespons (timeout)', istirahatMenit: 15 };
    }
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      const pesan = String(data?.error?.message ?? res.statusText);
      if (res.status === 401) return { ok: false, fatal: true, pesan: 'OPENROUTER_API_KEY tidak valid', istirahatMenit: 0 };
      if (res.status === 400 && pakaiFormat && /response_format|json_schema|structured/i.test(pesan)) {
        pakaiFormat = false; // model tidak mendukung format JSON → andalkan prompt saja
        continue;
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
      return { ok: true, hasil, dipakai: String(data?.model ?? model) };
    } catch (e) {
      if (percobaanJawaban >= 2) return { ok: false, pesan: `jawaban tidak valid (${(e as Error).message})`, istirahatMenit: 30 };
    }
  }
  return { ok: false, pesan: 'gagal', istirahatMenit: 5 };
}

async function tanyaAi<T>(system: string, isi: string, schema: Record<string, unknown>, _effort: 'low' | 'medium' | 'high'): Promise<T> {
  const apiKey = Deno.env.get('OPENROUTER_API_KEY');
  if (!apiKey) throw new Error('OPENROUTER_API_KEY belum diisi di Supabase → Edge Functions → Secrets');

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
    if (!k.berbayar && kuotaHabis) continue; // kuota gratis habis → hanya model berbayar (jika ada)
    dicoba++;

    const r = await cobaModel(k.id, apiKey, sistem, isi, schema);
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
    await catatModel(k.id, false, r.istirahatMenit, r.pesan);
  }

  if (kuotaHabis) {
    throw new Error(
      'Kuota harian model gratis OpenRouter habis (direset pukul 07:00 WIB). Klik Lanjutkan setelah itu, ' +
        'atau isi Secret OPENROUTER_MODEL_CADANGAN dengan model berbayar murah.',
    );
  }
  if (dicoba >= BATAS_PERCOBAAN || Date.now() - mulai > BATAS_WAKTU_MS) {
    throw new Error(`Beberapa model sibuk, sudah pindah ${dicoba}x. Klik Lanjutkan untuk mencoba model berikutnya.`);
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
  const { produk, tutup } = await muatToko(db);
  if (produk.length === 0) throw new Error('Belum ada produk aktif');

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
        produk_ids: arr({ type: 'integer' }, '1-3 id produk dari daftar'),
        brief: str('Arahan untuk tim (penulis & desainer), 1-3 kalimat'),
      }),
    ),
  });

  const isi = `Hari ini ${hariIniWib()}. Susun rencana ${jumlah} konten IG Story (1 konten per hari) mulai tanggal ${mulai}.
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
      produk_ids: angka(t.produk_ids).filter((id) => idValid.has(id)).slice(0, 3),
      brief: potong(t.brief, 600),
    }))
    .filter((t) => t.produk_ids.length > 0);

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
async function tulisNaskah(t: Tugas, produk: FaktaProduk[], tutup: Date | null) {
  const terpilih = produk.filter((p) => t.produk_ids.includes(p.id));
  const schema = obj({
    hook: str('Kalimat pembuka yang bikin orang berhenti scroll'),
    slides: arr(obj({ judul: str('Maks 45 karakter'), isi: str('Maks 140 karakter') }), '3-5 slide story'),
    caption: str('Caption untuk feed/arsip highlight, 2-4 kalimat + ajakan'),
    hashtag: arr({ type: 'string' }, '5-8 hashtag tanpa spasi'),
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

Ketentuan: 3-5 slide. Slide terakhir berisi ajakan memesan lewat link di story. Tulis harga dengan format "Rp" seperti di daftar.${revisi}`;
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
  };
}

// ---------------------------------------------------------
// 3) ARKA — Desainer: memilih tata letak tiap slide
// ---------------------------------------------------------
const TATA_LETAK = ['sampul', 'produk', 'daftar', 'hitung_mundur', 'ajakan'];

async function buatDesain(t: Tugas, produk: FaktaProduk[], tutup: Date | null) {
  const terpilih = produk.filter((p) => t.produk_ids.includes(p.id));
  const schema = obj({
    konsep: str('Penjelasan singkat konsep visual, 1-2 kalimat'),
    slides: arr(
      obj({
        tata_letak: { type: 'string', enum: TATA_LETAK },
        tema_warna: { type: 'string', enum: ['navy', 'emas', 'krem'] },
        judul: str('Maks 40 karakter'),
        isi: str('Maks 120 karakter, boleh kosong'),
        badge: str('Label kecil maks 20 karakter, mis. "BEST SELLER", boleh kosong'),
        produk_ids: arr({ type: 'integer' }, 'produk: 1 id; daftar: 2-3 id; lainnya: kosong'),
        emoji: str('Satu emoji pendukung'),
      }),
    ),
  });
  const isi = `Ubah naskah Sekar menjadi desain IG Story 1080x1920 untuk brand STARJASTIP (warna navy tua + emas, kesan Timur Tengah modern dan premium).

Tata letak yang tersedia (website akan merender otomatis, harga & foto produk diambil dari database):
- sampul: judul besar + badge, pembuka story
- produk: 1 produk dengan foto besar & harga
- daftar: 2-3 produk dengan harga
- hitung_mundur: sisa hari sampai PO ditutup
- ajakan: ajakan pesan lewat link (slide terakhir)

Aturan: jumlah slide sama dengan naskah. Variasikan tema_warna agar tidak monoton. Ringkas teks naskah agar muat (judul maks 40, isi maks 120 karakter) tanpa mengubah fakta. Jangan menulis harga di teks karena harga sudah ditampilkan otomatis oleh tata letak produk/daftar.

Naskah Sekar:
${JSON.stringify(t.naskah)}

Produk:
${teksProduk(terpilih)}${t.status === 'revisi' || t.catatan_revisi ? `\n\nCatatan revisi dari pemilik: ${t.catatan_revisi ?? '-'}` : ''}`;
  const hasil = await tanyaAi<{ konsep: string; slides: Record<string, unknown>[] }>(
    `${konteksToko(tutup)}\n\nPeranmu: ARKA, Desainer Grafis. Kamu menyusun visual story yang rapi, mudah dibaca dari HP, dan konsisten dengan brand.`,
    isi,
    schema,
    'medium',
  );
  // Rapikan hasil agar aman dirender.
  const idValid = new Set(terpilih.map((p) => p.id));
  return {
    konsep: potong(hasil.konsep, 300),
    slides: daftar<Record<string, unknown>>(hasil.slides).slice(0, 6).map((s) => ({
      tata_letak: TATA_LETAK.includes(String(s.tata_letak)) ? s.tata_letak : 'sampul',
      tema_warna: ['navy', 'emas', 'krem'].includes(String(s.tema_warna)) ? s.tema_warna : 'navy',
      judul: potong(s.judul, 60),
      isi: potong(s.isi, 160),
      badge: potong(s.badge, 24),
      produk_ids: angka(s.produk_ids).filter((id) => idValid.has(id)).slice(0, 3),
      emoji: potong(s.emoji, 8),
    })),
  };
}

// ---------------------------------------------------------
// 4) LARAS — Admin Sosmed: jadwal & persiapan posting
// ---------------------------------------------------------
async function buatJadwal(t: Tugas, tutup: Date | null) {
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
Desain: ${JSON.stringify(t.desain)}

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

async function periksa(t: Tugas, produk: FaktaProduk[], tutup: Date | null) {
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

Brief: ${t.tema} — ${t.brief ?? '-'}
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

// ---------------------------------------------------------
// Menjalankan satu langkah berikutnya sesuai status tugas
// ---------------------------------------------------------
async function kerjakan(db: Db, id: string) {
  const { data, error } = await db.from('tugas_konten').select('*').eq('id', id).maybeSingle();
  if (error || !data) throw new Error('Tugas tidak ditemukan');
  const t = data as Tugas;
  t.produk_ids = (t.produk_ids ?? []).map(Number);
  const { produk, tutup } = await muatToko(db);

  let ubah: Record<string, unknown>;
  let karyawan: string;
  let pesan: string;
  switch (t.status) {
    case 'direncanakan':
    case 'revisi': {
      const naskah = await tulisNaskah(t, produk, tutup);
      ubah = { naskah, status: 'mendesain' };
      karyawan = 'Sekar';
      pesan = `Selesai menulis naskah "${t.tema}"${t.status === 'revisi' ? ' (revisi)' : ''}`;
      break;
    }
    case 'mendesain': {
      ubah = { desain: await buatDesain(t, produk, tutup), status: 'menjadwalkan' };
      karyawan = 'Arka';
      pesan = `Selesai mendesain story "${t.tema}"`;
      break;
    }
    case 'menjadwalkan': {
      const jadwal = await buatJadwal(t, tutup);
      ubah = { jadwal, tanggal_tayang: jadwal.tanggal_tayang, jam_tayang: jadwal.jam_tayang, status: 'memeriksa' };
      karyawan = 'Laras';
      pesan = `Menjadwalkan "${t.tema}" pada ${jadwal.tanggal_tayang} ${jadwal.jam_tayang} WIB`;
      break;
    }
    case 'memeriksa': {
      const hasil = await periksa(t, produk, tutup);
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
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json(405, { error: 'Metode tidak didukung' });

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

  // Hanya admin yang sudah verifikasi Google Authenticator.
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: u, error: errUser } = await db.auth.getUser(token);
  if (errUser || !u.user) return json(401, { error: 'Sesi tidak valid, silakan login ulang' });
  if (isiJwt(token).aal !== 'aal2') return json(403, { error: 'Wajib verifikasi Google Authenticator' });
  const { data: saya } = await db.from('staf').select('peran').eq('user_id', u.user.id).maybeSingle();
  if (saya?.peran !== 'admin') return json(403, { error: 'Hanya admin yang boleh memakai Kantor AI' });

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
      await db.from('status_model_ai').delete().neq('model', '');
      return json(200, { ok: true });
    }
    if (body.aksi === 'rencana') {
      const jumlah = Math.min(7, Math.max(1, Number(body.jumlah) || 7));
      const mulai = /^\d{4}-\d{2}-\d{2}$/.test(String(body.mulai)) ? String(body.mulai) : hariIniWib();
      return json(200, { ok: true, ...(await buatRencana(db, jumlah, mulai, potong(body.arahan, 500))) });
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
    return json(400, { error: 'Aksi tidak dikenal' });
  } catch (e) {
    console.error(e);
    return json(500, { error: (e as Error).message });
  }
});
