-- =========================================================
-- WA BOT (whatsapp-web.js) — jalur TIDAK RESMI, dijalankan di komputer Anda.
-- Jalankan SETELAH supabase/wa-inbox.sql. Aman dijalankan ulang.
--
-- Bot (folder wa-bot/) memakai kotak masuk yang sama (percakapan_wa & pesan_wa):
--   - pesan masuk & balasan dari HP dicatat bot
--   - balasan dari Kantor AI masuk antrean (pesan_wa.status = 'antri') lalu dikirim bot
-- =========================================================

do $$
begin
  if to_regclass('public.percakapan_wa') is null then
    raise exception 'Jalankan supabase/wa-inbox.sql terlebih dahulu.';
  end if;
end $$;

-- ID chat WhatsApp Web (mis. 628xx@c.us atau xxx@lid) untuk membalas ke chat yang tepat.
alter table public.percakapan_wa add column if not exists wa_chat_id text;

-- Satu baris status bot: terhubung / perlu scan QR / terputus.
create table if not exists public.status_wa_bot (
  id              int primary key default 1 check (id = 1),
  status          text not null default 'mati',   -- mati / qr / terhubung / terputus
  qr              text,                           -- gambar QR (data URL) saat perlu scan
  nomor           text,
  catatan         text,
  diperbarui_pada timestamptz not null default now()
);
alter table public.status_wa_bot enable row level security;
drop policy if exists "admin lihat status wa bot" on public.status_wa_bot;
create policy "admin lihat status wa bot" on public.status_wa_bot
  for select to authenticated using (public.admin_terverifikasi());

create index if not exists pesan_wa_antri_idx on public.pesan_wa (status) where status = 'antri';

-- Mode "Nadia balas otomatis": tombol ON/OFF di Kantor AI → Kotak Masuk WA.
alter table public.status_wa_bot add column if not exists balas_otomatis boolean not null default false;
drop policy if exists "admin ubah status wa bot" on public.status_wa_bot;
create policy "admin ubah status wa bot" on public.status_wa_bot
  for update to authenticated using (public.admin_terverifikasi()) with check (public.admin_terverifikasi());
