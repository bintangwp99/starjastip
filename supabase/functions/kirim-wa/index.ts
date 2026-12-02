// =========================================================
// Edge Function: kirim-wa
// Mengirim WhatsApp otomatis ke pembeli lewat WhatsApp Cloud API (resmi Meta).
//
// Dipanggil oleh trigger database (lihat supabase/wa-otomatis.sql) saat:
//   - pesanan baru masuk           → template pengingat pembayaran
//   - status berubah ke "dibayar"  → template pembayaran berhasil
//
// Secrets yang wajib diisi di Supabase (Edge Functions → Secrets):
//   WA_TOKEN            : access token permanen (System User) dari Meta
//   WA_PHONE_NUMBER_ID  : Phone number ID nomor WhatsApp Bisnis di Meta
//   WA_WEBHOOK_SECRET   : teks rahasia acak, sama dengan di Vault database
//   SITE_URL            : alamat website, mis. https://starjastip.xxx.workers.dev
// Opsional:
//   WA_TEMPLATE_PESANAN (default "pesanan_baru")
//   WA_TEMPLATE_BAYAR   (default "pembayaran_diterima")
//   WA_TEMPLATE_BAHASA  (default "id")
//   WA_API_VERSION      (default "v23.0")
//
// SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY otomatis tersedia di Edge Function
// (tetap di server, tidak pernah dikirim ke browser).
// =========================================================
import { createClient } from 'npm:@supabase/supabase-js@2';

type Jenis = 'pesanan_baru' | 'pembayaran_diterima';

const env = (k: string, bawaan?: string) => Deno.env.get(k) ?? bawaan ?? '';

/** 08xx / +62xx / 62xx → 62xx (format yang diminta WhatsApp). */
function nomorInternasional(no: string): string {
  const d = no.replace(/[^0-9]/g, '');
  return d.startsWith('0') ? '62' + d.slice(1) : d;
}

const rupiah = (n: number) =>
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n);

const json = (status: number, data: unknown) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  // Hanya trigger database (yang tahu rahasia) yang boleh memanggil fungsi ini.
  const rahasia = env('WA_WEBHOOK_SECRET');
  if (!rahasia || req.headers.get('x-rahasia') !== rahasia) return json(401, { error: 'tidak diizinkan' });

  let body: { jenis?: Jenis; pesanan_id?: string };
  try {
    body = await req.json();
  } catch {
    return json(400, { error: 'body tidak valid' });
  }
  const { jenis, pesanan_id } = body;
  if (!pesanan_id || (jenis !== 'pesanan_baru' && jenis !== 'pembayaran_diterima')) {
    return json(400, { error: 'jenis / pesanan_id tidak valid' });
  }

  // Ambil data pesanan + pemesan dengan kunci server.
  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'));
  const { data: p, error } = await db
    .from('pesanan')
    .select('kode, total, pemesan(nama, no_wa)')
    .eq('id', pesanan_id)
    .single();
  if (error || !p) return json(404, { error: 'pesanan tidak ditemukan', detail: error?.message });

  const pemesan = (Array.isArray(p.pemesan) ? p.pemesan[0] : p.pemesan) as { nama: string; no_wa: string };
  const nama = pemesan.nama.split(' ')[0]; // nama depan saja agar lebih akrab
  const linkPesanan = `${env('SITE_URL').replace(/\/$/, '')}/pesanan/${p.kode}`;

  // Variabel template HARUS urut sama dengan {{1}}, {{2}}, ... di template Meta.
  const parameter =
    jenis === 'pesanan_baru'
      ? [nama, p.kode, rupiah(p.total), linkPesanan]
      : [nama, p.kode, rupiah(p.total)];
  const namaTemplate =
    jenis === 'pesanan_baru' ? env('WA_TEMPLATE_PESANAN', 'pesanan_baru') : env('WA_TEMPLATE_BAYAR', 'pembayaran_diterima');

  const res = await fetch(`https://graph.facebook.com/${env('WA_API_VERSION', 'v23.0')}/${env('WA_PHONE_NUMBER_ID')}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env('WA_TOKEN')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: nomorInternasional(pemesan.no_wa),
      type: 'template',
      template: {
        name: namaTemplate,
        language: { code: env('WA_TEMPLATE_BAHASA', 'id') },
        components: [{ type: 'body', parameters: parameter.map((text) => ({ type: 'text', text })) }],
      },
    }),
  });
  const hasil = await res.json().catch(() => ({}));

  // Terlihat di Supabase → Edge Functions → kirim-wa → Logs.
  console.log(JSON.stringify({ jenis, kode: p.kode, status: res.status, hasil }));

  // Catat juga di Kotak Masuk WA (jika tabelnya sudah dibuat lewat supabase/wa-inbox.sql).
  if (res.ok) {
    try {
      const noWa = nomorInternasional(pemesan.no_wa);
      const { data: pc } = await db
        .from('percakapan_wa')
        .upsert({ no_wa: noWa }, { onConflict: 'no_wa', ignoreDuplicates: false })
        .select('id,nama')
        .single();
      if (pc) {
        const isi =
          jenis === 'pesanan_baru'
            ? `[Template otomatis] Pesanan ${p.kode} diterima, total ${rupiah(p.total)}. Menunggu pembayaran.`
            : `[Template otomatis] Pembayaran pesanan ${p.kode} (${rupiah(p.total)}) sudah diterima.`;
        await db.from('pesan_wa').insert({
          percakapan_id: pc.id,
          arah: 'keluar',
          wa_message_id: (hasil as { messages?: { id: string }[] }).messages?.[0]?.id ?? null,
          tipe: 'template',
          isi,
          status: 'terkirim',
          sumber: 'template',
        });
        await db
          .from('percakapan_wa')
          .update({ nama: pc.nama ?? pemesan.nama, pesan_terakhir: isi.slice(0, 200), terakhir_pada: new Date().toISOString() })
          .eq('id', pc.id);
      }
    } catch (e) {
      console.warn('Gagal mencatat ke kotak masuk:', (e as Error).message);
    }
  }
  return json(res.ok ? 200 : 502, { ok: res.ok, hasil });
});
