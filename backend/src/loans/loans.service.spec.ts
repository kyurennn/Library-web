import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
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
  renewalCount: 0,
  finePaidAt: null,
  finePaymentMethod: null,
  fineSubmittedAt: null,
  fineSubmittedMethod: null,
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

const RULES = { finePerDay: 1000, durations: [7, 14, 21], defaultDuration: 14, maxActiveLoans: 3, maxRenewals: 1, renewalDays: 7, dueSoonDays: 3 };

function makeService(rules: Partial<typeof RULES> = {}) {
  const prisma = {
    loanRules: { findUniqueOrThrow: jest.fn().mockResolvedValue({ ...RULES, ...rules }) },
    user: { findUnique: jest.fn().mockResolvedValue(memberRow) },
    book: { findUnique: jest.fn().mockResolvedValue(bookRow) },
    loan: {
      findMany: jest.fn().mockResolvedValue([loanRow]),
      findUnique: jest.fn().mockResolvedValue(loanRow),
      findUniqueOrThrow: jest.fn(),
      findFirst: jest.fn().mockResolvedValue(null),
      count: jest.fn().mockResolvedValue(0),
      create: jest.fn().mockImplementation(({ data }) => ({ ...loanRow, ...data })),
      updateMany: jest.fn(),
      update: jest.fn().mockImplementation(({ data }) => ({ ...loanRow, ...data })),
    },
    $queryRaw: jest.fn(),
    bookReservation: {
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue(null),
      delete: jest.fn(),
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

describe('LoansService mengikuti loan_rules', () => {
  it('durasi bawaan, pilihan durasi, dan batas pinjaman', async () => {
    const { service, prisma } = makeService({ durations: [5, 10], defaultDuration: 10, maxActiveLoans: 1 });
    expect((await service.create({ bookId: 1 }, memberUser)).dueAt).toBe('2027-01-20');
    await expect(service.create({ bookId: 1, durationDays: 14 }, memberUser)).rejects.toThrow('harus 5 atau 10 hari.');
    prisma.loan.count.mockResolvedValueOnce(1);
    await expect(service.create({ bookId: 1 }, memberUser)).rejects.toThrow('batas maksimal 1 peminjaman aktif.');
  });

  it('tarif denda dan perpanjangan', async () => {
    jest.setSystemTime(new Date('2027-01-18T03:00:00Z')); // terlambat 3 hari
    const { service, prisma } = makeService({ finePerDay: 500, maxRenewals: 2, renewalDays: 3 });
    expect((await service.findAll({}))[0].fineEstimate).toBe(1500);
    expect((await service.returnLoan(10, staffUser)).fineAmount).toBe(1500);

    prisma.loan.findFirst.mockResolvedValue({ ...loanRow, renewalCount: 1, dueAt: new Date('2027-01-18T00:00:00Z') });
    expect((await service.extend(10, memberUser)).dueAt).toBe('2027-01-21');
  });
});

describe('LoansService.returnLoan', () => {
  it('mengembalikan buku tepat waktu dengan denda 0', async () => {
    const { service, prisma } = makeService();
    const res = await service.returnLoan(10, staffUser);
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
    const res = await service.returnLoan(10, staffUser);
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
    await expect(service.returnLoan(999, staffUser)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('409 jika buku sudah dikembalikan sebelumnya', async () => {
    const { service, prisma } = makeService();
    prisma.loan.findUnique.mockResolvedValue({ ...loanRow, status: 'RETURNED' });
    await expect(service.returnLoan(10, staffUser)).rejects.toBeInstanceOf(ConflictException);
  });

  it('anggota boleh mengembalikan pinjamannya sendiri', async () => {
    const { service, prisma } = makeService();
    const res = await service.returnLoan(10, memberUser); // loanRow.memberId === memberUser.id (4)
    expect(prisma.loan.update).toHaveBeenCalled();
    expect(res.status).toBe('RETURNED');
  });

  it('403 jika anggota mengembalikan pinjaman milik anggota lain', async () => {
    const { service, prisma } = makeService();
    prisma.loan.findUnique.mockResolvedValue({ ...loanRow, memberId: 99 });
    await expect(service.returnLoan(10, memberUser)).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.loan.update).not.toHaveBeenCalled();
  });

  it('staf boleh mengembalikan pinjaman anggota mana pun', async () => {
    const { service, prisma } = makeService();
    prisma.loan.findUnique.mockResolvedValue({ ...loanRow, memberId: 99 });
    await expect(service.returnLoan(10, staffUser)).resolves.toBeDefined();
  });
});

describe('LoansService.extend', () => {
  it('menambah tujuh hari dari jatuh tempo, termasuk ketika jatuh tempo hari ini', async () => {
    const { service, prisma } = makeService();
    const dueAt = new Date('2027-01-10T00:00:00Z');
    prisma.loan.findFirst.mockResolvedValue({ ...loanRow, dueAt });
    prisma.loan.update.mockResolvedValue({
      ...loanRow, renewalCount: 1, dueAt: new Date('2027-01-17T00:00:00Z'),
    });
    expect(await service.extend(10, memberUser)).toMatchObject({
      dueAt: '2027-01-17', renewalCount: 1, hasOtherReservation: false,
    });
    expect(prisma.loan.update).toHaveBeenCalledWith(expect.objectContaining({
      data: { dueAt: new Date('2027-01-17T00:00:00Z'), renewalCount: { increment: 1 } },
    }));
  });

  it.each([
    { renewalCount: 1 },
    { status: 'RETURNED' },
    { dueAt: new Date('2027-01-09T00:00:00Z') },
  ])('menolak syarat perpanjangan yang gagal %p', async (fields) => {
    const { service, prisma } = makeService();
    prisma.loan.findFirst.mockResolvedValue({ ...loanRow, ...fields });
    await expect(service.extend(10, memberUser)).rejects.toThrow(ConflictException);
    expect(prisma.loan.update).not.toHaveBeenCalled();
  });

  it('memblokir antrean anggota lain tanpa mengirim identitasnya', async () => {
    const { service, prisma } = makeService();
    prisma.loan.findFirst.mockResolvedValue(loanRow);
    prisma.bookReservation.findFirst.mockResolvedValue({ id: 87 });
    await expect(service.extend(10, memberUser)).rejects.toThrow(/reservasi/);
    prisma.loan.findMany.mockResolvedValue([{
      ...loanRow, book: { ...loanRow.book, bookReservations: [{ memberId: 99 }] },
    }]);
    const [view] = await service.findMine(memberUser, {});
    expect(view.hasOtherReservation).toBe(true);
    expect(view.book).not.toHaveProperty('bookReservations');
  });
});

describe('LoansService.payFine', () => {
  const returned = { ...loanRow, status: 'RETURNED', fineAmount: 2000, returnedAt: new Date() };
  it.each(['QRIS', 'VA', 'LOKET'] as const)('mengajukan %s dengan waktu server, belum lunas', async (method) => {
    const { service, prisma } = makeService();
    prisma.loan.updateMany.mockResolvedValue({ count: 1 });
    prisma.loan.findFirst.mockResolvedValue({ ...returned, fineSubmittedAt: new Date(), fineSubmittedMethod: method });
    expect(await service.payFine(10, { method }, memberUser)).toMatchObject({
      fineSubmittedAt: new Date().toISOString(), fineSubmittedMethod: method, finePaidAt: null, fineAmount: 2000,
    });
    expect(prisma.loan.updateMany).toHaveBeenCalledWith({
      where: { id: 10, memberId: 4, status: 'RETURNED', returnedAt: { not: null }, finePaidAt: null, fineSubmittedAt: null, fineAmount: { gt: 0 } },
      data: { fineSubmittedAt: new Date(), fineSubmittedMethod: method },
    });
  });
  it.each([loanRow, { ...returned, fineAmount: 0 }, { ...returned, finePaidAt: new Date() }, { ...returned, fineSubmittedAt: new Date() }])(
    'menolak denda berjalan, nol, lunas, atau sudah diajukan %#', async (row) => {
      const { service, prisma } = makeService();
      prisma.loan.updateMany.mockResolvedValue({ count: 0 });
      prisma.loan.findFirst.mockResolvedValue(row);
      await expect(service.payFine(10, { method: 'VA' }, memberUser)).rejects.toThrow(ConflictException);
    },
  );
  it('menolak transaksi milik orang lain', async () => {
    const { service, prisma } = makeService();
    prisma.loan.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.payFine(10, { method: 'VA' }, memberUser)).rejects.toThrow(NotFoundException);
    expect(prisma.loan.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 10, memberId: 4 } }));
  });
});

describe('LoansService.confirmFine', () => {
  const submitted = {
    ...loanRow, status: 'RETURNED', fineAmount: 2000, returnedAt: new Date(), fineSubmittedAt: new Date(), fineSubmittedMethod: 'VA',
  };

  it('melunasi dengan metode yang diajukan anggota', async () => {
    const { service, prisma } = makeService();
    prisma.loan.findUnique.mockResolvedValue(submitted);
    prisma.loan.updateMany.mockResolvedValue({ count: 1 });
    prisma.loan.findUniqueOrThrow.mockResolvedValue({ ...submitted, finePaidAt: new Date(), finePaymentMethod: 'VA' });
    expect(await service.confirmFine(10)).toMatchObject({ finePaidAt: new Date().toISOString(), finePaymentMethod: 'VA' });
    expect(prisma.loan.updateMany).toHaveBeenCalledWith({
      where: { id: 10, finePaidAt: null },
      data: { finePaidAt: new Date(), finePaymentMethod: 'VA' },
    });
  });

  it.each([{ ...submitted, fineSubmittedAt: null }, { ...submitted, finePaidAt: new Date() }])(
    'menolak yang belum diajukan atau sudah lunas %#', async (row) => {
      const { service, prisma } = makeService();
      prisma.loan.findUnique.mockResolvedValue(row);
      await expect(service.confirmFine(10)).rejects.toThrow(ConflictException);
      expect(prisma.loan.updateMany).not.toHaveBeenCalled();
    },
  );

  it('menolak bila petugas lain lebih dulu mengonfirmasi', async () => {
    const { service, prisma } = makeService();
    prisma.loan.findUnique.mockResolvedValue(submitted);
    prisma.loan.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.confirmFine(10)).rejects.toThrow(ConflictException);
  });

  it('menolak pinjaman yang tidak ada', async () => {
    const { service, prisma } = makeService();
    prisma.loan.findUnique.mockResolvedValue(null);
    await expect(service.confirmFine(10)).rejects.toThrow(NotFoundException);
  });
});

it('mengembalikan aturan database yang dipakai saat membuat pinjaman', async () => {
  const { service, prisma } = makeService({ durations: [5, 10], defaultDuration: 5, maxActiveLoans: 4 });
  expect(await service.rules()).toEqual({ ...RULES, durations: [5, 10], defaultDuration: 5, maxActiveLoans: 4 });
  await expect(service.create({ bookId: 1, durationDays: 7 }, memberUser)).rejects.toThrow(BadRequestException);
  expect(prisma.loan.create).not.toHaveBeenCalled();
});
