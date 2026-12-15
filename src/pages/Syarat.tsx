import { JudulHalaman } from '../components/Umum';
import { IsiSyarat } from '../components/ModalSyarat';
import { NAMA_TOKO } from '../config/toko';

/** Halaman /syarat tetap ada untuk tautan lama; isinya sama dengan pop-up. */
export default function Syarat() {
  return (
    <div className="wadah max-w-3xl py-8">
      <JudulHalaman judul="Syarat & Ketentuan" sub={`Harap dibaca sebelum memesan di ${NAMA_TOKO}.`} />
      <div className="kartu p-6">
        <IsiSyarat />
      </div>
    </div>
  );
}
