# Spesifikasi Proyek: STARJASTIP — Website Jastip Oleh-Oleh Khas UAE

> **Cara pakai file ini:**
> 1. Buat folder kosong, misalnya `starjastip`, lalu buka di Visual Studio Code.
> 2. Simpan file ini di dalam folder tersebut dengan nama `CLAUDE.md` (Claude Code otomatis membaca file bernama `CLAUDE.md`).
> 3. Buka panel Claude Code di VS Code, lalu ketik prompt:
>    **"Baca CLAUDE.md lalu bangun aplikasinya tahap demi tahap sesuai urutan di bagian 'Urutan Pengerjaan'. Tanyakan ke saya jika ada yang kurang jelas."**
> 4. Ikuti langkah setup Supabase & hosting di bagian akhir file ini.

---

## 1. Ringkasan Proyek

**STARJASTIP** adalah website pemesanan **jasa titip (jastip)** oleh-oleh khas **Uni Emirat Arab (UAE)** untuk pembeli di Indonesia. Barang dibawa langsung oleh pemilik jastip (di bagasi), jadi **tidak ada ongkir/biaya kirim internasional**.

- Nama brand yang tampil di seluruh website (logo teks, judul tab, footer, pesan WhatsApp): **STARJASTIP**.
- Sistem **Pre-Order (PO) per batch**. Batch saat ini **ditutup 5 Januari 2027 pukul 23:59 (waktu Indonesia/WIB)**. Setelah lewat tanggal itu, tombol checkout nonaktif dan muncul tulisan "PO batch ini sudah ditutup".
- Pengunjung melihat katalog produk khas UAE lengkap dengan **harga final dalam Rupiah** (harga asli AED × kurs + biaya jastip).
- Pengunjung memasukkan produk ke keranjang, mengisi data diri, lalu mengirim pesanan.
- Data pemesan & pesanan tersimpan di **database Supabase (PostgreSQL)**.
- Setelah pesanan terkirim, pembeli mendapat **kode pesanan** dan tombol **"Konfirmasi via WhatsApp"**.
- Admin (pemilik jastip) login ke halaman **/admin** untuk melihat, mencari, dan mengubah status pesanan.

Bahasa antarmuka: **Bahasa Indonesia**.

---

## 2. Tech Stack

| Bagian | Teknologi | Alasan |
|---|---|---|
| Frontend | **Vite + React + TypeScript** | Ringan, cepat, hasil build berupa file statis (mudah di-hosting gratis) |
| Styling | **Tailwind CSS** | Cepat membuat tampilan rapi & responsif (mobile-first) |
| Routing | **React Router** | Halaman katalog, keranjang, checkout, admin |
| Database & Auth | **Supabase** (PostgreSQL + Auth) | Gratis, ada dashboard tabel, login admin bawaan |
| State keranjang | React Context + `localStorage` | Keranjang tidak hilang saat halaman di-refresh |
| Hosting | **Cloudflare Pages** (utama) atau **Netlify** (alternatif) | Gratis & boleh untuk usaha/komersial |

Tidak perlu backend server terpisah: frontend berbicara langsung ke Supabase, keamanan dijaga dengan **Row Level Security (RLS)**.

---

## 3. Aturan Harga (WAJIB diikuti)

Semua perhitungan harga ada di satu file: `src/config/pricing.ts`, agar mudah diubah tanpa menyentuh kode lain.

```ts
// src/config/pricing.ts
export const PRICING = {
  KURS_AED_KE_IDR: 5008.44,     // 1 AED = Rp5.008,44 (kurs yang ditetapkan pemilik)
  FEE_JASTIP_PERSEN: 15,        // biaya jastip 15% dari harga barang
  FEE_JASTIP_MINIMUM: 25000,    // biaya jastip minimum per item (Rp)
  PEMBULATAN: 1000,             // harga final dibulatkan ke atas ke kelipatan Rp1.000
  BIAYA_ADMIN_PESANAN: 0,       // opsional, biaya admin per pesanan
};
// TIDAK ADA ONGKIR: barang dibawa sendiri oleh pemilik jastip.
```

Contoh: Kurma Medjool 45 AED → modal 45 × 5.008,44 = Rp225.379,80 → fee 15% = Rp33.806,97 → harga jual dibulatkan = **Rp260.000**.

**Rumus per item:**

```
harga_modal_idr  = harga_aed × KURS_AED_KE_IDR
fee_jastip       = max(harga_modal_idr × FEE_JASTIP_PERSEN / 100, FEE_JASTIP_MINIMUM)
harga_jual       = bulatkanKeAtas(harga_modal_idr + fee_jastip, PEMBULATAN)
```

**Rumus total pesanan:**

```
subtotal     = Σ (harga_jual × qty)
total        = subtotal + BIAYA_ADMIN_PESANAN
total_berat  = Σ (berat_kg × qty)   // TIDAK dipakai untuk harga, hanya dicatat untuk admin memantau kapasitas bagasi
```

Ketentuan tampilan:
- Di kartu produk tampilkan **harga jual (Rp)** besar, dan di bawahnya teks kecil: `Harga asli AED xx · sudah termasuk jasa titip`.
- Di halaman checkout tampilkan rincian: Subtotal, Biaya admin (sembunyikan jika 0), **Total**, ditambah label hijau **"Tanpa ongkir — dibawa langsung dari UAE ✈️"**.
- Jangan tampilkan berat atau ongkir di sisi pembeli.
- Format Rupiah memakai `Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })`.
- Saat pesanan disimpan, **simpan juga snapshot harga** (harga AED, kurs, fee, harga jual) supaya pesanan lama tidak berubah kalau kurs diganti.

---

## 4. Katalog Produk Awal (data contoh / seed)

Harga AED di bawah adalah **perkiraan contoh** — pemilik jastip wajib mengecek harga toko terbaru sebelum website dipakai.

| Kategori | Nama Produk | Harga (AED) | Berat (kg) |
|---|---|---|---|
| Kurma | Kurma Medjool Premium 1 kg | 45 | 1.1 |
| Kurma | Kurma Ajwa 500 g | 55 | 0.6 |
| Kurma | Kurma Isi Kacang Almond 400 g | 35 | 0.5 |
| Kurma | Kurma Salut Coklat Bateel 250 g | 95 | 0.4 |
| Coklat | Coklat Susu Unta Al Nassma 70 g | 25 | 0.1 |
| Coklat | Coklat Patchi Box Kecil 250 g | 120 | 0.4 |
| Coklat | Coklat Arab Mix (Oleh-oleh) 500 g | 30 | 0.6 |
| Coklat | Coklat Dubai Kunafa Pistachio 200 g ⭐ BEST SELLER | 65 | 0.3 |
| Coklat | Coklat Kunafa Pistachio Mini (isi 6) | 45 | 0.25 |
| Coklat | Coklat Kunafa Dark Chocolate 200 g | 65 | 0.3 |
| Parfum | Parfum Arab Lattafa 100 ml | 60 | 0.4 |
| Parfum | Minyak Oud Roll-on 6 ml | 40 | 0.1 |
| Parfum | Bakhoor (Dupa Arab) + Tempat Bakar | 45 | 0.5 |
| Makanan | Saffron Asli 1 g | 25 | 0.05 |
| Makanan | Za'atar Bumbu Arab 200 g | 15 | 0.25 |
| Makanan | Teh Karak Instan (10 sachet) | 18 | 0.25 |
| Makanan | Madu Sidr Yaman 250 g | 90 | 0.4 |
| Suvenir | Magnet Kulkas Burj Khalifa | 10 | 0.05 |
| Suvenir | Gantungan Kunci Dubai (isi 6) | 15 | 0.1 |
| Suvenir | Miniatur Burj Al Arab | 35 | 0.3 |
| Suvenir | Tasbih Kayu Gaharu | 30 | 0.1 |
| Fashion | Sajadah Turki Premium | 45 | 0.8 |
| Fashion | Abaya Hitam Polos | 120 | 0.6 |

Setiap produk punya gambar (`gambar_url`). Untuk awal, gunakan **placeholder** (kotak warna dengan ikon/emoji kategori). Pemilik nanti mengunggah foto sendiri ke **Supabase Storage** dan mengganti URL-nya. Jangan mengambil foto dari website toko lain.

---

## 5. Halaman & Fitur

### 5.1 Halaman Publik

1. **Beranda (`/`)**
   - Hero: "STARJASTIP — Oleh-Oleh Asli dari UAE 🇦🇪" + info batch: "PO dibuka sekarang · ditutup 5 Januari 2027" + **hitung mundur** (hari/jam) sampai PO tutup.
   - Keunggulan: "Tanpa ongkir — dibawa langsung", "Barang asli dari toko di UAE".
   - Penjelasan singkat cara pesan (3 langkah: Pilih → Isi Data → Konfirmasi WA).
   - Tombol "Lihat Katalog".

2. **Katalog (`/katalog`)**
   - Grid kartu produk (2 kolom di HP, 4 kolom di desktop).
   - Filter per kategori + kolom pencarian.
   - Kartu: gambar, nama, harga jual Rp, harga asli AED, tombol "+ Keranjang" dan pengatur qty.
   - Produk dengan `aktif = false` atau `stok = 0` ditampilkan "Habis" dan tidak bisa dipesan.

3. **Keranjang (`/keranjang`)**
   - Daftar item, ubah qty, hapus item.
   - Rincian subtotal dan total (tanpa ongkir).
   - Tombol "Lanjut ke Checkout".

4. **Checkout (`/checkout`)** — form data pemesan:
   - Nama lengkap (wajib)
   - Nomor WhatsApp (wajib, validasi format Indonesia: diawali `08` atau `+62`, 10–14 digit)
   - Email (opsional, validasi format)
   - Alamat lengkap (wajib)
   - Kota/Kabupaten (wajib)
   - Provinsi (wajib, dropdown 38 provinsi)
   - Kode pos (wajib, 5 digit)
   - Catatan pesanan (opsional)
   - Metode pembayaran: Transfer Bank / E-Wallet (hanya pilihan, pembayaran dikonfirmasi manual)
   - Checkbox persetujuan syarat jastip (wajib dicentang)
   - Tombol "Kirim Pesanan" → simpan ke database (lihat bagian 6, fungsi `buat_pesanan`).

5. **Pesanan Berhasil (`/pesanan/:kode`)**
   - Tampilkan kode pesanan (format `STJ-YYMMDD-XXXX`), ringkasan, total, dan instruksi pembayaran (nomor rekening diambil dari `src/config/toko.ts`).
   - Tombol **"Konfirmasi via WhatsApp"** → membuka `https://wa.me/<nomor_admin>?text=<pesan berisi kode pesanan, nama, dan total>`.
   - Keranjang dikosongkan setelah sukses.

6. **Cek Status Pesanan (`/cek-pesanan`)**
   - Input kode pesanan + 4 digit terakhir nomor WA → tampilkan status. (Lewat fungsi database `cek_status_pesanan`, bukan baca tabel langsung.)

7. **Syarat & Ketentuan (`/syarat`)**
   - Teks contoh: PO ditutup 5 Januari 2027, barang dibawa langsung oleh pemilik (tanpa ongkir), pembayaran lunas/DP, estimasi tiba, barang titipan tidak bisa dibatalkan setelah dibeli, risiko bea cukai, dll. (Pemilik akan mengedit sendiri.)

### 5.2 Halaman Admin (`/admin`)

- **Login** dengan Supabase Auth (email + password). Tidak ada fitur daftar — akun admin dibuat manual di dashboard Supabase.
- **Daftar pesanan**: tabel berisi kode, tanggal, nama, WA, kota, total, status. Bisa cari (nama/kode/WA) dan filter status.
- **Detail pesanan**: data pemesan lengkap + item + rincian harga + tombol ubah status + catatan admin + tombol "Chat WA pembeli".
- **Status pesanan**: `menunggu_pembayaran` → `dibayar` → `dibelikan` → `dikirim` → `selesai`, plus `dibatalkan`.
- **Kelola Produk (CRUD lengkap)** di `/admin/produk` — lihat bagian 5.3.
- **Export CSV** daftar pesanan (untuk rekap).
- **Ringkasan**: jumlah pesanan & total omzet per status (kartu angka sederhana), plus **total berat semua pesanan aktif** (untuk memantau kapasitas bagasi).
- **Rekap belanja**: total qty per produk dari semua pesanan berstatus `dibayar` — jadi daftar belanja saat di toko UAE.

Halaman `/admin/*` harus dilindungi: jika belum login, arahkan ke `/admin/login`.

### 5.3 CRUD Produk (`/admin/produk`)

Admin bisa mengelola seluruh katalog sendiri tanpa menyentuh kode atau dashboard Supabase.

**Create — Tambah produk** (`/admin/produk/baru`)
- Form: nama, kategori (dropdown), deskripsi, harga AED, berat (kg), stok, label (opsional, mis. "BEST SELLER" / "BARU"), status aktif, **foto produk**.
- **Upload foto** langsung dari HP/laptop ke Supabase Storage bucket `produk` (maks 2 MB, jpg/png/webp, dikompres otomatis di browser ke lebar maks 1000 px). URL publik foto disimpan di `gambar_url`.
- **Pratinjau harga live**: saat admin mengetik harga AED, langsung tampil harga jual Rp (pakai rumus bagian 3), supaya admin tahu harga yang akan dilihat pembeli.
- Validasi: nama wajib, harga AED > 0, berat > 0, stok ≥ 0.

**Read — Daftar produk**
- Tabel/kartu berisi foto kecil, nama, kategori, harga AED, harga jual Rp, stok, status (Aktif/Nonaktif), label.
- Pencarian nama, filter kategori & status, urutkan (terbaru, nama, harga, stok).
- Stok ≤ 5 diberi tanda kuning "Stok menipis", stok 0 merah "Habis".

**Update — Edit produk** (`/admin/produk/:id`)
- Form yang sama dengan Tambah, terisi data lama. Bisa ganti foto (foto lama dihapus dari Storage).
- **Edit cepat** langsung di tabel: ubah stok dan toggle Aktif/Nonaktif tanpa membuka form.
- Perubahan harga **tidak** mengubah pesanan lama (karena pesanan menyimpan snapshot harga).

**Delete — Hapus produk**
- Tombol "Hapus" membuka dialog konfirmasi (modal buatan sendiri, bukan `window.confirm`): "Yakin hapus *Coklat Dubai Kunafa*? Tindakan ini tidak bisa dibatalkan."
- Jika produk **sudah pernah dipesan**, sarankan **Nonaktifkan** saja (produk hilang dari katalog tapi riwayat tetap rapi). Hapus permanen tetap diizinkan; riwayat pesanan aman karena `item_pesanan` menyimpan nama & harga snapshot (`produk_id` otomatis jadi `null`).
- Saat dihapus, foto produk di Storage ikut dihapus.

**Umum**
- Notifikasi toast "Produk berhasil disimpan/dihapus" atau pesan error yang jelas.
- Semua operasi CRUD lewat Supabase client dengan sesi admin (RLS `authenticated` sudah mengizinkan).
- Katalog publik otomatis menampilkan label (mis. badge emas "⭐ BEST SELLER") pada kartu produk.

---

## 6. Database (Supabase / PostgreSQL)

Buat file `supabase/schema.sql` berisi seluruh SQL di bawah, supaya bisa ditempel ke **SQL Editor** Supabase sekali jalan. Buat juga `supabase/seed.sql` untuk data produk di bagian 4.

```sql
-- =========================================
-- TABEL
-- =========================================

create table public.produk (
  id           bigint generated always as identity primary key,
  nama         text not null,
  kategori     text not null check (kategori in ('Kurma','Coklat','Parfum','Makanan','Suvenir','Fashion')),
  deskripsi    text,
  harga_aed    numeric(10,2) not null check (harga_aed > 0),
  berat_kg     numeric(6,2)  not null default 0.5 check (berat_kg > 0),
  stok         int not null default 99 check (stok >= 0),
  gambar_url   text,
  label        text,                 -- mis. 'BEST SELLER', 'BARU' (opsional)
  aktif        boolean not null default true,
  dibuat_pada  timestamptz not null default now()
);

create table public.pemesan (
  id           uuid primary key default gen_random_uuid(),
  nama         text not null,
  no_wa        text not null,
  email        text,
  alamat       text not null,
  kota         text not null,
  provinsi     text not null,
  kode_pos     text not null,
  dibuat_pada  timestamptz not null default now()
);

create type public.status_pesanan as enum
  ('menunggu_pembayaran','dibayar','dibelikan','dikirim','selesai','dibatalkan');

create table public.pesanan (
  id                 uuid primary key default gen_random_uuid(),
  kode               text unique not null,
  pemesan_id         uuid not null references public.pemesan(id) on delete restrict,
  status             public.status_pesanan not null default 'menunggu_pembayaran',
  metode_bayar       text not null,
  catatan            text,
  catatan_admin      text,
  kurs_aed_idr       numeric(10,2) not null,
  subtotal           bigint not null,
  total_berat_kg     numeric(8,2) not null,   -- info bagasi untuk admin, bukan biaya
  biaya_admin        bigint not null default 0,
  total              bigint not null,
  dibuat_pada        timestamptz not null default now(),
  diperbarui_pada    timestamptz not null default now()
);

create table public.item_pesanan (
  id             bigint generated always as identity primary key,
  pesanan_id     uuid not null references public.pesanan(id) on delete cascade,
  produk_id      bigint references public.produk(id) on delete set null,
  nama_produk    text not null,          -- snapshot
  harga_aed      numeric(10,2) not null, -- snapshot
  fee_jastip     bigint not null,        -- snapshot (Rp per item)
  harga_jual     bigint not null,        -- snapshot (Rp per item)
  berat_kg       numeric(6,2) not null,
  qty            int not null check (qty > 0 and qty <= 50)
);

create table public.pengaturan (
  kunci  text primary key,
  nilai  numeric not null
);
-- Nilai pengaturan harga juga disimpan di DB, agar fungsi buat_pesanan
-- menghitung ulang harga di server (pembeli tidak bisa memanipulasi harga).
insert into public.pengaturan (kunci, nilai) values
  ('kurs_aed_idr', 5008.44),
  ('fee_persen', 15),
  ('fee_minimum', 25000),
  ('pembulatan', 1000),
  ('biaya_admin', 0);

create table public.batch (
  id          bigint generated always as identity primary key,
  nama        text not null,
  tutup_pada  timestamptz not null,
  aktif       boolean not null default true
);
insert into public.batch (nama, tutup_pada)
values ('PO Batch Desember–Januari', '2027-01-05 23:59:59+07');

create index on public.pesanan (status);
create index on public.pesanan (dibuat_pada desc);
create index on public.item_pesanan (pesanan_id);

-- =========================================
-- KEAMANAN: ROW LEVEL SECURITY
-- =========================================
alter table public.produk        enable row level security;
alter table public.pemesan       enable row level security;
alter table public.pesanan       enable row level security;
alter table public.item_pesanan  enable row level security;
alter table public.pengaturan    enable row level security;
alter table public.batch         enable row level security;

create policy "publik lihat batch" on public.batch
  for select to anon, authenticated using (true);
create policy "admin kelola batch" on public.batch
  for all to authenticated using (true) with check (true);

-- Publik hanya boleh MELIHAT produk aktif & pengaturan harga
create policy "publik lihat produk aktif" on public.produk
  for select to anon, authenticated using (aktif = true or auth.role() = 'authenticated');
create policy "publik lihat pengaturan" on public.pengaturan
  for select to anon, authenticated using (true);

-- Admin (user yang login) boleh semua
create policy "admin kelola produk"     on public.produk       for all to authenticated using (true) with check (true);
create policy "admin kelola pengaturan" on public.pengaturan   for all to authenticated using (true) with check (true);
create policy "admin kelola pemesan"    on public.pemesan      for all to authenticated using (true) with check (true);
create policy "admin kelola pesanan"    on public.pesanan      for all to authenticated using (true) with check (true);
create policy "admin kelola item"       on public.item_pesanan for all to authenticated using (true) with check (true);

-- Publik TIDAK punya akses langsung ke pemesan/pesanan/item_pesanan.
-- Pembuatan pesanan & cek status hanya lewat fungsi di bawah.
```

### Fungsi database yang harus dibuat Claude Code

1. **`buat_pesanan(data_pemesan jsonb, items jsonb, metode_bayar text, catatan text) returns text`**
   - `security definer`, `set search_path = public`.
   - `items` berisi `[{ "produk_id": 1, "qty": 2 }, ...]` — **hanya id & qty**, harga TIDAK dikirim dari browser.
   - **Tolak pesanan jika tidak ada batch aktif atau `now()` sudah melewati `batch.tutup_pada`** (pesan: "PO batch ini sudah ditutup").
   - Validasi: data wajib terisi, minimal 1 item, produk aktif, stok cukup, qty 1–50.
   - Ambil harga dari tabel `produk` & nilai dari `pengaturan`, hitung ulang harga jual, fee, total dengan rumus di bagian 3 (tanpa ongkir). Hitung juga `total_berat_kg` untuk info bagasi.
   - Insert ke `pemesan`, `pesanan`, `item_pesanan`; kurangi `stok` produk.
   - Generate kode unik `STJ-YYMMDD-XXXX` (4 karakter acak huruf besar/angka).
   - Return kode pesanan.
   - `grant execute on function buat_pesanan to anon, authenticated;`

2. **`cek_status_pesanan(p_kode text, p_4digit_wa text) returns table(kode, status, total, dibuat_pada)`**
   - `security definer`; hanya mengembalikan data jika 4 digit terakhir `no_wa` cocok.
   - `grant execute ... to anon, authenticated;`

3. **`ringkasan_pesanan(p_kode text)`** untuk halaman sukses — mengembalikan nama, item, rincian & total, hanya untuk pesanan yang dibuat < 1 jam lalu (atau gunakan pengecekan 4 digit WA yang sama).

4. Trigger `diperbarui_pada = now()` pada update tabel `pesanan`.

> Catatan penting: harga di frontend hanya untuk **tampilan**. Harga yang tersimpan selalu dihitung ulang di database. Pastikan rumus di `pricing.ts` dan di fungsi SQL **sama persis** (buat unit test kecil untuk `pricing.ts`).

---

## 7. Struktur Folder

```
starjastip/
├── CLAUDE.md                  ← file ini
├── .env.example               ← VITE_SUPABASE_URL=, VITE_SUPABASE_ANON_KEY=
├── .env                       ← (jangan di-commit, masukkan ke .gitignore)
├── supabase/
│   ├── schema.sql
│   └── seed.sql
├── public/
│   └── _redirects             ← "/* /index.html 200" (agar routing SPA jalan di Cloudflare/Netlify)
├── src/
│   ├── config/
│   │   ├── pricing.ts
│   │   └── toko.ts            ← NAMA_TOKO = "STARJASTIP", no WA admin, rekening bank
│   ├── lib/
│   │   ├── supabase.ts
│   │   ├── harga.ts           ← fungsi hitungHargaJual, hitungTotal, formatRupiah
│   │   └── harga.test.ts
│   ├── context/CartContext.tsx
│   ├── components/            ← Navbar, Footer, ProductCard, CartItem, StatusBadge, AdminGuard, dll.
│   ├── pages/
│   │   ├── Beranda.tsx, Katalog.tsx, Keranjang.tsx, Checkout.tsx,
│   │   ├── PesananBerhasil.tsx, CekPesanan.tsx, Syarat.tsx
│   │   └── admin/ Login.tsx, DaftarPesanan.tsx, DetailPesanan.tsx,
│   │              DaftarProduk.tsx, FormProduk.tsx (dipakai untuk tambah & edit)
│   ├── App.tsx
│   └── main.tsx
└── README.md                  ← cara menjalankan lokal & deploy
```

---

## 8. Desain Tampilan

- Nuansa **Timur Tengah modern**: warna utama hijau tua UAE (`#00732F`), aksen emas (`#C9A227`), latar krem lembut (`#FAF7F0`), teks gelap (`#1F2937`).
- Font: judul **Playfair Display**, isi **Inter** (Google Fonts).
- Mobile-first (mayoritas pembeli dari HP). Tombol besar & mudah ditekan.
- Logo teks **STARJASTIP** dengan ikon bintang ⭐ emas di navbar.
- Banner tipis di atas navbar: "PO ditutup 5 Januari 2027 · Tanpa ongkir" (berubah jadi "PO ditutup" setelah lewat tanggal).
- Ikon keranjang dengan badge jumlah item di navbar.
- Tombol WhatsApp melayang (floating) di pojok kanan bawah.
- Loading state & pesan error yang ramah dalam Bahasa Indonesia.

---

## 9. Urutan Pengerjaan (untuk Claude Code)

1. Inisialisasi proyek Vite + React + TS, pasang Tailwind, React Router, `@supabase/supabase-js`, Vitest.
2. Buat `src/config/pricing.ts`, `src/config/toko.ts`, `src/lib/harga.ts` + unit test.
3. Buat `supabase/schema.sql` (tabel, RLS, fungsi, trigger) dan `supabase/seed.sql`.
4. Buat layout, Navbar, Footer, CartContext.
5. Halaman Beranda, Katalog, Keranjang.
6. Halaman Checkout + panggilan RPC `buat_pesanan`, halaman Pesanan Berhasil + link WhatsApp.
7. Halaman Cek Pesanan & Syarat.
8. Halaman Admin: login, daftar pesanan, detail & ubah status, export CSV.
9. CRUD Produk lengkap (bagian 5.3) termasuk upload foto ke Supabase Storage.
10. `public/_redirects`, `.env.example`, `README.md` berisi langkah setup & deploy.
11. Jalankan `npm run build` dan `npm test`, pastikan tidak ada error.

---

## 10. Larangan & Catatan untuk Claude Code

- Jangan pernah menaruh **service_role key** Supabase di frontend — hanya `anon key`.
- Jangan commit file `.env`.
- Jangan percaya harga dari browser; harga final dihitung di fungsi database.
- Semua teks UI dalam Bahasa Indonesia.
- Kode rapi, komponen kecil, beri komentar singkat pada bagian perhitungan harga.

---
---

# PANDUAN SETUP (untuk pemilik, dikerjakan manual)

## A. Database gratis: Supabase

Paket Free Supabase (dicek Des 2026): 500 MB database, 1 GB file storage, 5 GB bandwidth/bulan, 50.000 pengguna aktif/bulan, 2 proyek aktif, tanpa kartu kredit. 500 MB sangat cukup untuk puluhan ribu pesanan teks.

⚠️ **Catatan penting:** proyek Free akan **di-pause otomatis jika tidak ada aktivitas database selama 7 hari**. Kalau website sepi, buka saja dashboard dan klik "Restore". Atau minta Claude Code membuat GitHub Action yang mem-ping database tiap 3 hari.

Langkah:
1. Daftar di **supabase.com** → New Project → pilih region **Singapore** (paling dekat ke Indonesia).
2. Buka **SQL Editor** → tempel isi `supabase/schema.sql` → Run. Lalu `supabase/seed.sql` → Run.
3. Buka **Project Settings → API**, salin `Project URL` dan `anon public key` ke file `.env`:
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
   ```
4. Buat akun admin: **Authentication → Users → Add user** (email + password). Lalu di **Authentication → Providers/Settings**, matikan "Allow new users to sign up" agar orang lain tidak bisa mendaftar jadi admin.
5. **Storage → New bucket** `produk`, centang **Public bucket** (untuk foto produk dari fitur CRUD). Lalu di SQL Editor jalankan policy agar hanya admin yang bisa upload/hapus foto:
   ```sql
   create policy "publik lihat foto" on storage.objects
     for select to anon, authenticated using (bucket_id = 'produk');
   create policy "admin upload foto" on storage.objects
     for insert to authenticated with check (bucket_id = 'produk');
   create policy "admin ubah foto" on storage.objects
     for update to authenticated using (bucket_id = 'produk');
   create policy "admin hapus foto" on storage.objects
     for delete to authenticated using (bucket_id = 'produk');
   ```

Alternatif database gratis: **Neon** (PostgreSQL serverless, free tier tidak di-pause permanen, tapi tidak punya login admin & storage bawaan — perlu kerja tambahan).

## B. Hosting gratis: Cloudflare Pages (rekomendasi)

Kenapa Cloudflare Pages: gratis selamanya, **boleh untuk usaha komersial** seperti jastip, request ke file statis tidak dibatasi, 500 build/bulan, bisa pakai domain sendiri + SSL gratis.

> ❗ **Hindari Vercel paket Hobby dan GitHub Pages** untuk jastip: Vercel Hobby hanya untuk penggunaan pribadi non-komersial, dan GitHub Pages tidak mengizinkan situs jual-beli/e-commerce.

Langkah:
1. Upload proyek ke **GitHub** (repo boleh private).
2. Daftar di **dash.cloudflare.com** → Workers & Pages → Create → Pages → Connect to Git → pilih repo.
3. Pengaturan build:
   - Framework preset: **Vite** (atau None)
   - Build command: `npm run build`
   - Output directory: `dist`
4. **Environment variables**: tambahkan `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`.
5. Deploy → website tayang di `nama-proyek.pages.dev`. Setiap `git push`, website otomatis diperbarui.

Alternatif: **Netlify** (paket Free juga boleh komersial; 100 GB bandwidth — kalau kuota habis, situs di-pause sampai bulan berikutnya). Pengaturannya sama: build `npm run build`, publish `dist`.

## C. Menjalankan di komputer sendiri

```bash
npm install
npm run dev        # buka http://localhost:5173
npm test           # tes rumus harga
npm run build      # cek sebelum deploy
```

## D. Checklist sebelum go-live

- [ ] Kurs sudah 5.008,44 di `pricing.ts` **dan** tabel `pengaturan` — kalau nanti diubah, ubah keduanya (nilainya harus sama)
- [ ] Untuk batch berikutnya: tambah baris baru di tabel `batch` dengan tanggal tutup baru
- [ ] Cek ulang harga AED semua produk & ganti foto placeholder dengan foto sendiri
- [ ] Isi nomor WA admin & rekening di `src/config/toko.ts`
- [ ] Edit halaman Syarat & Ketentuan
- [ ] Matikan sign-up publik di Supabase Auth
- [ ] Coba 1 pesanan dari HP sampai muncul di halaman admin
