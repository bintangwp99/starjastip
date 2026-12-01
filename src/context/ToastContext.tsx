import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

type JenisToast = 'sukses' | 'error' | 'info';
interface Toast {
  id: number;
  pesan: string;
  jenis: JenisToast;
}

const ToastContext = createContext<((pesan: string, jenis?: JenisToast) => void) | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const tampilkan = useCallback((pesan: string, jenis: JenisToast = 'sukses') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, pesan, jenis }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  }, []);

  const warna: Record<JenisToast, string> = {
    sukses: 'bg-navy text-white',
    error: 'bg-red-600 text-white',
    info: 'bg-teks text-white',
  };
  const ikon: Record<JenisToast, string> = { sukses: '✅', error: '⚠️', info: 'ℹ️' };

  return (
    <ToastContext.Provider value={tampilkan}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-4 z-[100] flex flex-col items-center gap-2 px-4">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto flex max-w-md items-start gap-2 rounded-xl px-4 py-3 text-sm font-medium shadow-lg ${warna[t.jenis]}`}
          >
            <span>{ikon[t.jenis]}</span>
            <span>{t.pesan}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast harus dipakai di dalam ToastProvider');
  return ctx;
}
