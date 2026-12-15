import { lazy, Suspense, useEffect } from 'react';
import { Link, Route, Routes, useLocation } from 'react-router-dom';
import AdminGuard, { HanyaAdmin } from './components/AdminGuard';
import AdminLayout from './components/AdminLayout';
import CatatKunjungan from './components/CatatKunjungan';
import Layout from './components/Layout';
import SimpanReferal from './components/SimpanReferal';
import { Kosong, Spinner } from './components/Umum';
import Beranda from './pages/Beranda';
import CekPesanan from './pages/CekPesanan';
import Checkout from './pages/Checkout';
import Katalog from './pages/Katalog';
import Keranjang from './pages/Keranjang';
import PesananBerhasil from './pages/PesananBerhasil';
import Privasi from './pages/Privasi';
import Syarat from './pages/Syarat';

// Halaman admin dimuat terpisah — pembeli tidak perlu mengunduh kodenya.
const DaftarPesanan = lazy(() => import('./pages/admin/DaftarPesanan'));
const DaftarProduk = lazy(() => import('./pages/admin/DaftarProduk'));
const RincianHarga = lazy(() => import('./pages/admin/RincianHarga'));
const DetailPesanan = lazy(() => import('./pages/admin/DetailPesanan'));
const FormProduk = lazy(() => import('./pages/admin/FormProduk'));
const Invoice = lazy(() => import('./pages/admin/Invoice'));
const KantorAi = lazy(() => import('./pages/admin/KantorAi'));
const KelolaStaf = lazy(() => import('./pages/admin/KelolaStaf'));
const Login = lazy(() => import('./pages/admin/Login'));
const RekapBelanja = lazy(() => import('./pages/admin/RekapBelanja'));
const Referal = lazy(() => import('./pages/admin/Referal'));
const Pengunjung = lazy(() => import('./pages/admin/Pengunjung'));

function GulirKeAtas() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function TidakDitemukan() {
  return (
    <div className="wadah">
      <Kosong ikon="🧭" judul="Halaman tidak ditemukan">
        <Link to="/" className="btn-utama mt-6">
          Kembali ke Beranda
        </Link>
      </Kosong>
    </div>
  );
}

export default function App() {
  return (
    <>
      <GulirKeAtas />
      <SimpanReferal />
      <CatatKunjungan />
      <Suspense fallback={<Spinner />}>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Beranda />} />
          <Route path="/katalog" element={<Katalog />} />
          <Route path="/keranjang" element={<Keranjang />} />
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/pesanan/:kode" element={<PesananBerhasil />} />
          <Route path="/cek-pesanan" element={<CekPesanan />} />
          <Route path="/syarat" element={<Syarat />} />
          <Route path="/privasi" element={<Privasi />} />
          <Route path="*" element={<TidakDitemukan />} />
        </Route>

        <Route path="/admin/login" element={<Login />} />
        <Route path="/admin" element={<AdminGuard />}>
          {/* Invoice tanpa menu admin agar rapi saat dicetak */}
          <Route path="pesanan/:id/invoice" element={<Invoice />} />
          <Route element={<AdminLayout />}>
            {/* Admin & kasir */}
            <Route index element={<DaftarPesanan />} />
            <Route path="pesanan/:id" element={<DetailPesanan />} />
            {/* Admin: kelola semua kode. Kasir: lihat semua kode & komisi (tanpa laba toko). */}
            <Route path="referal" element={<Referal />} />
            {/* Kasir boleh memakai Kantor AI; setelan tertentu khusus admin */}
            <Route path="kantor-ai" element={<KantorAi />} />
            {/* Statistik pengunjung web: admin & kasir */}
            <Route path="pengunjung" element={<Pengunjung />} />
            {/* Khusus admin */}
            <Route element={<HanyaAdmin />}>
              <Route path="rekap" element={<RekapBelanja />} />
              <Route path="harga" element={<RincianHarga />} />
              <Route path="produk" element={<DaftarProduk />} />
              <Route path="produk/baru" element={<FormProduk key="baru" />} />
              <Route path="produk/:id" element={<FormProduk />} />
              <Route path="staf" element={<KelolaStaf />} />
            </Route>
          </Route>
        </Route>
      </Routes>
      </Suspense>
    </>
  );
}
