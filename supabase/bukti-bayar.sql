-- =====================================================================
-- STARJASTIP — Gambar WhatsApp & cek bukti bayar otomatis (Rani) — 4 Des 2026
-- Aman dijalankan ulang.
--   • Bucket PRIVAT 'wa-media' : gambar dari pembeli (hanya staf yang bisa melihat)
--   • pesan_wa.media_path/mime : lokasi gambar di Storage
--   • status_wa_bot.cek_bayar_otomatis : tombol ON/OFF Rani di Kotak Masuk
--   • pesanan.bukti_bayar_path : bukti bayar yang ditautkan ke pesanan
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wa-media', 'wa-media', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do update set public = false;

drop policy if exists "staf lihat media wa" on storage.objects;
create policy "staf lihat media wa" on storage.objects
  for select to authenticated using (bucket_id = 'wa-media' and public.staf_terverifikasi());
-- Upload dilakukan bot (secret key, melewati RLS) — tidak ada policy insert untuk pengguna.

alter table public.pesan_wa add column if not exists media_path text;
alter table public.pesan_wa add column if not exists media_mime text;

alter table public.status_wa_bot add column if not exists cek_bayar_otomatis boolean not null default true;

alter table public.pesanan add column if not exists bukti_bayar_path text;

select id, public from storage.buckets where id = 'wa-media';
