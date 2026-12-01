/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Biru navy — warna utama
        navy: {
          DEFAULT: '#16305C',
          dark: '#0E2147',
          deeper: '#081530',
          light: '#E9EEF8',
          soft: '#F4F7FC',
        },
        // Emas — aksen
        emas: { DEFAULT: '#D4A93A', light: '#FBF3DC', dark: '#A9831F', terang: '#F1D27A' },
        krem: '#F5F7FB', // latar halaman (putih kebiruan lembut)
        teks: '#1B2437',
      },
      fontFamily: {
        judul: ['"Playfair Display"', 'serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        kartu: '0 1px 2px rgba(8,21,48,0.04), 0 8px 24px -12px rgba(8,21,48,0.18)',
        angkat: '0 20px 40px -16px rgba(8,21,48,0.35)',
        'sinar-emas': '0 10px 30px -10px rgba(212,169,58,0.6)',
      },
      keyframes: {
        melayang: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        muncul: {
          from: { opacity: '0', transform: 'translateY(12px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        melayang: 'melayang 6s ease-in-out infinite',
        'melayang-lambat': 'melayang 8s ease-in-out infinite',
        muncul: 'muncul .6s ease-out both',
      },
    },
  },
  plugins: [],
};
