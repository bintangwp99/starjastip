import { forwardRef, type CSSProperties, type ReactNode } from 'react';
import { EMOJI_KATEGORI, PO_TUTUP } from '../config/toko';
import { formatRupiah, hitungHargaJual } from '../lib/harga';
import type { Produk, SlideDesain, TemaWarna } from '../lib/types';

// Ukuran asli IG Story. Pratinjau diperkecil dengan transform: scale().
export const LEBAR_STORY = 1080;
export const TINGGI_STORY = 1920;

const TEMA: Record<TemaWarna, { latar: string; teks: string; aksen: string; redup: string; kartu: string }> = {
  navy: {
    latar: 'linear-gradient(160deg,#081530 0%,#0E2147 45%,#16305C 100%)',
    teks: '#FFFFFF',
    aksen: '#F1D27A',
    redup: 'rgba(255,255,255,0.72)',
    kartu: 'rgba(255,255,255,0.08)',
  },
  emas: {
    latar: 'linear-gradient(160deg,#F1D27A 0%,#D4A93A 55%,#A9831F 100%)',
    teks: '#081530',
    aksen: '#081530',
    redup: 'rgba(8,21,48,0.75)',
    kartu: 'rgba(255,255,255,0.35)',
  },
  krem: {
    latar: 'linear-gradient(160deg,#FFFFFF 0%,#FBF3DC 60%,#F4E4B5 100%)',
    teks: '#081530',
    aksen: '#A9831F',
    redup: 'rgba(8,21,48,0.7)',
    kartu: 'rgba(22,48,92,0.06)',
  },
};

const judulStyle = (warna: string, ukuran = 96): CSSProperties => ({
  fontFamily: '"Playfair Display", serif',
  fontWeight: 700,
  fontSize: ukuran,
  lineHeight: 1.12,
  color: warna,
  margin: 0,
});

function FotoProduk({ p, ukuran }: { p: Produk; ukuran: number }) {
  const gaya: CSSProperties = { width: ukuran, height: ukuran, borderRadius: 48, objectFit: 'cover', display: 'block' };
  if (p.gambar_url) return <img src={p.gambar_url} crossOrigin="anonymous" alt={p.nama} style={gaya} />;
  return (
    <div
      style={{
        ...gaya,
        background: 'linear-gradient(135deg,#FBF3DC,#F1D27A)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: ukuran * 0.42,
      }}
    >
      {EMOJI_KATEGORI[p.kategori] ?? '🎁'}
    </div>
  );
}

function Harga({ p, warna, latar }: { p: Produk; warna: string; latar: string }) {
  return (
    <span style={{ display: 'inline-block', background: latar, color: warna, borderRadius: 999, padding: '14px 36px', fontSize: 52, fontWeight: 800 }}>
      {formatRupiah(hitungHargaJual(p.harga_aed))}
    </span>
  );
}

/** Sisa hari sampai PO ditutup, dihitung dari tanggal tayang. */
function sisaHari(tanggal: string) {
  const tayang = new Date(`${tanggal}T12:00:00+07:00`).getTime();
  return Math.max(0, Math.ceil((PO_TUTUP.getTime() - tayang) / 864e5));
}

interface Props {
  slide: SlideDesain;
  produk: Produk[]; // produk yang dirujuk slide ini
  tanggal: string;
  teksLink: string;
  domain: string;
}

/** Satu slide IG Story (1080×1920). Harga & foto selalu dari data website, bukan dari AI. */
const StorySlide = forwardRef<HTMLDivElement, Props>(function StorySlide({ slide, produk, tanggal, teksLink, domain }, ref) {
  const t = TEMA[slide.tema_warna] ?? TEMA.navy;
  const p0 = produk[0];
  const latarHarga = slide.tema_warna === 'navy' ? '#F1D27A' : '#081530';
  const warnaHarga = slide.tema_warna === 'navy' ? '#081530' : '#FFFFFF';

  let isi: ReactNode;
  switch (slide.tata_letak) {
    case 'produk':
      isi = (
        <>
          {p0 && <FotoProduk p={p0} ukuran={760} />}
          <h2 style={{ ...judulStyle(t.teks, 80), marginTop: 56 }}>{slide.judul}</h2>
          {slide.isi && <p style={{ fontSize: 44, lineHeight: 1.35, color: t.redup, marginTop: 24 }}>{slide.isi}</p>}
          {p0 && (
            <div style={{ marginTop: 40 }}>
              <Harga p={p0} warna={warnaHarga} latar={latarHarga} />
              <p style={{ fontSize: 30, color: t.redup, marginTop: 16 }}>sudah termasuk jastip · {p0.nama}</p>
            </div>
          )}
        </>
      );
      break;
    case 'daftar':
      isi = (
        <>
          <h2 style={judulStyle(t.teks, 84)}>{slide.judul}</h2>
          {slide.isi && <p style={{ fontSize: 42, lineHeight: 1.35, color: t.redup, marginTop: 20 }}>{slide.isi}</p>}
          <div style={{ marginTop: 56, display: 'flex', flexDirection: 'column', gap: 32, width: '100%' }}>
            {produk.map((p) => (
              <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 36, background: t.kartu, borderRadius: 48, padding: 28, textAlign: 'left' }}>
                <FotoProduk p={p} ukuran={260} />
                <div style={{ flex: 1 }}>
                  <p style={{ fontSize: 44, fontWeight: 700, color: t.teks, lineHeight: 1.2, margin: 0 }}>{p.nama}</p>
                  <p style={{ fontSize: 48, fontWeight: 800, color: t.aksen, marginTop: 14 }}>{formatRupiah(hitungHargaJual(p.harga_aed))}</p>
                </div>
              </div>
            ))}
          </div>
        </>
      );
      break;
    case 'hitung_mundur': {
      const n = sisaHari(tanggal);
      isi = (
        <>
          <p style={{ fontSize: 48, fontWeight: 700, letterSpacing: 6, color: t.aksen, textTransform: 'uppercase' }}>PO ditutup dalam</p>
          <p style={{ ...judulStyle(t.teks, 360), lineHeight: 1, marginTop: 24 }}>{n}</p>
          <p style={{ fontSize: 72, fontWeight: 800, color: t.teks }}>HARI LAGI</p>
          <h2 style={{ ...judulStyle(t.teks, 76), marginTop: 72 }}>{slide.judul}</h2>
          {slide.isi && <p style={{ fontSize: 44, lineHeight: 1.35, color: t.redup, marginTop: 24 }}>{slide.isi}</p>}
        </>
      );
      break;
    }
    case 'ajakan':
      isi = (
        <>
          <p style={{ fontSize: 200, margin: 0 }}>{slide.emoji || '🛍️'}</p>
          <h2 style={{ ...judulStyle(t.teks, 96), marginTop: 40 }}>{slide.judul}</h2>
          {slide.isi && <p style={{ fontSize: 46, lineHeight: 1.35, color: t.redup, marginTop: 28 }}>{slide.isi}</p>}
          {/* Posisi untuk stiker link IG */}
          <div
            style={{
              marginTop: 80,
              border: `6px dashed ${t.aksen}`,
              borderRadius: 40,
              padding: '36px 56px',
              fontSize: 46,
              fontWeight: 800,
              color: t.aksen,
            }}
          >
            🔗 {teksLink || 'PESAN DI SINI'}
          </div>
          <p style={{ fontSize: 34, color: t.redup, marginTop: 24 }}>{domain}</p>
        </>
      );
      break;
    default: // sampul
      isi = (
        <>
          {slide.badge && (
            <span style={{ background: t.aksen, color: slide.tema_warna === 'navy' ? '#081530' : '#FFFFFF', borderRadius: 999, padding: '14px 40px', fontSize: 38, fontWeight: 800, letterSpacing: 4 }}>
              {slide.badge}
            </span>
          )}
          <p style={{ fontSize: 220, margin: '48px 0 0' }}>{slide.emoji || '✨'}</p>
          <h2 style={{ ...judulStyle(t.teks, 112), marginTop: 40 }}>{slide.judul}</h2>
          {slide.isi && <p style={{ fontSize: 48, lineHeight: 1.35, color: t.redup, marginTop: 36 }}>{slide.isi}</p>}
        </>
      );
  }

  return (
    <div
      ref={ref}
      style={{
        width: LEBAR_STORY,
        height: TINGGI_STORY,
        background: t.latar,
        position: 'relative',
        overflow: 'hidden',
        fontFamily: 'Inter, system-ui, sans-serif',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Ornamen lingkaran emas */}
      <div style={{ position: 'absolute', right: -220, top: -220, width: 640, height: 640, borderRadius: '50%', background: 'radial-gradient(circle, rgba(241,210,122,0.35) 0%, rgba(241,210,122,0) 70%)' }} />
      <div style={{ position: 'absolute', left: -260, bottom: -260, width: 700, height: 700, borderRadius: '50%', border: '3px solid rgba(212,169,58,0.25)' }} />

      {/* Header logo — area atas aman dari UI Instagram */}
      <div style={{ padding: '170px 90px 0', display: 'flex', alignItems: 'center', gap: 18, position: 'relative' }}>
        <span style={{ fontSize: 52, color: '#D4A93A' }}>★</span>
        <span style={{ ...judulStyle(t.teks, 52), letterSpacing: 2 }}>
          STAR<span style={{ color: slide.tema_warna === 'emas' ? '#FFFFFF' : '#D4A93A' }}>JASTIP</span>
        </span>
      </div>

      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          padding: '0 90px',
          position: 'relative',
        }}
      >
        {isi}
      </div>

      {/* Footer — area bawah dikosongkan untuk kolom balas Instagram */}
      <div style={{ padding: '0 90px 230px', textAlign: 'center', position: 'relative' }}>
        <p style={{ fontSize: 32, fontWeight: 600, color: t.redup, margin: 0 }}>Oleh-oleh asli UAE · Tanpa ongkir internasional ✈️</p>
      </div>
    </div>
  );
});

export default StorySlide;
