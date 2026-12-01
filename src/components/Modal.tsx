import { useEffect, type ReactNode } from 'react';

/** Dialog konfirmasi buatan sendiri (pengganti window.confirm). */
export default function Modal({
  buka,
  judul,
  children,
  onTutup,
  aksi,
}: {
  buka: boolean;
  judul: string;
  children: ReactNode;
  onTutup: () => void;
  aksi?: ReactNode;
}) {
  useEffect(() => {
    if (!buka) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onTutup();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [buka, onTutup]);

  if (!buka) return null;
  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/40 p-4 sm:items-center" onClick={onTutup}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="judul-modal"
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="judul-modal" className="text-xl font-bold">
          {judul}
        </h2>
        <div className="mt-3 text-sm text-gray-700">{children}</div>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button className="btn-halus" onClick={onTutup}>
            Batal
          </button>
          {aksi}
        </div>
      </div>
    </div>
  );
}
