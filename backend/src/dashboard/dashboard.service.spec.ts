import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { DashboardService } from './dashboard.service';

describe('DashboardService', () => {
  let service: DashboardService;
  const prisma = {
    loanRules: { findUniqueOrThrow: jest.fn() },
    loan: {
      count: jest.fn(),
      findMany: jest.fn(),
      groupBy: jest.fn(),
    },
    reservation: {
      count: jest.fn(),
      findMany: jest.fn(),
    },
    user: {
      count: jest.fn(),
    },
    book: {
      count: jest.fn(),
      findMany: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma.loanRules.findUniqueOrThrow.mockResolvedValue({ finePerDay: 500 });
    const moduleRef = await Test.createTestingModule({
      providers: [DashboardService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = moduleRef.get(DashboardService);
  });

  function mockDashboardQueries() {
    prisma.loan.count
      .mockResolvedValueOnce(8) // activeLoans
      .mockResolvedValueOnce(4); // overdue
    prisma.reservation.count.mockResolvedValueOnce(3); // pendingReservations
    prisma.user.count
      .mockResolvedValueOnce(12) // activeMembers
      .mockResolvedValueOnce(7) // totalStaff
      .mockResolvedValueOnce(6); // activeStaff
    prisma.book.count.mockResolvedValueOnce(13); // totalBooks

    // weeklyLoans (call 1) & dueRows (call 2)
    prisma.loan.findMany
      .mockResolvedValueOnce([
        {
          borrowedAt: new Date('2026-12-13T00:00:00.000Z'),
          returnedAt: null,
        },
        {
          borrowedAt: new Date('2026-12-11T00:00:00.000Z'),
          returnedAt: new Date('2026-12-13T00:00:00.000Z'),
        },
      ])
      .mockResolvedValueOnce([
        {
          id: 1,
          bookId: 4,
          dueAt: new Date('2026-12-10T00:00:00.000Z'),
          book: { title: 'Cantik Itu Luka' },
          member: { name: 'Salsabila Rahma' },
        },
      ]);

    prisma.reservation.findMany.mockResolvedValueOnce([
      {
        id: 10,
        date: new Date('2026-12-14T00:00:00.000Z'),
        people: 6,
        purpose: 'Diskusi tugas besar',
        requester: { name: 'Nadia Putri' },
        room: { name: 'Meeting Room A' },
        slot: { startTime: '10:00', endTime: '12:00' },
      },
    ]);

    prisma.loan.groupBy.mockResolvedValueOnce([{ bookId: 4, _count: { _all: 5 } }]);
    prisma.book.findMany.mockResolvedValueOnce([
      { id: 4, title: 'Cantik Itu Luka', author: 'Eka Kurniawan', coverType: 'IMAGE', coverKey: 'CL' },
    ]);
  }

  it('menghitung statistik, grafik 7 hari, jatuh tempo + denda, reservasi menunggu, dan buku populer', async () => {
    // Arrange
    mockDashboardQueries();
    const fixedNow = new Date('2026-12-13T05:00:00.000Z'); // 2026-12-13 12:00 WIB

    // Act
    const summary = await service.getSummary({ now: fixedNow });

    // Assert
    expect(summary.stats).toEqual({
      activeLoans: 8,
      overdue: 4,
      pendingReservations: 3,
      activeMembers: 12,
      totalBooks: 13,
      totalStaff: 7,
      activeStaff: 6,
    });
    expect(summary.weeklyFlow).toHaveLength(7);
    expect(summary.weeklyFlow[6]).toEqual({ date: '2026-12-13', borrowed: 1, returned: 1 });
    expect(summary.pendingReservations[0]).toMatchObject({
      id: 10,
      name: 'Nadia Putri',
      room: 'Meeting Room A',
      dayOffset: 1,
      time: '10:00–12:00',
    });
    expect(summary.dueLoans[0]).toMatchObject({
      id: 1,
      title: 'Cantik Itu Luka',
      dueOffset: -3,
      lateDays: 3,
      fineEstimate: 1500,
    });
    expect(summary.topBooks[0]).toMatchObject({
      bookId: 4,
      title: 'Cantik Itu Luka',
      count: 5,
    });
  });

  it('memakai cache TTL selama 30 detik dan melewati cache saat refresh=true', async () => {
    // Arrange
    mockDashboardQueries();
    const t0 = new Date('2026-12-13T05:00:00.000Z');

    // Act 1: panggilan pertama menyentuh DB
    await service.getSummary({ now: t0 });
    expect(prisma.loan.count).toHaveBeenCalledTimes(2);

    // Act 2: 5 detik kemudian -> dilayani dari cache (tanpa query baru)
    await service.getSummary({ now: new Date(t0.getTime() + 5_000) });
    expect(prisma.loan.count).toHaveBeenCalledTimes(2);

    // Act 3: refresh=true -> hitung ulang dari DB
    mockDashboardQueries();
    await service.getSummary({ refresh: true, now: new Date(t0.getTime() + 5_000) });
    expect(prisma.loan.count).toHaveBeenCalledTimes(4);
  });
});
