import { describe, expect, it } from 'vitest';
import { PRICING } from '../config/pricing';
import {
  bulatkanKeAtas,
  formatRupiah,
  hitungDiskonReferal,
  hitungHarga,
  hitungHargaJual,
  hitungTotal,
  hitungTotalBerat,
} from './harga';

describe('hitungHarga (fee 30%, min Rp40.000)', () => {
  it('Kurma Medjool 45 AED → Rp293.000', () => {
    // modal 225.379,80; fee 30% = 67.613,94 → 292.993,74 → 293.000
    const r = hitungHarga(45);
    expect(r.hargaModalIdr).toBeCloseTo(225379.8, 2);
    expect(r.feeJastip).toBe(67614);
    expect(r.hargaJual).toBe(293000);
  });

  it('memakai fee minimum Rp40.000 untuk barang murah', () => {
    // 10 AED → modal 50.084,40; 30% = 15.025,32 < 40.000 → 90.084,40 → 91.000
    const r = hitungHarga(10);
    expect(r.feeJastip).toBe(40000);
    expect(r.hargaJual).toBe(91000);
  });

  it('fee persen dipakai jika di atas minimum', () => {
    // 120 AED → modal 601.012,80; fee 180.303,84 → 781.316,64 → 782.000
    expect(hitungHargaJual(120)).toBe(782000);
  });

  it('batas pergantian fee minimum (modal ≈ Rp133.333)', () => {
    // 26 AED → modal 130.219,44; 30% = 39.065,83 < 40.000 → 170.219,44 → 171.000
    expect(hitungHargaJual(26)).toBe(171000);
    // 27 AED → modal 135.227,88; 30% = 40.568,36 → 175.796,24 → 176.000
    expect(hitungHargaJual(27)).toBe(176000);
  });

  it('rumus tetap sama dengan pengaturan lama (15%, min 25.000)', () => {
    const lama = { ...PRICING, FEE_JASTIP_PERSEN: 15, FEE_JASTIP_MINIMUM: 25000 };
    expect(hitungHargaJual(45, lama)).toBe(260000);
    expect(hitungHargaJual(10, lama)).toBe(76000);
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
    expect(t.subtotal).toBe(293000 * 2 + 91000 * 3);
    expect(t.total).toBe(t.subtotal + PRICING.BIAYA_ADMIN_PESANAN);
  });

  it('biaya admin ditambahkan sekali per pesanan', () => {
    const p = { ...PRICING, BIAYA_ADMIN_PESANAN: 5000 };
    const t = hitungTotal([{ harga_aed: 45, qty: 1 }], p);
    expect(t.total).toBe(298000);
  });

  it('keranjang kosong = 0', () => {
    expect(hitungTotal([]).total).toBe(0);
  });
});

describe('hitungDiskonReferal', () => {
  it('5% dibulatkan ke bawah ke Rp1.000', () => {
    // 282.000 × 5% = 14.100 → 14.000
    expect(hitungDiskonReferal(282000, 5)).toBe(14000);
  });
  it('0% = tanpa diskon', () => {
    expect(hitungDiskonReferal(282000, 0)).toBe(0);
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
