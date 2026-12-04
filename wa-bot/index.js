// =========================================================
// STARJASTIP WA Bot — whatsapp-web.js (JALUR TIDAK RESMI)
//
// ⚠️ whatsapp-web.js bukan API resmi WhatsApp. Pemakaian otomatis dapat membuat
//    nomor diblokir. Bot ini sengaja dibatasi agar seperti admin manusia:
//    - TIDAK pernah broadcast; hanya membalas pembeli yang chat duluan — kecuali pengingat bayar
//      otomatis (5 mnt/3 jam/24 jam/48 jam) ke pembeli yang punya pesanan belum dibayar
//      (matikan dengan PENGINGAT_OTOMATIS=mati di .env)
//    - balasan dikirim karena admin menekan "Kirim" di Kantor AI, ATAU oleh Nadia jika
//      mode "balas otomatis" dinyalakan (hanya chat teks yang aman; sisanya tetap menunggu admin)
//    - jeda acak + status "mengetik", batas pesan per jam
//
// Fungsi:
//   - pesan masuk (chat pribadi) → tabel percakapan_wa & pesan_wa (Kotak Masuk WA)
//   - balasan yang Anda kirim dari HP → tercatat sebagai "dari HP"
//   - antrean balasan dari Kantor AI (pesan_wa.status = 'antri') → dikirim
//   - status terkirim / diterima / dibaca
//   - QR login & status koneksi tampil di Kantor AI
//
// Jalankan:  cd wa-bot  →  npm install  →  salin .env.example jadi .env & isi  →  npm start
// =========================================================
import 'dotenv/config';
import { existsSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import QRCode from 'qrcode';
import qrcodeTerminal from 'qrcode-terminal';
import pkg from 'whatsapp-web.js';

const { Client, LocalAuth } = pkg;

const URL_DB = process.env.SUPABASE_URL;
const KUNCI = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL_DB || !KUNCI) {
  console.error('❌ Isi SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY di wa-bot/.env (lihat .env.example).');
  process.exit(1);
}
const JENDELA_MS = Number(process.env.JENDELA_JAM || 24) * 3600_000;
const JEDA_MS = Math.max(3, Number(process.env.JEDA_DETIK || 5)) * 1000;
const MAKS_PER_JAM = Math.max(1, Number(process.env.MAKS_PER_JAM || 40));
// Notifikasi pesanan baru: dikirim ke nomor ini (pisahkan koma). Kosong = ke chat "diri sendiri" nomor toko.
const NOTIF_KE = (process.env.NOTIF_KE || '').split(',').map((n) => n.replace(/\D/g, '')).filter(Boolean);
const SITUS = (process.env.SITUS || 'https://starjastip.bintangwahyu9.workers.dev').replace(/\/$/, '');
// Mode balas otomatis: tunggu pembeli selesai mengetik (beberapa pesan beruntun) sebelum Nadia membalas.
const TUNDA_OTOMATIS_MS = Math.max(3, Number(process.env.TUNDA_OTOMATIS_DETIK || 8)) * 1000;

const db = createClient(URL_DB, KUNCI, { auth: { persistSession: false } });
const log = (...a) => console.log(new Date().toLocaleTimeString('id-ID'), ...a);
const tidur = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------
// Status bot (tampil di Kantor AI → Kotak Masuk WA)
// ---------------------------------------------------------
let statusSekarang = 'mati';
async function setStatus(status, ekstra = {}) {
  statusSekarang = status;
  const { error } = await db
    .from('status_wa_bot')
    .upsert({ id: 1, status, qr: null, catatan: null, ...ekstra, diperbarui_pada: new Date().toISOString() });
  if (error) log('⚠️ Gagal menyimpan status (sudah jalankan supabase/wa-bot.sql?):', error.message);
}
setInterval(() => setStatus(statusSekarang, statusSekarang === 'qr' ? { qr: qrTerakhir } : {}), 30_000); // detak jantung

// ---------------------------------------------------------
// Pembantu
// ---------------------------------------------------------
const KETERANGAN = {
  image: 'Gambar',
  video: 'Video',
  ptt: 'Pesan suara',
  audio: 'Audio',
  document: 'Dokumen',
  sticker: 'Stiker',
  location: 'Lokasi',
  vcard: 'Kontak',
  multi_vcard: 'Kontak',
};
function isiPesan(msg) {
  if (msg.type === 'chat') return msg.body || '';
  const label = KETERANGAN[msg.type] ?? 'Pesan';
  return `[${label}]${msg.body && msg.type !== 'location' ? ' ' + msg.body : ''}`;
}
/**
 * Simpan gambar dari pembeli (mis. bukti bayar) ke Supabase Storage bucket PRIVAT 'wa-media'.
 * Hanya gambar ≤ 5 MB. Gagal menyimpan tidak menghalangi pesan tercatat.
 */
async function simpanMedia(msg, percakapanId) {
  if (msg.type !== 'image' || !msg.hasMedia) return {};
  try {
    const media = await msg.downloadMedia();
    if (!media?.data) return {};
    const buf = Buffer.from(media.data, 'base64');
    if (buf.length > 5 * 1024 * 1024) return {};
    const ext = (media.mimetype.split('/')[1] || 'jpg').split(';')[0].replace('jpeg', 'jpg');
    const path = `${percakapanId}/${msg.id.id}.${ext}`;
    const { error } = await db.storage.from('wa-media').upload(path, buf, { contentType: media.mimetype, upsert: true });
    if (error) {
      log('⚠️ Gagal menyimpan gambar (sudah jalankan supabase/bukti-bayar.sql?):', error.message);
      return {};
    }
    return { media_path: path, media_mime: media.mimetype };
  } catch (e) {
    log('⚠️ Gagal mengunduh gambar:', e.message);
    return {};
  }
}
const waktu = (msg) => new Date((msg.timestamp || Date.now() / 1000) * 1000).toISOString();
const chatPribadi = (id) => typeof id === 'string' && (id.endsWith('@c.us') || id.endsWith('@lid'));

/** Nomor & nama pembeli dari pesan (mendukung ID @lid versi WhatsApp terbaru). */
async function identitas(msg, chatId) {
  let nomor = chatId.split('@')[0];
  let nama = null;
  try {
    const k = await msg.getContact();
    if (k?.number) nomor = k.number;
    nama = k?.pushname || k?.name || null;
  } catch {
    /* abaikan */
  }
  return { nomor: nomor.replace(/\D/g, ''), nama };
}

async function percakapan(nomor, chatId, nama) {
  const { data } = await db.from('percakapan_wa').select('id,belum_dibaca,nama,wa_chat_id').eq('no_wa', nomor).maybeSingle();
  if (data) {
    if (data.wa_chat_id !== chatId) await db.from('percakapan_wa').update({ wa_chat_id: chatId }).eq('id', data.id);
    return data;
  }
  const { data: baru, error } = await db
    .from('percakapan_wa')
    .upsert({ no_wa: nomor, nama, wa_chat_id: chatId }, { onConflict: 'no_wa' })
    .select('id,belum_dibaca,nama,wa_chat_id')
    .single();
  if (error) throw new Error(`percakapan: ${error.message}`);
  return baru;
}

// Pesan yang sedang dikirim bot sendiri (agar tidak dicatat dua kali sebagai "dari HP").
const sedangDikirim = new Map(); // chatId → Set(isi)

// ---------------------------------------------------------
// Klien WhatsApp Web
// ---------------------------------------------------------
let qrTerakhir = null;
/** Pakai Chrome/Edge yang sudah terpasang (tidak perlu mengunduh Chromium). Bisa diatur lewat CHROME_PATH. */
const BROWSER = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium-browser',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find((p) => p && existsSync(p));
if (BROWSER) log('🌐 Memakai browser:', BROWSER);

const client = new Client({
  authStrategy: new LocalAuth({ dataPath: '.wwebjs_auth' }), // sesi login tersimpan di folder ini — JANGAN dibagikan
  puppeteer: { headless: true, executablePath: BROWSER, args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'] },
});

client.on('qr', async (qr) => {
  log('📱 Scan QR ini dengan WhatsApp Business di HP: Setelan → Perangkat tertaut → Tautkan perangkat');
  qrcodeTerminal.generate(qr, { small: true });
  qrTerakhir = await QRCode.toDataURL(qr, { margin: 1, width: 280 });
  await setStatus('qr', { qr: qrTerakhir });
});
client.on('authenticated', () => log('🔐 Login berhasil'));
client.on('auth_failure', (m) => {
  log('❌ Login gagal:', m);
  setStatus('terputus', { catatan: `Login gagal: ${m}` });
});
client.on('ready', async () => {
  qrTerakhir = null;
  const nomor = client.info?.wid?.user ?? null;
  log(`✅ Terhubung sebagai ${nomor}`);
  await setStatus('terhubung', { nomor });
});
client.on('disconnected', async (alasan) => {
  log('⚠️ Terputus:', alasan);
  await setStatus('terputus', { catatan: String(alasan) });
});

// Pesan masuk dari pembeli
client.on('message', async (msg) => {
  try {
    if (msg.fromMe || !chatPribadi(msg.from) || msg.isStatus) return;
    const { nomor, nama } = await identitas(msg, msg.from);
    const isi = isiPesan(msg).slice(0, 4000);
    const pada = waktu(msg);
    const p = await percakapan(nomor, msg.from, nama);
    const media = await simpanMedia(msg, p.id);
    const { error } = await db.from('pesan_wa').insert({
      percakapan_id: p.id,
      arah: 'masuk',
      wa_message_id: msg.id._serialized,
      tipe: msg.type,
      isi,
      sumber: 'bot',
      dibuat_pada: pada,
      ...media,
    });
    if (error?.code === '23505') return;
    if (error) throw new Error(error.message);
    await db
      .from('percakapan_wa')
      .update({
        nama: nama || p.nama,
        pesan_terakhir: isi.slice(0, 200),
        terakhir_pada: pada,
        terakhir_masuk_pada: pada,
        belum_dibaca: (p.belum_dibaca ?? 0) + 1,
      })
      .eq('id', p.id);
    log(`📩 ${nama || nomor}: ${isi.slice(0, 60)}`);
    jadwalkanBalasOtomatis(p.id);
  } catch (e) {
    log('⚠️ Gagal mencatat pesan masuk:', e.message);
  }
});

// ---------------------------------------------------------
// Nadia balas otomatis (jika dinyalakan di Kantor AI)
// ---------------------------------------------------------
const timerOtomatis = new Map(); // percakapan_id → timer
function jadwalkanBalasOtomatis(percakapanId) {
  clearTimeout(timerOtomatis.get(percakapanId));
  timerOtomatis.set(
    percakapanId,
    setTimeout(() => {
      timerOtomatis.delete(percakapanId);
      balasOtomatis(percakapanId).catch((e) => log('⚠️ Balas otomatis gagal:', e.message));
    }, TUNDA_OTOMATIS_MS),
  );
}
async function balasOtomatis(percakapanId) {
  const { data: setel } = await db.from('status_wa_bot').select('*').eq('id', 1).maybeSingle();
  // Fungsi tetap dipanggil bila cek bukti bayar aktif (gambar dicek Rani walau Nadia tidak membalas otomatis).
  if (!setel?.balas_otomatis && setel?.cek_bayar_otomatis === false) return;
  const res = await fetch(`${URL_DB}/functions/v1/kantor-ai`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${KUNCI}`, apikey: KUNCI, 'Content-Type': 'application/json' },
    body: JSON.stringify({ aksi: 'wa_otomatis', percakapan_id: percakapanId }),
    signal: AbortSignal.timeout(120_000),
  });
  const hasil = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(hasil.error || `HTTP ${res.status}`);
  if (hasil.bukti) log(`🧾 Rani cek bukti bayar: ${hasil.bukti === 'lunas' ? 'LUNAS, status diubah' : 'perlu dicek manual'}`);
  else if (hasil.alasan !== 'Mode balas otomatis mati')
    log(hasil.dikirim ? '🤖 Nadia membalas otomatis (masuk antrean)' : `🤖 Nadia tidak membalas otomatis: ${hasil.alasan}`);
  if (hasil.dikirim) prosesAntrean(); // kirim sekarang, tanpa menunggu putaran antrean berikutnya
  if (hasil.notif) await kirimNotifPemilik(hasil.notif);
}

// ---------------------------------------------------------
// Notifikasi pesanan baru ke WhatsApp pemilik (bukan ke pembeli)
// ---------------------------------------------------------
const notifTerkirim = new Set(); // isi notifikasi yang baru dikirim (agar tidak tercatat di Kotak Masuk)
let pesananTerakhir = new Date().toISOString(); // hanya pesanan yang masuk setelah bot menyala
const rp = (n) => 'Rp' + Number(n || 0).toLocaleString('id-ID');

/** Kirim notifikasi internal ke NOTIF_KE (atau chat ke diri sendiri). */
async function kirimNotifPemilik(teks) {
  if (statusSekarang !== 'terhubung') return;
  const tujuan = NOTIF_KE.length ? NOTIF_KE.map((n) => `${n}@c.us`) : [client.info.wid._serialized];
  for (const t of tujuan) {
    try {
      notifTerkirim.add(teks);
      setTimeout(() => notifTerkirim.delete(teks), 60_000);
      await client.sendMessage(t, teks);
    } catch (e) {
      log('⚠️ Notifikasi ke pemilik gagal:', e.message);
    }
  }
}

async function cekPesananBaru() {
  if (berhenti || statusSekarang !== 'terhubung') return;
  const { data, error } = await db
    .from('pesanan')
    .select('id,kode,total,diskon,kode_referal,dibuat_pada,pemesan(nama,kota),item_pesanan(nama_produk,qty)')
    .gt('dibuat_pada', pesananTerakhir)
    .order('dibuat_pada')
    .limit(10);
  if (error) return log('⚠️ Cek pesanan baru gagal:', error.message);
  for (const p of data ?? []) {
    pesananTerakhir = p.dibuat_pada;
    const item = (p.item_pesanan ?? []).map((i) => `• ${i.nama_produk} ×${i.qty}`).join('\n');
    const teks = [
      `🛒 *Pesanan baru ${p.kode}*`,
      `${p.pemesan?.nama ?? '-'} · ${p.pemesan?.kota ?? '-'}`,
      item,
      `Total: *${rp(p.total)}*${p.kode_referal ? ` (kode ${p.kode_referal}, diskon ${rp(p.diskon)})` : ''}`,
      'Status: menunggu pembayaran',
      `${SITUS}/admin/pesanan/${p.id}`,
    ].join('\n');
    await kirimNotifPemilik(teks);
    log(`🔔 Notifikasi pesanan ${p.kode} terkirim`);
  }
}
setInterval(() => cekPesananBaru().catch((e) => log('⚠️', e.message)), 30_000);

// ---------------------------------------------------------
// Rani: kabari pembeli "pembayaran terkonfirmasi" saat status pesanan jadi "Sudah dibayar"
// (dikonfirmasi admin/kasir di website). Yang dilunaskan Rani otomatis sudah dikabari sendiri.
// Hanya ke pembeli yang chat toko dalam 24 jam terakhir (bot tidak memulai percakapan).
// ---------------------------------------------------------
const normNo = (v) => {
  const d = String(v ?? '').replace(/\D/g, '');
  return d.startsWith('0') ? `62${d.slice(1)}` : d;
};

async function cariPercakapanPesanan(p) {
  // 1) chat yang menyebut kode pesanan (pesan konfirmasi dari website memuat kode)
  const { data: sebut } = await db
    .from('pesan_wa')
    .select('percakapan_id')
    .eq('arah', 'masuk')
    .ilike('isi', `%${p.kode}%`)
    .order('dibuat_pada', { ascending: false })
    .limit(1);
  if (sebut?.[0]) return sebut[0].percakapan_id;
  // 2) chat dari nomor WA pemesan
  const { data: pc } = await db.from('percakapan_wa').select('id').eq('no_wa', normNo(p.pemesan?.no_wa)).maybeSingle();
  return pc?.id ?? null;
}

async function kabariPembayaran() {
  if (berhenti || statusSekarang !== 'terhubung') return;
  const { data, error } = await db
    .from('pesanan')
    .select('id,kode,total,pemesan(nama,no_wa)')
    .eq('status', 'dibayar')
    .is('wa_lunas_dikirim_pada', null)
    .gte('dikonfirmasi_pada', new Date(Date.now() - 2 * 864e5).toISOString())
    .limit(10);
  if (error) {
    if (!/wa_lunas_dikirim_pada/.test(error.message)) log('⚠️ Cek konfirmasi bayar gagal:', error.message);
    return; // kolom belum ada → jalankan supabase/bukti-bayar.sql
  }
  for (const p of data ?? []) {
    // Klaim dulu agar tidak terkirim dua kali.
    const { data: klaim } = await db
      .from('pesanan')
      .update({ wa_lunas_dikirim_pada: new Date().toISOString() })
      .eq('id', p.id)
      .is('wa_lunas_dikirim_pada', null)
      .select('id');
    if (!klaim?.length) continue;
    const percakapanId = await cariPercakapanPesanan(p);
    const { data: pc } = percakapanId
      ? await db.from('percakapan_wa').select('id,terakhir_masuk_pada').eq('id', percakapanId).maybeSingle()
      : { data: null };
    const masuk = pc?.terakhir_masuk_pada ? new Date(pc.terakhir_masuk_pada).getTime() : 0;
    if (!pc || Date.now() - masuk > JENDELA_MS) {
      log(`ℹ️ ${p.kode} lunas, tapi pembeli belum chat dalam 24 jam — kabari manual dari HP.`);
      continue;
    }
    const nama = String(p.pemesan?.nama ?? '').trim().split(/\s+/)[0];
    const isi = [
      `Halo Kak${nama ? ` ${nama}` : ''} 🙏`,
      `Pembayaran untuk pesanan *${p.kode}* sebesar *${rp(p.total)}* sudah kami konfirmasi ✅ Status pesanan sekarang *Sudah dibayar*.`,
      '',
      `Barang akan kami belikan langsung di UAE. Status pesanan bisa dicek kapan saja di ${SITUS}/cek-pesanan 😊`,
      'Terima kasih sudah belanja di STARJASTIP!',
    ].join('\n');
    const sekarang = new Date().toISOString();
    const { error: e2 } = await db
      .from('pesan_wa')
      .insert({ percakapan_id: pc.id, arah: 'keluar', isi, status: 'antri', sumber: 'template', dibuat_pada: sekarang });
    if (e2) {
      log('⚠️ Gagal mengantrekan kabar lunas:', e2.message);
      continue;
    }
    await db.from('percakapan_wa').update({ pesan_terakhir: isi.slice(0, 200), terakhir_pada: sekarang }).eq('id', pc.id);
    await db.from('log_kantor_ai').insert({ karyawan: 'Rani', pesan: `Mengabari pembeli ${p.kode}: pembayaran terkonfirmasi (WA)` });
    log(`✅ Kabar lunas ${p.kode} masuk antrean`);
    prosesAntrean();
  }
}
setInterval(() => kabariPembayaran().catch((e) => log('⚠️', e.message)), 20_000);

// ---------------------------------------------------------
// Rani: pengingat bayar OTOMATIS (tanpa persetujuan admin) untuk pesanan "menunggu pembayaran":
//   5 menit → info pembayaran, 3 jam → pengingat ramah, 24 jam → pengingat ke-2,
//   48 jam → konfirmasi terakhir (12 jam kemudian admin meninjau pembatalan di Kantor AI).
// Hanya tahap terbaru yang dikirim (tidak menumpuk), tiap tahap sekali (tabel pengingat_pesanan).
// Dilewati jika pembeli sudah mengirim bukti bayar yang sedang dicek manual.
// ---------------------------------------------------------
const MENIT = 60_000;
const TAHAP_BAYAR = [
  { jenis: 'bayar_akhir', mulai: 48 * 60 * MENIT },
  { jenis: 'bayar_2', mulai: 24 * 60 * MENIT },
  { jenis: 'bayar_1', mulai: 3 * 60 * MENIT },
  { jenis: 'bayar_0', mulai: 5 * MENIT },
];
const PENGINGAT_AKTIF = process.env.PENGINGAT_OTOMATIS !== 'mati';

function teksPengingat(jenis, p) {
  const nama = String(p.pemesan?.nama ?? '').trim().split(/\s+/)[0];
  const sapa = `Halo Kak${nama ? ` ${nama}` : ''}`;
  const total = rp(p.total);
  switch (jenis) {
    case 'bayar_0':
      return `${sapa} 👋 Terima kasih sudah pesan di STARJASTIP!\n\nPesanan *${p.kode}* totalnya *${total}*. Pembayaran lewat QRIS (bisa dari semua m-banking & e-wallet):\n${SITUS}/qris.png\n\nSetelah bayar, kirim foto/screenshot bukti bayar di chat ini ya — langsung kami cek 🙏`;
    case 'bayar_1':
      return `${sapa} 😊 Pesanan *${p.kode}* (total ${total}) masih menunggu pembayaran.\n\nQRIS: ${SITUS}/qris.png\nSetelah bayar, mohon kirim bukti transfer di sini ya 🙏`;
    case 'bayar_2':
      return `${sapa}, kami ingatkan lagi ya 😊\n\nPesanan *${p.kode}* (total ${total}) belum kami terima pembayarannya. Kalau ada kendala atau mau ubah pesanan, kabari kami saja ya Kak.\n\nQRIS: ${SITUS}/qris.png`;
    case 'bayar_akhir':
      return `${sapa}, pesanan *${p.kode}* (total ${total}) sudah lewat 2×24 jam belum dibayar.\n\nSesuai ketentuan, pesanan akan kami batalkan jika belum ada pembayaran dalam 12 jam ke depan. Kalau Kakak masih berminat, silakan bayar atau balas chat ini ya 🙏`;
  }
  return null;
}

/** Percakapan untuk pesanan; jika pembeli belum pernah chat, dibuat dari nomor WA di pesanan. */
async function percakapanUntukPesanan(p) {
  const ada = await cariPercakapanPesanan(p);
  if (ada) return ada;
  const no = normNo(p.pemesan?.no_wa);
  if (!no) return null;
  const { data, error } = await db
    .from('percakapan_wa')
    .upsert({ no_wa: no, nama: p.pemesan?.nama ?? null }, { onConflict: 'no_wa' })
    .select('id')
    .single();
  if (error) {
    log('⚠️ Gagal membuat percakapan pengingat:', error.message);
    return null;
  }
  return data.id;
}

async function kirimPengingatBayar() {
  if (!PENGINGAT_AKTIF || berhenti || statusSekarang !== 'terhubung') return;
  const sekarang = Date.now();
  const { data: daftarPesanan, error } = await db
    .from('pesanan')
    .select('id,kode,total,dibuat_pada,bukti_bayar_path,pemesan(nama,no_wa)')
    .eq('status', 'menunggu_pembayaran')
    .gte('dibuat_pada', new Date(sekarang - 72 * 60 * MENIT).toISOString())
    .lte('dibuat_pada', new Date(sekarang - 5 * MENIT).toISOString())
    .order('dibuat_pada')
    .limit(50);
  if (error) return log('⚠️ Cek pengingat bayar gagal:', error.message);
  if (!daftarPesanan?.length) return;
  const { data: catatan } = await db
    .from('pengingat_pesanan')
    .select('pesanan_id,jenis')
    .in('pesanan_id', daftarPesanan.map((p) => p.id));
  const sudah = new Set((catatan ?? []).map((c) => `${c.pesanan_id}|${c.jenis}`));

  for (const p of daftarPesanan) {
    if (p.bukti_bayar_path) continue; // bukti sudah masuk, sedang dicek admin — jangan ditagih
    const umur = sekarang - new Date(p.dibuat_pada).getTime();
    const tahap = TAHAP_BAYAR.find((t) => umur >= t.mulai);
    if (!tahap || sudah.has(`${p.id}|${tahap.jenis}`)) continue;
    // Tahap lebih lanjut yang sudah terkirim (mis. dicatat manual) → jangan mundur.
    const urutan = TAHAP_BAYAR.map((t) => t.jenis);
    if (urutan.slice(0, urutan.indexOf(tahap.jenis)).some((j) => sudah.has(`${p.id}|${j}`))) continue;

    const isi = teksPengingat(tahap.jenis, p);
    const percakapanId = await percakapanUntukPesanan(p);
    if (!isi || !percakapanId) {
      log(`ℹ️ ${p.kode}: nomor WA pembeli tidak ada — pengingat dilewati.`);
      continue;
    }
    // Catat dulu (cegah terkirim dua kali), baru antrekan.
    const { error: e1 } = await db.from('pengingat_pesanan').insert({ pesanan_id: p.id, jenis: tahap.jenis });
    if (e1) {
      log('⚠️ Gagal mencatat pengingat:', e1.message);
      continue;
    }
    const waktuKini = new Date().toISOString();
    const { error: e2 } = await db
      .from('pesan_wa')
      .insert({ percakapan_id: percakapanId, arah: 'keluar', isi, status: 'antri', sumber: 'pengingat', dibuat_pada: waktuKini });
    if (e2) {
      log('⚠️ Gagal mengantrekan pengingat:', e2.message);
      await db.from('pengingat_pesanan').delete().eq('pesanan_id', p.id).eq('jenis', tahap.jenis);
      continue;
    }
    await db.from('percakapan_wa').update({ pesan_terakhir: isi.slice(0, 200), terakhir_pada: waktuKini }).eq('id', percakapanId);
    await db.from('log_kantor_ai').insert({ karyawan: 'Rani', pesan: `Pengingat bayar otomatis (${tahap.jenis}) ke ${p.kode}` });
    log(`⏰ Pengingat ${tahap.jenis} ${p.kode} masuk antrean`);
  }
  prosesAntrean();
}
setInterval(() => kirimPengingatBayar().catch((e) => log('⚠️', e.message)), 60_000);

// Pesan yang Anda kirim dari HP (atau WhatsApp Web lain)
client.on('message_create', async (msg) => {
  try {
    if (!msg.fromMe || !chatPribadi(msg.to)) return;
    if (msg.to === client.info?.wid?._serialized || notifTerkirim.has(msg.body)) return; // notifikasi internal, bukan chat pembeli
    const antre = sedangDikirim.get(msg.to);
    if (antre?.has(msg.body)) return; // dikirim bot sendiri — dicatat oleh pemroses antrean
    const { nomor } = await identitas(msg, msg.to);
    const p = await percakapan(nomor, msg.to, null);
    const isi = isiPesan(msg).slice(0, 4000);
    const { error } = await db.from('pesan_wa').insert({
      percakapan_id: p.id,
      arah: 'keluar',
      wa_message_id: msg.id._serialized,
      tipe: msg.type,
      isi,
      status: 'terkirim',
      sumber: 'aplikasi',
      dibuat_pada: waktu(msg),
    });
    if (error?.code === '23505') return;
    if (error) throw new Error(error.message);
    await db
      .from('percakapan_wa')
      .update({ pesan_terakhir: isi.slice(0, 200), terakhir_pada: waktu(msg), belum_dibaca: 0, draf: null, draf_untuk: null })
      .eq('id', p.id);
  } catch (e) {
    log('⚠️ Gagal mencatat pesan dari HP:', e.message);
  }
});

// Centang: 1 terkirim, 2 diterima, 3/4 dibaca
const ACK = { 1: 'terkirim', 2: 'diterima', 3: 'dibaca', 4: 'dibaca' };
const PERINGKAT = { antri: 0, mengirim: 0, terkirim: 1, diterima: 2, dibaca: 3 };
client.on('message_ack', async (msg, ack) => {
  const status = ACK[ack];
  if (!status || !msg.fromMe) return;
  const { data } = await db.from('pesan_wa').select('id,status').eq('wa_message_id', msg.id._serialized).maybeSingle();
  if (!data || (PERINGKAT[status] ?? 0) <= (PERINGKAT[data.status] ?? 0)) return;
  await db.from('pesan_wa').update({ status }).eq('id', data.id);
});

// ---------------------------------------------------------
// Antrean balasan dari Kantor AI (dikirim satu per satu, dengan jeda)
// ---------------------------------------------------------
const riwayatKirim = []; // waktu kirim, untuk batas per jam
let sibuk = false;

async function prosesAntrean() {
  if (sibuk || berhenti || statusSekarang !== 'terhubung') return;
  sibuk = true;
  try {
    const { data: antre } = await db.from('pesan_wa').select('id,percakapan_id,isi,sumber').eq('status', 'antri').order('dibuat_pada').limit(5);
    for (const m of antre ?? []) {
      // Klaim pesan (cegah terkirim dua kali)
      const { data: klaim } = await db.from('pesan_wa').update({ status: 'mengirim' }).eq('id', m.id).eq('status', 'antri').select('id');
      if (!klaim?.length) continue;
      const gagal = (error) => db.from('pesan_wa').update({ status: 'gagal', error }).eq('id', m.id);

      const { data: pc } = await db.from('percakapan_wa').select('no_wa,wa_chat_id,terakhir_masuk_pada').eq('id', m.percakapan_id).single();
      // Pengaman: hanya membalas pembeli yang baru saja chat — bot tidak memulai percakapan.
      const masuk = pc?.terakhir_masuk_pada ? new Date(pc.terakhir_masuk_pada).getTime() : 0;
      // Pengingat bayar boleh ke pembeli yang punya pesanan aktif walau belum chat 24 jam terakhir.
      if (m.sumber !== 'pengingat' && Date.now() - masuk > JENDELA_MS) {
        await gagal(`Tidak dikirim: pembeli belum chat dalam ${JENDELA_MS / 3600_000} jam terakhir (pengaman anti-blokir).`);
        continue;
      }
      const satuJam = Date.now() - 3600_000;
      while (riwayatKirim.length && riwayatKirim[0] < satuJam) riwayatKirim.shift();
      if (riwayatKirim.length >= MAKS_PER_JAM) {
        await db.from('pesan_wa').update({ status: 'antri' }).eq('id', m.id); // coba lagi nanti
        log('⏸ Batas pesan per jam tercapai, antrean ditunda.');
        break;
      }

      try {
        const chatId = pc.wa_chat_id || (await client.getNumberId(pc.no_wa))?._serialized;
        if (!chatId) throw new Error('Nomor tidak terdaftar di WhatsApp');
        // Seperti manusia: tampilkan "mengetik..." lalu jeda acak
        const chat = await client.getChatById(chatId);
        await chat.sendSeen().catch(() => {});
        await chat.sendStateTyping().catch(() => {});
        await tidur(800 + Math.min(2500, m.isi.length * 15) + Math.random() * 700);
        if (!sedangDikirim.has(chatId)) sedangDikirim.set(chatId, new Set());
        sedangDikirim.get(chatId).add(m.isi);
        const terkirim = await client.sendMessage(chatId, m.isi);
        setTimeout(() => sedangDikirim.get(chatId)?.delete(m.isi), 30_000);
        riwayatKirim.push(Date.now());
        await db.from('pesan_wa').update({ status: 'terkirim', wa_message_id: terkirim.id._serialized, error: null }).eq('id', m.id);
        log(`📤 Terkirim ke ${pc.no_wa}`);
      } catch (e) {
        await gagal(String(e.message || e).slice(0, 300));
        log('❌ Gagal kirim:', e.message);
        if (m.sumber === 'pengingat') kirimNotifPemilik(`⚠️ Pengingat bayar ke ${pc?.no_wa ?? '-'} gagal terkirim: ${e.message}`);
      }
      await tidur(JEDA_MS + Math.random() * 2000);
    }
  } finally {
    sibuk = false;
  }
}
setInterval(prosesAntrean, 3000);

// ---------------------------------------------------------
// Berhenti dengan rapi (Ctrl+C di komputer, atau systemctl stop/restart di VPS).
let berhenti = false;
async function matikan() {
  if (berhenti) return;
  berhenti = true;
  log('Menutup bot...');
  const paksa = setTimeout(() => process.exit(0), 15_000); // jangan menggantung
  await setStatus('mati').catch(() => {});
  await client.destroy().catch(() => {});
  clearTimeout(paksa);
  process.exit(0);
}
process.on('SIGINT', matikan);
process.on('SIGTERM', matikan);

log('🚀 Menyalakan WhatsApp Web...');
await setStatus('mati', { catatan: 'Menyalakan...' });
client.initialize();
