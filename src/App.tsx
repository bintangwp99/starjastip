import { useEffect } from 'react';
import { Link, Route, Routes, useLocation } from 'react-router-dom';
import AdminGuard from './components/AdminGuard';
import AdminLayout from './components/AdminLayout';
import Layout from './components/Layout';
import { Kosong } from './components/Umum';
import Beranda from './pages/Beranda';
import CekPesanan from './pages/CekPesanan';
import Checkout from './pages/Checkout';
import Katalog from './pages/Katalog';
import Keranjang from './pages/Keranjang';
import PesananBerhasil from './pages/PesananBerhasil';
import Syarat from './pages/Syarat';
import DaftarPesanan from './pages/admin/DaftarPesanan';
import DaftarProduk from './pages/admin/DaftarProduk';
import DetailPesanan from './pages/admin/DetailPesanan';
import FormProduk from './pages/admin/FormProduk';
import Login from './pages/admin/Login';
import RekapBelanja from './pages/admin/RekapBelanja';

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
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Beranda />} />
          <Route path="/katalog" element={<Katalog />} />
          <Route path="/keranjang" element={<Keranjang />} />
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/pesanan/:kode" element={<PesananBerhasil />} />
          <Route path="/cek-pesanan" element={<CekPesanan />} />
          <Route path="/syarat" element={<Syarat />} />
          <Route path="*" element={<TidakDitemukan />} />
        </Route>

        <Route path="/admin/login" element={<Login />} />
        <Route path="/admin" element={<AdminGuard />}>
          <Route element={<AdminLayout />}>
            <Route index element={<DaftarPesanan />} />
            <Route path="pesanan/:id" element={<DetailPesanan />} />
            <Route path="rekap" element={<RekapBelanja />} />
            <Route path="produk" element={<DaftarProduk />} />
            <Route path="produk/baru" element={<FormProduk key="baru" />} />
            <Route path="produk/:id" element={<FormProduk />} />
          </Route>
        </Route>
      </Routes>
    </>
  );
}
