// =========================================================
// Edge Function: wa-webhook — menerima kejadian dari WhatsApp Cloud API (resmi Meta)
//
//   GET  : verifikasi webhook oleh Meta (hub.challenge)
//   POST : pesan masuk, status pesan keluar (terkirim/diterima/dibaca/gagal),
//          dan "echo" pesan yang Anda kirim dari aplikasi WA Business di HP
//          (fitur coexistence, field webhook: smb_message_echoes)
//
// Setiap POST WAJIB bertanda tangan Meta (X-Hub-Signature-256), jadi orang lain
// tidak bisa memalsukan pesan masuk.
//
// Secrets (Supabase → Edge Functions → Secrets):
//   WA_VERIFY_TOKEN    : teks rahasia buatan Anda, diisi sama di Meta (Verify token)
//   WA_APP_SECRET      : App Secret aplikasi Meta (App settings → Basic)
//   WA_PHONE_NUMBER_ID : (sudah ada untuk kirim-wa) — pesan nomor lain diabaikan
// Deploy dengan "Verify JWT" DIMATIKAN (Meta tidak mengirim token Supabase).
// =========================================================
import { createClient } from 'npm:@supabase/supabase-js@2';

const env = (k: string) => Deno.env.get(k) ?? '';
const teks = (status: number, isi: string) => new Response(isi, { status, headers: { 'Content-Type': 'text/plain' } });

async function tandaTanganValid(mentah: string, header: string | null) {
  const rahasia = env('WA_APP_SECRET');
  if (!rahasia || !header?.startsWith('sha256=')) return false;
  const kunci = await crypto.subtle.importKey('raw', new TextEncoder().encode(rahasia), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', kunci, new TextEncoder().encode(mentah)));
  const hex = [...sig].map((b) => b.toString(16).padStart(2, '0')).join('');
  const kiriman = header.slice(7).toLowerCase();
  if (kiriman.length !== hex.length) return false;
  let beda = 0;
  for (let i = 0; i < hex.length; i++) beda |= hex.charCodeAt(i) ^ kiriman.charCodeAt(i);
  return beda === 0;
}

type Obj = Record<string, unknown>;
const o = (v: unknown): Obj => (v && typeof v === 'object' ? (v as Obj) : {});
const arr = (v: unknown): Obj[] => (Array.isArray(v) ? (v as Obj[]) : []);
const s = (v: unknown) => (typeof v === 'string' ? v : '');

/** Isi pesan sebagai teks yang bisa dibaca admin. */
export function isiPesan(m: Obj): string {
  const tipe = s(m.type);
  const cap = (k: string, label: string) => `[${label}]${s(o(m[k]).caption) ? ' ' + s(o(m[k]).caption) : ''}`;
  switch (tipe) {
    case 'text':
      return s(o(m.text).body);
    case 'image':
      return cap('image', 'Gambar');
    case 'video':
      return cap('video', 'Video');
    case 'document':
      return `[Dokumen]${s(o(m.document).filename) ? ' ' + s(o(m.document).filename) : ''}`;
    case 'audio':
      return '[Pesan suara]';
    case 'sticker':
      return '[Stiker]';
    case 'location': {
      const l = o(m.location);
      return `[Lokasi] ${s(l.name) || s(l.address) || `${l.latitude}, ${l.longitude}`}`;
    }
    case 'reaction':
      return `[Reaksi ${s(o(m.reaction).emoji) || ''}]`.replace(' ]', ']');
    case 'button':
      return s(o(m.button).text);
    case 'interactive': {
      const i = o(m.interactive);
      return s(o(i.button_reply).title) || s(o(i.list_reply).title) || '[Balasan interaktif]';
    }
    case 'contacts':
      return '[Kontak]';
    default:
      return '[Jenis pesan belum didukung]';
  }
}

const waktu = (ts: unknown) => (s(ts) ? new Date(Number(ts) * 1000).toISOString() : new Date().toISOString());
const PERINGKAT: Record<string, number> = { terkirim: 1, diterima: 2, dibaca: 3, gagal: 4 };
const STATUS: Record<string, string> = { sent: 'terkirim', delivered: 'diterima', read: 'dibaca', failed: 'gagal' };

Deno.serve(async (req) => {
  const url = new URL(req.url);

  // 1) Verifikasi oleh Meta saat webhook dipasang
  if (req.method === 'GET') {
    const token = env('WA_VERIFY_TOKEN');
    if (token && url.searchParams.get('hub.mode') === 'subscribe' && url.searchParams.get('hub.verify_token') === token) {
      return teks(200, url.searchParams.get('hub.challenge') ?? '');
    }
    return teks(403, 'verifikasi gagal');
  }
  if (req.method !== 'POST') return teks(405, 'metode tidak didukung');

  // 2) Kejadian dari Meta — wajib bertanda tangan
  const mentah = await req.text();
  if (!(await tandaTanganValid(mentah, req.headers.get('x-hub-signature-256')))) return teks(401, 'tanda tangan tidak valid');

  let body: Obj;
  try {
    body = JSON.parse(mentah);
  } catch {
    return teks(400, 'body tidak valid');
  }

  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  const nomorKita = env('WA_PHONE_NUMBER_ID');

  /** Ambil/buat percakapan untuk nomor pembeli. */
  async function percakapan(noWa: string, nama?: string) {
    const { data } = await db.from('percakapan_wa').select('id,belum_dibaca,nama').eq('no_wa', noWa).maybeSingle();
    if (data) return data as { id: string; belum_dibaca: number; nama: string | null };
    const { data: baru, error } = await db
      .from('percakapan_wa')
      .upsert({ no_wa: noWa, nama: nama || null }, { onConflict: 'no_wa' })
      .select('id,belum_dibaca,nama')
      .single();
    if (error) throw new Error(`percakapan: ${error.message}`);
    return baru as { id: string; belum_dibaca: number; nama: string | null };
  }

  try {
    for (const entry of arr(body.entry)) {
      for (const ch of arr(entry.changes)) {
        const v = o(ch.value);
        const idNomor = s(o(v.metadata).phone_number_id);
        if (nomorKita && idNomor && idNomor !== nomorKita) continue;

        // Pesan masuk dari pembeli
        const kontak = new Map(arr(v.contacts).map((c) => [s(c.wa_id), s(o(c.profile).name)]));
        for (const m of arr(v.messages)) {
          const dari = s(m.from);
          if (!dari) continue;
          const isi = isiPesan(m).slice(0, 4000);
          const pada = waktu(m.timestamp);
          const p = await percakapan(dari, kontak.get(dari));
          const { error } = await db.from('pesan_wa').insert({
            percakapan_id: p.id,
            arah: 'masuk',
            wa_message_id: s(m.id) || null,
            tipe: s(m.type) || 'text',
            isi,
            dibuat_pada: pada,
          });
          if (error?.code === '23505') continue; // duplikat (Meta kadang mengirim ulang)
          if (error) throw new Error(`pesan: ${error.message}`);
          await db
            .from('percakapan_wa')
            .update({
              nama: kontak.get(dari) || p.nama,
              pesan_terakhir: isi.slice(0, 200),
              terakhir_pada: pada,
              terakhir_masuk_pada: pada,
              belum_dibaca: (p.belum_dibaca ?? 0) + 1,
            })
            .eq('id', p.id);
        }

        // Pesan yang Anda kirim dari aplikasi WA Business di HP (coexistence)
        for (const m of arr(v.message_echoes)) {
          const ke = s(m.to);
          if (!ke) continue;
          const isi = isiPesan(m).slice(0, 4000);
          const pada = waktu(m.timestamp);
          const p = await percakapan(ke);
          const { error } = await db.from('pesan_wa').insert({
            percakapan_id: p.id,
            arah: 'keluar',
            wa_message_id: s(m.id) || null,
            tipe: s(m.type) || 'text',
            isi,
            status: 'terkirim',
            sumber: 'aplikasi',
            dibuat_pada: pada,
          });
          if (error?.code === '23505') continue;
          if (error) throw new Error(`echo: ${error.message}`);
          // Sudah dibalas dari HP → draf Nadia tidak diperlukan lagi.
          await db
            .from('percakapan_wa')
            .update({ pesan_terakhir: isi.slice(0, 200), terakhir_pada: pada, belum_dibaca: 0, draf: null, draf_untuk: null })
            .eq('id', p.id);
        }

        // Status pesan yang kita kirim
        for (const st of arr(v.statuses)) {
          const status = STATUS[s(st.status)];
          const id = s(st.id);
          if (!status || !id) continue;
          const { data: lama } = await db.from('pesan_wa').select('id,status').eq('wa_message_id', id).maybeSingle();
          if (!lama || (PERINGKAT[status] ?? 0) <= (PERINGKAT[lama.status as string] ?? 0)) continue;
          const galat = arr(st.errors)[0];
          await db
            .from('pesan_wa')
            .update({ status, error: galat ? `${s(galat.title)} ${s(o(galat.error_data).details) || s(galat.message)}`.trim() : null })
            .eq('id', lama.id);
        }
      }
    }
  } catch (e) {
    // Tetap balas 200 agar Meta tidak mengirim ulang terus-menerus; kesalahan terlihat di Logs.
    console.error('wa-webhook:', (e as Error).message);
  }
  return teks(200, 'ok');
});
