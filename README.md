# ⭐ STARJASTIP — Jastip Oleh-Oleh Khas UAE

Website pre-order jasa titip oleh-oleh dari Uni Emirat Arab. Dibangun dengan Vite + React + TypeScript + Tailwind CSS, database & login admin memakai Supabase, hosting di Cloudflare Pages / Netlify.

## Fitur

**Publik:** Beranda (hitung mundur PO), Katalog (filter & cari), Keranjang (tersimpan di browser), Checkout, Halaman pesanan berhasil + konfirmasi WhatsApp, Cek status pesanan, Syarat & Ketentuan.

**Admin (`/admin`):** Login, daftar pesanan (cari, filter, ringkasan omzet per status, total berat bagasi), detail & ubah status, catatan admin, chat WA pembeli, export CSV, rekap belanja (daftar belanja di toko UAE), CRUD produk lengkap dengan upload foto.

**Keamanan:** Harga **selalu dihitung ulang di database** (fungsi `buat_pesanan`); browser hanya mengirim id produk & jumlah. Data pemesan tidak bisa dibaca publik (Row Level Security).

---

## 1. Menjalankan di komputer sendiri

Butuh **Node.js 18+** (unduh LTS di https://nodejs.org).

```bash
npm install
cp .env.example .env    # Windows: copy .env.example .env  → lalu isi nilainya
npm run dev             # buka http://localhost:5173
npm test                # tes rumus harga
npm run build           # cek sebelum deploy (hasil di folder dist/)
```

Tanpa `.env`, website tetap terbuka tapi menampilkan peringatan "Database belum terhubung".

## 2. Setup Supabase (database + login admin + foto)

1. Daftar di **supabase.com** → **New Project** → region **Singapore**.
2. **SQL Editor** → tempel seluruh isi `supabase/schema.sql` → **Run**.
   File ini sudah membuat tabel, RLS, fungsi, trigger, **bucket Storage `produk`** dan policy fotonya.
3. **SQL Editor** → tempel `supabase/seed.sql` → **Run** (23 produk contoh).
4. **Project Settings → API** → salin *Project URL* dan *anon public key* ke `.env`:
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
   ```
   ⚠️ Jangan pernah memakai `service_role` key di website.
5. **Authentication → Users → Add user** → buat akun admin (email + password, centang *Auto Confirm*).
6. **Authentication → Sign In / Providers** → matikan **Allow new users to sign up**. (Penting! Semua user yang login dianggap admin.)
7. Cek **Storage**: bucket `produk` sudah ada dan bertanda *Public*. Jika langkah 2 gagal di bagian storage, buat manual (New bucket → `produk` → Public) lalu jalankan 4 policy `storage.objects` yang ada di akhir `schema.sql`.

> ⚠️ Proyek Supabase gratis di-pause jika tidak ada aktivitas 7 hari. Buka dashboard dan klik **Restore** bila perlu.

## 3. Deploy ke Cloudflare Pages (rekomendasi, boleh komersial)

1. Upload proyek ke GitHub (repo boleh private). File `.env` **tidak** ikut ter-upload (sudah di `.gitignore`).
2. **dash.cloudflare.com** → Workers & Pages → Create → Pages → Connect to Git → pilih repo.
3. Build settings: Framework **Vite**, build command `npm run build`, output `dist`.
4. **Environment variables**: `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`.
5. Deploy → tayang di `nama-proyek.pages.dev`. Setiap `git push` otomatis memperbarui website.

File `wrangler.jsonc` (opsi `not_found_handling: "single-page-application"`) sudah disiapkan agar link seperti `/katalog` tidak 404 saat di-refresh di Cloudflare Workers.
Jika pindah ke Netlify, buat file `public/_redirects` berisi `/* /index.html 200` (jangan dipakai di Cloudflare Workers — dianggap infinite loop).

**Alternatif Netlify:** build `npm run build`, publish `dist`, isi env yang sama.
Hindari Vercel Hobby & GitHub Pages (tidak untuk usaha jual-beli).

## 4. Mengubah pengaturan

| Yang diubah | Di mana |
|---|---|
| Kurs, fee jastip, pembulatan, biaya admin | `src/config/pricing.ts` **dan** tabel `pengaturan` di Supabase (harus sama!) — halaman admin menampilkan peringatan jika berbeda |
| Nomor WA admin, info QRIS, tanggal tutup PO (tampilan) | `src/config/toko.ts` |
| Gambar QRIS pembayaran | `public/qris.png` |
| Tanggal tutup PO (yang benar-benar menolak pesanan) | tabel `batch` di Supabase |
| Teks Syarat & Ketentuan | `src/pages/Syarat.tsx` |
| Produk, harga AED, stok, foto | Halaman `/admin/produk` |

**Batch PO baru:** tambah baris di tabel `batch` (nonaktifkan batch lama: `aktif = false`), lalu ubah `PO_TUTUP` & `PO_TUTUP_TEKS` di `src/config/toko.ts`.

## 5. Checklist sebelum go-live

- [ ] Kurs 5.008,44 sama di `pricing.ts` dan tabel `pengaturan`
- [ ] Cek ulang harga AED semua produk & unggah foto sendiri
- [ ] Isi nomor WA admin & rekening di `src/config/toko.ts`
- [ ] Edit halaman Syarat & Ketentuan
- [ ] Matikan sign-up publik di Supabase Auth
- [ ] Coba 1 pesanan dari HP sampai muncul di halaman admin

## Struktur

```
supabase/schema.sql   tabel, RLS, fungsi buat_pesanan / cek_status_pesanan / ringkasan_pesanan, trigger, storage
supabase/seed.sql     produk contoh
src/config/           pricing.ts (harga), toko.ts (data toko)
src/lib/harga.ts      rumus harga (+ harga.test.ts)
src/context/          keranjang, login admin, toast
src/pages/            halaman publik
src/pages/admin/      halaman admin
```

## Catatan perilaku

- Stok berkurang saat pesanan dibuat, dan **dikembalikan otomatis** jika admin mengubah status menjadi *Dibatalkan*.
- Pesanan menyimpan snapshot harga (AED, kurs, fee, harga jual) — mengubah kurs/harga tidak mengubah pesanan lama.
- Halaman "Pesanan Berhasil" menampilkan detail hanya untuk pesanan < 1 jam atau di tab browser yang sama yang membuat pesanan. Setelah itu pembeli memakai halaman Cek Pesanan.

## Fitur Keamanan & Staf (jalankan berurutan di SQL Editor Supabase)

| Urutan | File | Fungsi |
|---|---|---|
| 1 | `supabase/schema.sql` + `supabase/seed.sql` | Tabel, fungsi harga, produk awal |
| 2 | `supabase/mfa-wajib.sql` | Wajib Google Authenticator (hanya untuk database lama; schema.sql terbaru sudah berisi ini) |
| 3 | `supabase/staf-kasir.sql` | Peran **admin** & **kasir**, catat siapa yang konfirmasi pembayaran |
| 4 | `supabase/referal.sql` | Kode referal (DISKONOBI, DISKONGITAN), komisi, dan **fee jastip baru 25% / min Rp30.000** |
| 5 | `supabase/wa-otomatis.sql` | (Opsional) WA otomatis via WhatsApp Cloud API |

**Kode referal:** menu **Referal & Komisi** di admin. Link referal berbentuk `https://domain-anda/?ref=DISKONOBI` — kode otomatis terpasang di checkout. Diskon & komisi dihitung di database. Hubungkan kode ke akun kasir (tombol *Ubah*) agar kasir bisa melihat komisinya sendiri.

**Edge Functions** (Supabase → Edge Functions → Deploy a new function → Via Editor, matikan "Verify JWT"):
- `kelola-staf` ← isi `supabase/functions/kelola-staf/index.ts` (wajib untuk menu **Staf**)
- `kirim-wa` ← isi `supabase/functions/kirim-wa/index.ts` (opsional, WA otomatis)

**Peran:** Admin = akses penuh. Kasir = hanya menu Pesanan: lihat detail, ubah status, konfirmasi pembayaran, cetak/kirim invoice.

## 🤖 Kantor AI (Tahap 1–3) — konten IG, riset, CS chat, pesanan, laporan

Menu **Admin → Kantor AI** (khusus admin). Karyawan AI:

| Nama | Peran | Tugas |
|---|---|---|
| Bima | Manajer Konten | Menyusun rencana konten & memeriksa hasil akhir (termasuk cek harga otomatis) |
| Sekar | Penulis Naskah | Naskah story, caption, hashtag |
| Arka | Desainer | Tata letak story 1080×1920 (dirender website, bisa diunduh PNG) |
| Laras | Admin Sosmed | Jadwal tayang, stiker link, checklist posting, template balasan DM |
| Nadia | Customer Service | Draf balasan chat pembeli (WA/DM) dari data katalog & pesanan — Anda yang mengirim |
| Dimas | Analis | Laporan penjualan + saran tindakan; angka dihitung dari database, AI hanya menafsirkan |
| Putri | Riset Tren | Momen kalender 45 hari + data penjualan → ide konten (AI tanpa internet) |
| Rani | Admin Pesanan | Pengingat bayar & kabar status via WA — **tanpa AI**, tidak memakai kuota |

Nama bisa diganti di `src/config/kantorAi.ts` **dan** `supabase/functions/kantor-ai/index.ts`.

**Setup (sekali):**
1. SQL Editor → jalankan `supabase/kantor-ai.sql`.
2. Daftar di **openrouter.ai** → **Keys** → *Create Key* (gratis, tanpa kartu kredit).
3. Supabase → Edge Functions → **Secrets** → tambah `OPENROUTER_API_KEY` = kunci tadi. (Jangan pernah taruh kunci ini di kode/website.)
   Opsional: `OPENROUTER_MODEL` = model yang dicoba pertama; `OPENROUTER_MODEL_CADANGAN` = model **berbayar** yang dipakai hanya jika kuota gratis harian habis.
4. Edge Functions → Deploy a new function → Via Editor → nama `kantor-ai` → isi file `index.ts` dengan `supabase/functions/kantor-ai/index.ts` → Deploy → matikan **Verify JWT**.

Jika muncul error soal *data policy / privacy*: buka **openrouter.ai/settings/privacy** lalu izinkan model gratis.

**Alur:** Rapat dengan Bima → rencana N hari → *Kerjakan semua* (Sekar → Arka → Laras → Bima) → Anda **Setujui** atau **Minta Revisi** → unduh PNG + salin caption → unggah ke IG (pasang stiker link) → **Tandai Sudah Diposting**. AI tidak pernah mengunggah sendiri.

AI lewat **OpenRouter model gratis**: Rp0. **Rotasi model otomatis**: daftar model gratis diambil dari OpenRouter tiap jam; model yang kena limit/error/jawabannya rusak diistirahatkan sementara (tabel `status_model_ai`) dan pekerjaan pindah ke model berikutnya. Statusnya terlihat di panel **Status Model AI**. Kuota harian gratis berlaku per akun (semua model gratis) dan direset 07:00 WIB. 1 konten = 4 panggilan AI; rencana = 1 panggilan.

**Tahap 2 (tab di halaman Kantor AI):**
- **CS Chat (Nadia):** tempel pesan pembeli (+ kode pesanan jika ada) → draf balasan → edit → salin → kirim manual. Nomor HP & email disamarkan sebelum dikirim ke AI; Nadia hanya melihat status, item & total pesanan (tanpa nama/alamat). Harga di balasan dicek otomatis; refund/komplain/nego selalu ditandai *perlu dicek admin*.
- **Laporan (Dimas):** pilih periode → omzet, pesanan lunas, perkiraan laba kotor jasa, pesanan belum dibayar, produk terlaris, referal, stok menipis, dibandingkan periode sebelumnya → saran tindakan → tombol **Kirim ke Bima** mengisi arahan rapat konten.
- Setelah update: jalankan ulang `supabase/kantor-ai.sql` (aman diulang) dan deploy ulang fungsi `kantor-ai`.

**Tahap 3:**
- **Riset Tren (Putri):** kalender momen (12.12, Natal, gajian, Ramadan, tutup PO, dll. — tanggal hari besar Islam perkiraan, ada di `MOMEN_TETAP` di fungsi `kantor-ai`) + penjualan 30 hari + catatan tren dari Anda → momen & ide konten → **Kirim ke Bima**. Model AI tidak membuka internet.
- **Admin Pesanan (Rani):** pengingat bayar **dikirim otomatis oleh bot WA** (5 menit info bayar, 3 jam, 24 jam, 48 jam → konfirmasi terakhir → tinjau pembatalan 12 jam kemudian; matikan dengan `PENGINGAT_OTOMATIS=mati` di `wa-bot/.env`); daftar WA manual hari ini, kabar *dibelikan*/*dikirim*, minta ulasan (≤14 hari setelah selesai). Klik **Kirim via WhatsApp** membuka WA dengan pesan siap kirim & mencatatnya (tabel `pengingat_pesanan`). Aturan di `src/lib/pengingat.ts`. Data pembeli tidak dikirim ke AI.

## 📥 WhatsApp resmi — Kotak Masuk + draf Nadia (Tahap 1 integrasi)

Pakai **WhatsApp Business Platform (Cloud API) resmi Meta**. Jangan pakai bot WhatsApp Web tidak resmi (whatsapp-web.js, "WA gateway" murah, dll.): melanggar aturan WhatsApp dan nomor bisa diblokir permanen.

**Alur:** pembeli chat → `wa-webhook` menyimpan pesan → tab **Kantor AI → 📥 Kotak Masuk WA** (realtime) → Nadia otomatis membuat draf saat chat dibuka → Anda edit → **Kirim via WhatsApp**. Balasan dari aplikasi WA Business di HP juga tercatat (fitur *coexistence*). AI tidak pernah mengirim sendiri.

**Aturan 24 jam WhatsApp:** pesan bebas hanya boleh dalam 24 jam sejak pesan terakhir pembeli (gratis). Di luar itu hanya pesan *template* yang disetujui Meta (berbayar per pesan).

### Setup (sekali)
1. **SQL Editor** → jalankan `supabase/wa-inbox.sql`.
2. **Meta Business**: buka business.facebook.com → buat *Business portfolio* (lengkapi verifikasi bisnis bila diminta).
3. **Aplikasi Meta**: developers.facebook.com → *My Apps* → *Create App* → jenis **Business** → tambahkan produk **WhatsApp**.
4. **Sambungkan nomor**: WhatsApp → *API Setup / Getting started* → *Add phone number*. Jika tersedia, pilih opsi menyambungkan **WhatsApp Business app yang sudah ada** (coexistence) dan ikuti langkah scan QR dari aplikasi WA Business di HP. Jika opsi itu tidak muncul untuk nomor Anda, coexistence biasanya hanya tersedia lewat mitra resmi Meta (BSP) — atau gunakan nomor kedua khusus API.
5. **Token permanen**: Business Settings → *Users → System users* → tambah system user (Admin) → *Assign assets* (aplikasi + WhatsApp account) → *Generate token* dengan izin `whatsapp_business_messaging` dan `whatsapp_business_management`.
6. **Supabase → Edge Functions → Secrets** (JANGAN taruh di kode / chat):
   - `WA_TOKEN` = token permanen langkah 5
   - `WA_PHONE_NUMBER_ID` = *Phone number ID* (halaman API Setup)
   - `WA_APP_SECRET` = App settings → Basic → *App secret*
   - `WA_VERIFY_TOKEN` = teks acak buatan Anda (mis. 30 karakter acak)
7. **Deploy Edge Function** `wa-webhook` (isi `supabase/functions/wa-webhook/index.ts`), **Verify JWT dimatikan**. Deploy ulang `kantor-ai` (ada aksi `wa_draf` & `wa_kirim`) dan `kirim-wa`.
8. **Webhook di Meta**: WhatsApp → *Configuration* → Callback URL `https://<project>.supabase.co/functions/v1/wa-webhook`, Verify token = `WA_VERIFY_TOKEN` → *Verify and save* → *Manage* → subscribe **messages** (dan **smb_message_echoes** jika ada, untuk mencatat balasan dari HP).
9. **Mode Live**: App settings → Basic → isi *Privacy Policy URL* = `https://<website>/privasi` → ubah aplikasi ke **Live**.
10. Kirim chat ke nomor toko dari HP lain → harus muncul di Kotak Masuk WA dalam beberapa detik.

Tanda tangan `X-Hub-Signature-256` diverifikasi dengan `WA_APP_SECRET`, jadi orang lain tidak bisa memalsukan pesan masuk.

## 🤖 Alternatif: Bot WhatsApp (whatsapp-web.js) — jalur TIDAK resmi

Dipakai jika verifikasi Meta belum bisa. Kotak Masuk WA di Kantor AI tetap sama; bedanya pesan dikirim/diterima oleh program di komputer Anda yang masuk sebagai **perangkat tertaut** (seperti WhatsApp Web). Aplikasi WA Business di HP tetap bisa dipakai.

> ⚠️ **Risiko:** whatsapp-web.js bukan API resmi dan melanggar ketentuan WhatsApp. Nomor bisa **diblokir permanen**. Sebaiknya pakai nomor cadangan. Bot ini dibatasi agar menyerupai admin manusia: tidak pernah memulai chat / broadcast, hanya membalas pembeli yang chat dalam 24 jam terakhir, setiap balasan lewat klik "Kirim" Anda (kecuali mode balas otomatis dinyalakan), ada status "mengetik", jeda acak, dan batas pesan per jam. Jangan memakai bot untuk kirim massal.

### Setup
1. SQL Editor → jalankan `supabase/wa-inbox.sql`, lalu `supabase/wa-bot.sql`.
2. Deploy ulang Edge Function `kantor-ai`. Tanpa Secret `WA_TOKEN`, tombol **Kirim** otomatis memakai antrean bot (bisa dipaksa dengan Secret `WA_JALUR=webjs`).
3. Di komputer (butuh Node.js ≥ 18 dan Google Chrome atau Microsoft Edge):
   ```bash
   cd wa-bot
   npm install
   copy .env.example .env      # Windows (Mac/Linux: cp .env.example .env)
   ```
   Isi `wa-bot/.env`: `SUPABASE_URL` dan `SUPABASE_SERVICE_ROLE_KEY` (Supabase → Project Settings → API → *service_role / secret key*). Kunci ini **hanya** untuk bot di komputer Anda — jangan taruh di website, jangan dibagikan.
4. `npm start` → QR muncul di terminal **dan** di Kantor AI → Kotak Masuk WA. Di HP: WhatsApp Business → Setelan → **Perangkat tertaut** → **Tautkan perangkat** → scan.
5. Biarkan jendela terminal terbuka. Selama bot mati, chat pembeli tetap masuk ke HP, tetapi tidak tercatat di Kotak Masuk; balasan dari Kantor AI menunggu di antrean sampai bot menyala.

### 🤖 Nadia balas otomatis (opsional)
Kantor AI → Kotak Masuk WA → tombol **🤖 Nadia balas otomatis: ON/OFF**. Saat ON, ±8 detik setelah pembeli berhenti mengetik (`TUNDA_OTOMATIS_DETIK` di `.env` bot), Nadia menyusun balasan dari data website lalu langsung mengirimnya. Keluhan & chat yang ditandai "perlu admin" juga langsung dibalas (tercatat di log Kantor AI agar ditindaklanjuti). Tetap jadi **draf** hanya bila harga tidak cocok dengan data website atau pembeli mengirim gambar/suara/file. Butuh `supabase/wa-bot.sql` versi terbaru (jalankan ulang), Edge Function `kantor-ai` versi terbaru, dan bot versi terbaru (VPS: `sudo bash pasang.sh`). Semakin banyak balasan otomatis, semakin besar risiko nomor diblokir.

Sesi login tersimpan di `wa-bot/.wwebjs_auth/` (akses penuh ke WhatsApp Anda — sudah di `.gitignore`, jangan dibagikan). Untuk memutus bot: HP → Perangkat tertaut → keluarkan perangkat, lalu hapus folder itu.

