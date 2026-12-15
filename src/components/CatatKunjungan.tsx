import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { supabase, supabaseSiap } from '../lib/supabase';

/** Ditandai saat staf membuka /admin, supaya kunjungan sendiri tidak ikut terhitung. */
export const KUNCI_ABAIKAN = 'starjastip_staf';
const KUNCI_PENGUNJUNG = 'starjastip_pengunjung';
const KUNCI_SESI = 'starjastip_sesi';

// Domain asal hanya dikirim sekali (halaman pertama yang tercatat).
let sumberTerkirim = false;

function idAcak() {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function ambilAtauBuat(store: Storage, kunci: string) {
  let v = store.getItem(kunci);
  if (!v) {
    v = idAcak();
    store.setItem(kunci, v);
  }
  return v;
}

function jenisPerangkat(): 'hp' | 'tablet' | 'desktop' {
  const ua = navigator.userAgent;
  if (/iPad|Tablet/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) return 'tablet';
  if (/Mobi|iPhone|Android/i.test(ua)) return 'hp';
  return 'desktop';
}

/** Domain asal pengunjung (hanya dari situs luar), mis. "instagram.com". */
function sumberLuar(): string | null {
  try {
    if (!document.referrer) return null;
    const host = new URL(document.referrer).hostname.replace(/^www\.|^m\.|^l\./, '');
    return host && host !== location.hostname.replace(/^www\./, '') ? host : null;
  } catch {
    return null;
  }
}

/**
 * Mencatat tampilan halaman publik untuk dashboard pengunjung admin.
 * Tanpa IP/nama: hanya ID acak browser, halaman, domain asal, dan jenis perangkat.
 */
export default function CatatKunjungan() {
  const { pathname, search } = useLocation();
  useEffect(() => {
    if (pathname.startsWith('/admin')) {
      localStorage.setItem(KUNCI_ABAIKAN, '1');
      return;
    }
    if (!supabaseSiap || localStorage.getItem(KUNCI_ABAIKAN)) return;
    if (navigator.webdriver || /bot|crawl|spider|preview|lighthouse/i.test(navigator.userAgent)) return;

    const q = new URLSearchParams(search);
    // Halaman pesanan berisi kode pesanan → disamakan agar tidak tercatat satu per satu.
    const halaman = pathname.startsWith('/pesanan/') ? '/pesanan/:kode' : pathname;

    const t = setTimeout(() => {
      const sumber = sumberTerkirim ? null : sumberLuar();
      sumberTerkirim = true;
      supabase
        .rpc('catat_kunjungan', {
          p_pengunjung: ambilAtauBuat(localStorage, KUNCI_PENGUNJUNG),
          p_sesi: ambilAtauBuat(sessionStorage, KUNCI_SESI),
          p_halaman: halaman,
          p_sumber: sumber,
          p_utm: q.get('utm_source'),
          p_ref: q.get('ref'),
          p_perangkat: jenisPerangkat(),
        })
        .then(() => undefined); // gagal mencatat tidak boleh mengganggu pembeli
    }, 400);
    return () => clearTimeout(t);
  }, [pathname, search]);

  return null;
}
