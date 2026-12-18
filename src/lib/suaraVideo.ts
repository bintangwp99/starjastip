// =========================================================
// Suara narasi video Raka.
// Teks narasi ditulis Raka (AI teks); suaranya dibuat Gemini TTS lewat
// edge function kantor-ai (aksi "suara"). Hasil disimpan di memori selama
// halaman terbuka agar kalimat yang sama tidak diminta ulang (hemat kuota).
// =========================================================
import { panggilFungsi } from './fungsi';
import type { AdeganVideo, Produk } from './types';

export type PeranSuara = 'star' | 'teman' | 'narator' | 'cerita';
export interface KlipSuara {
  mulai: number;
  buffer: AudioBuffer;
}

const simpanan = new Map<string, ArrayBuffer>();

/** Teks yang enak diucapkan: tanpa emoji, "STARJASTIP" dieja "Star Jastip". */
function rapikanUcapan(s: string) {
  return s
    .replace(/\p{Extended_Pictographic}|️/gu, '')
    .replace(/starjastip/gi, 'Star Jastip')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Narasi adegan: tulisan Raka, atau disusun dari teks di layar untuk video lama. */
export function narasiAdegan(a: AdeganVideo, produk: Map<number, Produk>): string {
  if (a.narasi?.trim()) return rapikanUcapan(a.narasi);
  const gabung = (...x: (string | undefined)[]) => x.filter((s) => s && s.trim()).join('. ');
  switch (a.jenis) {
    case 'pembuka':
      return rapikanUcapan(gabung(a.ucapan || a.teks));
    case 'produk': {
      const p = produk.get(a.produk_id);
      return rapikanUcapan(gabung(p?.nama.split(' — ')[0] ?? a.teks, a.subteks));
    }
    case 'penutup':
      return rapikanUcapan(gabung(a.teks, a.subteks, 'Pesan sekarang di Star Jastip!'));
    case 'drama':
      return '';
    default:
      return rapikanUcapan(gabung(a.teks, a.subteks));
  }
}

async function ambilAudio(teks: string, peran: PeranSuara): Promise<ArrayBuffer> {
  const kunci = `${peran}|${teks}`;
  const ada = simpanan.get(kunci);
  if (ada) return ada.slice(0);
  const { data, error } = await panggilFungsi<{ audio: string }>('kantor-ai', { aksi: 'suara', teks, peran });
  if (error || !data?.audio) throw new Error(error ?? 'Suara gagal dibuat');
  const bin = atob(data.audio);
  const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  simpanan.set(kunci, buf.buffer);
  return buf.buffer.slice(0);
}

/**
 * Buat semua suara untuk video, lalu sesuaikan durasi adegan agar suara tidak terpotong.
 * Mengembalikan salinan adegan (durasi & waktu baris drama disesuaikan) + jadwal klip suara.
 */
export async function siapkanSuara(
  adegan: AdeganVideo[],
  produk: Map<number, Produk>,
  ctx: AudioContext,
  onProgres?: (selesai: number, total: number) => void,
): Promise<{ adegan: AdeganVideo[]; klip: KlipSuara[] }> {
  // Daftar kalimat per adegan (video cerita: semua dibacakan berirama seperti jingle)
  const cerita = adegan.some((a) => a.jenis === 'cerita');
  const rencana = adegan.map((a) =>
    a.jenis === 'drama'
      ? (a.dialog ?? []).filter((d) => d.teks.trim()).map((d) => ({ teks: rapikanUcapan(d.teks), peran: d.siapa as PeranSuara }))
      : [{ teks: narasiAdegan(a, produk), peran: (cerita ? 'cerita' : 'narator') as PeranSuara }].filter((x) => x.teks.length >= 2),
  );
  const total = rencana.reduce((s, r) => s + r.length, 0);
  if (!total) throw new Error('Tidak ada teks narasi. Minta Raka membuat ulang skenario.');

  // Satu per satu agar tidak kena batas kecepatan Gemini
  let selesai = 0;
  const buffer: AudioBuffer[][] = [];
  for (const r of rencana) {
    const baris: AudioBuffer[] = [];
    for (const x of r) {
      baris.push(await ctx.decodeAudioData(await ambilAudio(x.teks, x.peran)));
      onProgres?.(++selesai, total);
    }
    buffer.push(baris);
  }

  // Susun waktu: adegan diperpanjang jika suaranya lebih panjang
  const klip: KlipSuara[] = [];
  let mulaiAdegan = 0;
  const baru = adegan.map((a, i) => {
    const b = buffer[i];
    let durasi = a.durasi;
    let waktu_baris: number[] | undefined;
    if (a.jenis === 'drama' && b.length) {
      waktu_baris = [];
      let t = 0.3;
      for (const x of b) {
        waktu_baris.push(t);
        klip.push({ mulai: mulaiAdegan + t, buffer: x });
        t += x.duration + 0.15;
      }
      durasi = Math.max(a.durasi, t + 0.5);
    } else if (b.length) {
      klip.push({ mulai: mulaiAdegan + 0.25, buffer: b[0] });
      durasi = Math.max(a.durasi, b[0].duration + 0.6);
    }
    durasi = Math.round(durasi * 10) / 10;
    mulaiAdegan += durasi;
    return { ...a, durasi, ...(waktu_baris ? { waktu_baris } : {}) };
  });
  return { adegan: baru, klip };
}
