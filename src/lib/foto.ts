import { BUCKET_PRODUK, supabase } from './supabase';

export const UKURAN_MAKS = 2 * 1024 * 1024; // 2 MB (setelah kompres)
export const LEBAR_MAKS = 1000; // px
const TIPE_DIIZINKAN = ['image/jpeg', 'image/png', 'image/webp'];

/** Kompres gambar di browser: lebar maks 1000 px, format webp (fallback jpeg). */
export async function kompresGambar(file: File): Promise<Blob> {
  if (!TIPE_DIIZINKAN.includes(file.type)) {
    throw new Error('Format foto harus JPG, PNG, atau WEBP.');
  }
  const bitmap = await muatGambar(file);
  const skala = Math.min(1, LEBAR_MAKS / bitmap.width);
  const w = Math.round(bitmap.width * skala);
  const h = Math.round(bitmap.height * skala);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Browser tidak mendukung kompres gambar.');
  ctx.drawImage(bitmap, 0, 0, w, h);

  let blob = await keBlob(canvas, 'image/webp', 0.82);
  // Browser lama (mis. Safari) tidak bisa encode webp → hasilnya png; pakai jpeg.
  if (!blob || blob.type !== 'image/webp') blob = await keBlob(canvas, 'image/jpeg', 0.85);
  if (!blob) throw new Error('Gagal mengompres foto.');
  if (blob.size > UKURAN_MAKS) throw new Error('Foto masih lebih dari 2 MB setelah dikompres. Gunakan foto lain.');
  return blob;
}

function muatGambar(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('File bukan gambar yang valid.'));
    };
    img.src = url;
  });
}

function keBlob(canvas: HTMLCanvasElement, tipe: string, kualitas: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, tipe, kualitas));
}

/** Unggah ke bucket `produk`, kembalikan URL publik. */
export async function unggahFoto(blob: Blob): Promise<string> {
  const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
  const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage.from(BUCKET_PRODUK).upload(path, blob, {
    contentType: blob.type,
    cacheControl: '31536000',
  });
  if (error) throw error;
  return supabase.storage.from(BUCKET_PRODUK).getPublicUrl(path).data.publicUrl;
}

/** Ambil path file di bucket dari URL publik (null jika bukan foto dari bucket kita). */
export function pathDariUrl(url: string | null): string | null {
  if (!url) return null;
  const penanda = `/storage/v1/object/public/${BUCKET_PRODUK}/`;
  const i = url.indexOf(penanda);
  return i >= 0 ? decodeURIComponent(url.slice(i + penanda.length).split('?')[0]) : null;
}

/** Hapus foto dari Storage (diam-diam jika gagal — tidak menghalangi operasi utama). */
export async function hapusFoto(url: string | null): Promise<void> {
  const path = pathDariUrl(url);
  if (!path) return;
  await supabase.storage.from(BUCKET_PRODUK).remove([path]);
}
