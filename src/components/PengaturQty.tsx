export default function PengaturQty({
  qty,
  maks,
  onUbah,
  kecil = false,
}: {
  qty: number;
  maks: number;
  onUbah: (qty: number) => void;
  kecil?: boolean;
}) {
  const ukuran = kecil ? 'h-9 w-9' : 'h-11 w-11';
  return (
    <div className="inline-flex items-center rounded-xl border border-gray-300 bg-white">
      <button
        type="button"
        className={`${ukuran} text-lg font-bold text-navy disabled:opacity-30`}
        onClick={() => onUbah(qty - 1)}
        aria-label="Kurangi"
      >
        −
      </button>
      <span className="min-w-[2rem] text-center font-semibold" aria-live="polite">
        {qty}
      </span>
      <button
        type="button"
        className={`${ukuran} text-lg font-bold text-navy disabled:opacity-30`}
        onClick={() => onUbah(qty + 1)}
        disabled={qty >= maks}
        aria-label="Tambah"
      >
        +
      </button>
    </div>
  );
}
