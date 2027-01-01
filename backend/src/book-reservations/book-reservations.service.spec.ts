import { ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BookReservationsService } from './book-reservations.service';

const book = { id: 3, title: 'Mirai', totalCopies: 1, inCatalog: true, status: 'AVAILABLE' };
const row = {
  id: 7, memberId: 2, createdAt: new Date(),
  book: {
    ...book, category: { id: 1, name: 'Fiksi' }, _count: { loans: 1 },
    bookReservations: [{ id: 4 }, { id: 7 }, { id: 9 }],
  },
};

function setup() {
  const db = {
    $transaction: jest.fn(),
    $queryRaw: jest.fn(),
    book: { findUnique: jest.fn().mockResolvedValue(book) },
    loan: { count: jest.fn().mockResolvedValue(1), findFirst: jest.fn() },
    bookReservation: {
      findUnique: jest.fn(), findFirst: jest.fn(),
      findMany: jest.fn().mockResolvedValue([row]),
      create: jest.fn().mockResolvedValue(row),
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
  };
  db.$transaction.mockImplementation((run) => run(db));
  return { db, service: new BookReservationsService(db as unknown as PrismaService) };
}

describe('Antrean buku', () => {
  it('menghitung posisi berdasarkan antrean aktif, mengembalikan data buku dan hanya reservasi sendiri', async () => {
    const { db, service } = setup();
    const reservation = await service.create(2, 3);
    expect(reservation).toMatchObject({ position: 2, book: { id: 3, title: 'Mirai', availableCopies: 0 } });
    expect(await service.mine(2)).toEqual([reservation]);
    expect(db.bookReservation.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { memberId: 2 } }));
  });
  it('menolak stok tersedia, pinjaman aktif dan reservasi dobel', async () => {
    const { db, service } = setup();
    db.loan.count.mockResolvedValueOnce(0);
    await expect(service.create(2, 3)).rejects.toThrow(ConflictException);
    db.loan.findFirst.mockResolvedValueOnce({ id: 15 });
    await expect(service.create(2, 3)).rejects.toThrow(/sedang meminjam/);
    db.bookReservation.findUnique.mockResolvedValueOnce(row);
    await expect(service.create(2, 3)).rejects.toThrow(/sudah masuk/);
    expect(db.bookReservation.create).not.toHaveBeenCalled();
  });
  it('hanya membatalkan reservasi sendiri', async () => {
    const { db, service } = setup();
    await expect(service.cancel(3, 7)).rejects.toThrow(NotFoundException);
    expect(db.bookReservation.deleteMany).not.toHaveBeenCalled();
    db.bookReservation.findFirst.mockResolvedValue({ ...row, bookId: 3 });
    await service.cancel(2, 7);
    expect(db.bookReservation.deleteMany).toHaveBeenCalledWith({ where: { id: 7, memberId: 2 } });
  });
});
