import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

/** Gambar dari pembeli (bucket privat → link sementara 1 jam). */
export default function GambarWa({ path, kecil = false }: { path: string; kecil?: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  const [gagal, setGagal] = useState(false);
  useEffect(() => {
    let aktif = true;
    supabase.storage
      .from('wa-media')
      .createSignedUrl(path, 3600)
      .then(({ data, error }) => {
        if (!aktif) return;
        if (error || !data) setGagal(true);
        else setUrl(data.signedUrl);
      });
    return () => {
      aktif = false;
    };
  }, [path]);
  if (gagal) return <p className="text-xs italic opacity-70">(gambar tidak bisa dimuat)</p>;
  if (!url) return <div className={`${kecil ? 'h-40 w-32' : 'h-48 w-40'} animate-pulse rounded-xl bg-gray-200`} />;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" title="Buka ukuran penuh">
      <img src={url} alt="Gambar dari pembeli" className={`${kecil ? 'max-h-72' : 'max-h-64'} mb-1 rounded-xl object-contain`} />
    </a>
  );
}
