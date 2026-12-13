import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { LoansService } from './loans.service';

const memberUser: AuthUser = { id: 4, username: 'm', name: 'Raka', email: 'm@t.id', role: 'MEMBER' };
const staffUser: AuthUser = { id: 2, username: 's', name: 'Sari', email: 's@t.id', role: 'STAFF' };

const bookRow = { id: 1, title: 'Laskar Pelangi', author: 'Andrea Hirata', shelf: 'Rak B-12', coverType: 'IMAGE', coverKey: 'LP', coverUrl: null, totalCopies: 2, status: 'AVAILABLE' };
const memberRow = { id: 4, role: 'MEMBER', isActive: true, name: 'Raka', username: 'm', memberCode: 'LIB-2026-0142' };

const loanRow = {
  id: 10,
  bookId: 1,
  memberId: 4,
  handledById: 2,
  borrowedAt: new Date('2027-01-01T00:00:00Z'),
  durationDays: 14,
  dueAt: new Date('2027-01-15T00:00:00Z'),
  returnedAt: null,
  fineAmount: 0,
  status: 'ACTIVE',
  book: {
    id: 1,
    title: 'Laskar Pelangi',
    author: 'Andrea Hirata',
    shelf: 'Rak B-12',
    coverType: 'IMAGE',
    coverKey: 'LP',
    coverUrl: null,
  },
  member: { id: 4, name: 'Raka', username: 'm', memberCode: 'LIB-2026-0142' },
  handledBy: { id: 2, name: 'Sari', staffCode: 'STF-01' },
};

function makeService() {
  const prisma = {
    user: { findUnique: jest.fn().mockResolvedValue(memberRow) },
    book: { findUnique: jest.fn().mockResolvedValue(bookRow) },
    loan: {
      findMany: jest.fn().mockResolvedValue([loanRow]),
      findUnique: jest.fn().mockResolvedValue(loanRow),
      findFirst: jest.fn().mockResolvedValue(null),
      count: jest.fn().mockResolvedValue(0),
      create: jest.fn().mockImplementation(({ data }) => ({ ...loanRow, ...data })),
      update: jest.fn().mockImplementation(({ data }) => ({ ...loanRow, ...data })),
    },
    $transaction: jest.fn(),
  };
  prisma.$transaction.mockImplementation((run) => run(prisma));
  return { prisma, service: new LoansService(prisma as unknown as PrismaService) };
}

const offset = process.env.APP_UTC_OFFSET_HOURS;
beforeEach(() => {
  process.env.APP_UTC_OFFSET_HOURS = '7';
  jest.useFakeTimers().setSystemTime(new Date('2027-01-10T03:00:00Z'));
});
afterEach(() => {
  jest.useRealTimers();
  if (offset === undefined) delete process.env.APP_UTC_OFFSET_HOURS;
  else process.env.APP_UTC_OFFSET_HOURS = offset;
});

describe('LoansService.findAll & findMine', () => {
  it('findAll menampilkan seluruh data peminjaman', async () => {
    const { service, prisma } = makeService();
    const res = await service.findAll({});
    expect(prisma.loan.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: {} }));
    expect(res).toHaveLength(1);
    expect(res[0]).toMatchObject({ id: 10, bookId: 1, memberId: 4, status: 'ACTIVE' });
  });

  it('findMine memfilter berdasarkan memberId pengguna yang login', async () => {
    const { service, prisma } = makeService();
    await service.findMine(memberUser, {});
    expect(prisma.loan.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { memberId: memberUser.id } }),
    );
  });
});

describe('LoansService.create', () => {
  it('MEMBER berhasil meminjam dengan lama 7, 14, atau 21 hari', async () => {
    const { service, prisma } = makeService();
    const res = await service.create({ bookId: 1, durationDays: 7 }, memberUser);
    expect(prisma.loan.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          bookId: 1,
          memberId: memberUser.id,
          handledById: null,
          durationDays: 7,
          status: 'ACTIVE',
        }),
      }),
    );
    expect(res.durationDays).toBe(7);
    expect(res.dueAt).toBe('2027-01-17');
  });

  it('STAFF berhasil mencatat peminjaman untuk member dengan handledById staf', async () => {
    const { service, prisma } = makeService();
    await service.create({ bookId: 1, memberId: 4, durationDays: 21 }, staffUser);
    expect(prisma.loan.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          memberId: 4,
          handledById: staffUser.id,
          durationDays: 21,
        }),
      }),
    );
  });

  it('menolak jika lama peminjaman bukan 7, 14, atau 21 hari', async () => {
    const { service } = makeService();
    await expect(service.create({ bookId: 1, durationDays: 10 }, memberUser)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('menolak jika member sudah memiliki 3 peminjaman aktif', async () => {
    const { service, prisma } = makeService();
    prisma.loan.count.mockResolvedValueOnce(3);
    await expect(service.create({ bookId: 1, durationDays: 14 }, memberUser)).rejects.toThrow(
      'Member sudah mencapai batas maksimal 3 peminjaman aktif.',
    );
  });

  it('menolak jika member meminjam buku yang sama saat masih aktif dipinjam', async () => {
    const { service, prisma } = makeService();
    prisma.loan.findFirst.mockResolvedValueOnce({ id: 99 });
    await expect(service.create({ bookId: 1, durationDays: 14 }, memberUser)).rejects.toThrow(
      'Member masih meminjam buku yang sama.',
    );
  });

  it('menolak jika stok buku habis', async () => {
    const { service, prisma } = makeService();
    prisma.loan.count
      .mockResolvedValueOnce(1) // activeMemberLoans
      .mockResolvedValueOnce(2); // activeBookLoans == totalCopies (2)
    await expect(service.create({ bookId: 1, durationDays: 14 }, memberUser)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('404 jika buku tidak ditemukan', async () => {
    const { service, prisma } = makeService();
    prisma.book.findUnique.mockResolvedValue(null);
    await expect(service.create({ bookId: 999, durationDays: 14 }, memberUser)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

describe('LoansService.returnLoan', () => {
  it('mengembalikan buku tepat waktu dengan denda 0', async () => {
    const { service, prisma } = makeService();
    const res = await service.returnLoan(10);
    expect(prisma.loan.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 10 },
        data: expect.objectContaining({ status: 'RETURNED', fineAmount: 0 }),
      }),
    );
    expect(res.status).toBe('RETURNED');
    expect(res.fineAmount).toBe(0);
  });

  it('menghitung denda Rp1.000 per hari saat terlambat 3 hari', async () => {
    jest.setSystemTime(new Date('2027-01-18T03:00:00Z')); // dueAt: 2027-01-15 -> terlambat 3 hari
    const { service, prisma } = makeService();
    const res = await service.returnLoan(10);
    expect(prisma.loan.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'RETURNED', fineAmount: 3000 }),
      }),
    );
    expect(res.lateDays).toBe(3);
    expect(res.fineAmount).toBe(3000);
  });

  it('404 jika data peminjaman tidak ditemukan', async () => {
    const { service, prisma } = makeService();
    prisma.loan.findUnique.mockResolvedValue(null);
    await expect(service.returnLoan(999)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('409 jika buku sudah dikembalikan sebelumnya', async () => {
    const { service, prisma } = makeService();
    prisma.loan.findUnique.mockResolvedValue({ ...loanRow, status: 'RETURNED' });
    await expect(service.returnLoan(10)).rejects.toBeInstanceOf(ConflictException);
  });
});

