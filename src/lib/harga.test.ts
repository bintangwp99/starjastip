import { describe, expect, it } from 'vitest';
import { PRICING } from '../config/pricing';
import {
  bulatkanKeAtas,
  formatRupiah,
  hitungHarga,
  hitungHargaJual,
  hitungTotal,
  hitungTotalBerat,
} from './harga';

describe('hitungHarga', () => {
  it('contoh resmi: Kurma Medjool 45 AED → Rp260.000', () => {
    const r = hitungHarga(45);
    expect(r.hargaModalIdr).toBeCloseTo(225379.8, 2);
    expect(r.feeJastip).toBe(33807);
    expect(r.hargaJual).toBe(260000);
  });

  it('memakai fee minimum Rp25.000 untuk barang murah', () => {
    // 10 AED → modal 50.084,40; 15% = 7.512,66 < 25.000 → fee 25.000
    const r = hitungHarga(10);
    expect(r.feeJastip).toBe(25000);
    expect(r.hargaJual).toBe(76000); // 75.084,40 → 76.000
  });

  it('fee persen dipakai jika di atas minimum', () => {
    // 120 AED → modal 601.012,80; fee 90.151,92 → 691.164,72 → 692.000
    expect(hitungHargaJual(120)).toBe(692000);
  });

  it('batas pergantian fee minimum (modal ≈ Rp166.667)', () => {
    // 33 AED → modal 165.278,52; 15% = 24.791,78 < 25.000 → 190.278,52 → 191.000
    expect(hitungHargaJual(33)).toBe(191000);
    // 34 AED → modal 170.286,96; 15% = 25.543,04 → 195.830 → 196.000
    expect(hitungHargaJual(34)).toBe(196000);
  });

  it('harga jual selalu kelipatan pembulatan', () => {
    for (const aed of [1, 15, 18, 25, 30, 35, 40, 45, 55, 60, 65, 90, 95, 120, 12.5]) {
      expect(hitungHargaJual(aed) % PRICING.PEMBULATAN).toBe(0);
    }
  });
});

describe('bulatkanKeAtas', () => {
  it('tidak membulatkan nilai yang sudah pas', () => {
    expect(bulatkanKeAtas(260000, 1000)).toBe(260000);
  });
  it('mengabaikan galat floating point kecil', () => {
    expect(bulatkanKeAtas(260000.0000001, 1000)).toBe(260000);
  });
  it('membulatkan ke atas', () => {
    expect(bulatkanKeAtas(259000.01, 1000)).toBe(260000);
  });
});

describe('hitungTotal', () => {
  it('menjumlahkan harga jual × qty tanpa ongkir', () => {
    const t = hitungTotal([
      { harga_aed: 45, qty: 2 },
      { harga_aed: 10, qty: 3 },
    ]);
    expect(t.subtotal).toBe(260000 * 2 + 76000 * 3);
    expect(t.total).toBe(t.subtotal + PRICING.BIAYA_ADMIN_PESANAN);
  });

  it('biaya admin ditambahkan sekali per pesanan', () => {
    const p = { ...PRICING, BIAYA_ADMIN_PESANAN: 5000 };
    const t = hitungTotal([{ harga_aed: 45, qty: 1 }], p);
    expect(t.total).toBe(265000);
  });

  it('keranjang kosong = 0', () => {
    expect(hitungTotal([]).total).toBe(0);
  });
});

describe('hitungTotalBerat', () => {
  it('menjumlahkan berat × qty', () => {
    expect(hitungTotalBerat([{ berat_kg: 1.1, qty: 2 }, { berat_kg: 0.25, qty: 3 }])).toBe(2.95);
  });
});

describe('formatRupiah', () => {
  it('format Indonesia tanpa desimal', () => {
    expect(formatRupiah(260000).replace(/\s/g, ' ')).toMatch(/Rp\s?260\.000/);
  });
});
