-- =========================================================
-- WA OTOMATIS — jalankan SEKALI di SQL Editor Supabase
-- (setelah Edge Function "kirim-wa" di-deploy).
--
-- Saat pesanan baru masuk, atau status berubah dari
-- "menunggu_pembayaran" ke "dibayar", database memanggil
-- Edge Function kirim-wa secara asinkron (pg_net).
-- Jika WA gagal, pesanan TETAP tersimpan.
-- =========================================================

create extension if not exists pg_net;

create or replace function public.picu_wa_otomatis()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_jenis   text;
  v_url     text;
  v_rahasia text;
begin
  if tg_op = 'INSERT' then
    v_jenis := 'pesanan_baru';
  elsif old.status = 'menunggu_pembayaran' and new.status = 'dibayar' then
    v_jenis := 'pembayaran_diterima';
  else
    return new;
  end if;

  -- Alamat fungsi & rahasia disimpan di Vault (tidak ada di kode/git).
  select decrypted_secret into v_url     from vault.decrypted_secrets where name = 'wa_function_url';
  select decrypted_secret into v_rahasia from vault.decrypted_secrets where name = 'wa_webhook_secret';
  if v_url is null or v_rahasia is null then
    return new; -- belum dikonfigurasi: lewati tanpa mengganggu pesanan
  end if;

  -- Dikirim setelah transaksi selesai, jadi data item & total sudah lengkap.
  perform net.http_post(
    url     := v_url,
    body    := jsonb_build_object('jenis', v_jenis, 'pesanan_id', new.id),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-rahasia', v_rahasia),
    timeout_milliseconds := 10000
  );
  return new;
exception when others then
  -- Apa pun yang terjadi dengan WA, jangan gagalkan pesanan.
  raise warning 'WA otomatis gagal dijadwalkan: %', sqlerrm;
  return new;
end;
$$;

revoke all on function public.picu_wa_otomatis() from public, anon, authenticated;

drop trigger if exists trg_pesanan_wa_otomatis on public.pesanan;
create trigger trg_pesanan_wa_otomatis
after insert or update of status on public.pesanan
for each row execute function public.picu_wa_otomatis();

-- =========================================================
-- SIMPAN RAHASIA DI VAULT (jalankan terpisah, ganti nilainya):
--
-- select vault.create_secret(
--   'https://kpzpfpmicoplcxslomqo.supabase.co/functions/v1/kirim-wa',
--   'wa_function_url');
-- select vault.create_secret('<WA_WEBHOOK_SECRET yang sama dengan di Edge Function>',
--   'wa_webhook_secret');
-- =========================================================
