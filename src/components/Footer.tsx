import { useState } from 'react';
import { Link } from 'react-router-dom';
import { NAMA_TOKO } from '../config/toko';
import { linkWaAdmin } from '../lib/util';
import { Logo } from './Navbar';
import { BenderaUAE } from './Umum';
import ModalSyarat from './ModalSyarat';

export default function Footer() {
  const [syarat, setSyarat] = useState(false);
  return (
    <>
    <ModalSyarat buka={syarat} onTutup={() => setSyarat(false)} />
    <footer className="relative mt-20 overflow-hidden bg-navy-deeper text-white/80">
      <div className="pola-arab pointer-events-none absolute inset-0 opacity-[0.06]" />
      <div className="h-1 bg-gradient-to-r from-emas via-emas-terang to-emas" />
      <div className="wadah relative grid gap-10 py-12 sm:grid-cols-3">
        <div>
          <Logo terang />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-white/60">
            Jastip oleh-oleh asli dari Uni Emirat Arab. Dibawa langsung di bagasi, tanpa ongkir internasional.
          </p>
        </div>
        <div>
          <p className="text-sm font-bold uppercase tracking-widest text-emas">Menu</p>
          <ul className="mt-4 space-y-2 text-sm">
            <li><Link to="/katalog" className="transition hover:text-emas-terang">Katalog</Link></li>
            <li><Link to="/keranjang" className="transition hover:text-emas-terang">Keranjang</Link></li>
            <li><Link to="/cek-pesanan" className="transition hover:text-emas-terang">Cek Status Pesanan</Link></li>
            <li><button type="button" onClick={() => setSyarat(true)} className="transition hover:text-emas-terang">Syarat &amp; Ketentuan</button></li>
            <li><Link to="/privasi" className="transition hover:text-emas-terang">Kebijakan Privasi</Link></li>
          </ul>
        </div>
        <div>
          <p className="text-sm font-bold uppercase tracking-widest text-emas">Hubungi Kami</p>
          <p className="mt-4 text-sm text-white/60">Ada pertanyaan soal produk atau pesanan?</p>
          <a href={linkWaAdmin()} target="_blank" rel="noreferrer" className="btn-kaca mt-3">
            💬 Chat WhatsApp
          </a>
        </div>
      </div>
      <div className="relative border-t border-white/10 py-5 text-center text-xs text-white/40">
        © {new Date().getFullYear()} {NAMA_TOKO} · Oleh-oleh asli dari UAE <BenderaUAE className="ml-1 h-2.5 w-4 align-[-1px]" />
      </div>
    </footer>
    </>
  );
}
