import { describe, expect, it } from 'vitest';
import { susunTugasRani, type PesananRani } from './pengingat';

const SEKARANG = new Date('2026-12-02T12:00:00Z');
const jamLalu = (j: number) => new Date(SEKARANG.getTime() - j * 3600_000).toISOString();

function ps(id: string, status: string, umurJam: number, ubahJam = umurJam): PesananRani {
  return {
    id,
    kode: `STJ-261202-${id.padStart(4, '0')}`,
    status,
    total: 282000,
    dibuat_pada: jamLalu(umurJam),
    diperbarui_pada: jamLalu(ubahJam),
    pemesan: { nama: 'Siti Aminah', no_wa: '081234567890' },
  };
}

const susun = (p: PesananRani[], c: { pesanan_id: string; jenis: string; dikirim_pada: string }[] = []) =>
  susunTugasRani(p, c, SEKARANG, 'https://contoh.test', new Date('2027-01-05T16:59:59Z'), '5 Januari 2027');

describe('Rani — pengingat pesanan', () => {
  it('pesanan baru (<3 jam) belum diingatkan', () => {
    expect(susun([ps('1', 'menunggu_pembayaran', 1)])).toHaveLength(0);
  });

  it('pengingat bertahap sesuai umur pesanan', () => {
    const t = susun([ps('1', 'menunggu_pembayaran', 5), ps('2', 'menunggu_pembayaran', 30), ps('3', 'menunggu_pembayaran', 50)]);
    expect(t.map((x) => [x.pesanan.id, x.jenis])).toEqual([
      ['3', 'bayar_akhir'],
      ['2', 'bayar_2'],
      ['1', 'bayar_1'],
    ]);
  });

  it('yang sudah dikirim tidak muncul lagi', () => {
    expect(susun([ps('1', 'menunggu_pembayaran', 5)], [{ pesanan_id: '1', jenis: 'bayar_1', dikirim_pada: jamLalu(1) }])).toHaveLength(0);
  });

  it('12 jam setelah konfirmasi terakhir → tinjau pembatalan (tanpa WA)', () => {
    const c = [{ pesanan_id: '1', jenis: 'bayar_akhir', dikirim_pada: jamLalu(13) }];
    const t = susun([ps('1', 'menunggu_pembayaran', 70)], c);
    expect(t[0].jenis).toBe('tinjau_batal');
    expect(t[0].pesan).toBeNull();
    expect(susun([ps('1', 'menunggu_pembayaran', 70)], [{ ...c[0], dikirim_pada: jamLalu(5) }])).toHaveLength(0);
  });

  it('kabar status & ulasan', () => {
    const t = susun([ps('1', 'dibelikan', 100), ps('2', 'dikirim', 100), ps('3', 'selesai', 400, 24), ps('4', 'selesai', 900, 20 * 24)]);
    expect(t.map((x) => x.jenis)).toEqual(['kabar_dikirim', 'kabar_dibelikan', 'minta_ulasan']);
  });

  it('pesan memakai nama depan, kode & total; info PO tutup', () => {
    const [t] = susun([ps('1', 'menunggu_pembayaran', 30)]);
    expect(t.pesan).toContain('Halo Kak Siti');
    expect(t.pesan).toContain('STJ-261202-0001');
    expect(t.pesan).toMatch(/Rp\s?282\.000/);
    expect(t.pesan).toContain('5 Januari 2027');
  });

  it('mode otomatis: pengingat bayar hanya muncul jika bot telat ≥30 menit', () => {
    const t = (p: PesananRani[]) =>
      susunTugasRani(p, [], SEKARANG, 'https://contoh.test', null, null, true).map((x) => [x.pesanan.id, x.jenis]);
    expect(t([ps('1', 'menunggu_pembayaran', 0.05), ps('2', 'menunggu_pembayaran', 3.2), ps('3', 'menunggu_pembayaran', 24.2)])).toEqual([]);
    expect(t([ps('1', 'menunggu_pembayaran', 1), ps('2', 'menunggu_pembayaran', 4)])).toEqual([
      ['2', 'bayar_1'],
      ['1', 'bayar_0'],
    ]);
  });

  it('dibayar & dibatalkan tidak perlu dikabari Rani', () => {
    expect(susun([ps('1', 'dibayar', 10), ps('2', 'dibatalkan', 60)])).toHaveLength(0);
  });
});
