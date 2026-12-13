import { availableCopies } from './book.view';

describe('availableCopies', () => {
  it('total dikurangi pinjaman aktif', () => {
    expect(availableCopies({ totalCopies: 3, status: 'AVAILABLE' }, 1)).toBe(2);
  });
  it('tidak pernah negatif', () => {
    expect(availableCopies({ totalCopies: 1, status: 'AVAILABLE' }, 5)).toBe(0);
  });
  it('buku UNAVAILABLE dianggap 0', () => {
    expect(availableCopies({ totalCopies: 4, status: 'UNAVAILABLE' }, 0)).toBe(0);
  });
});
