import { Injectable } from '@nestjs/common';
import { addDays, diffDays, toDateOnly, todayLocal } from '../common/utils/date.util';
import { getLoanRules } from '../loans/loan-rules';
import { PrismaService } from '../prisma/prisma.service';

const CACHE_TTL_MS = 30_000; // Optimasi W12: cache statistik 30 detik agar DB tidak menghitung ulang terus

export interface DashboardSummary {
  stats: {
    activeLoans: number;
    overdue: number;
    pendingReservations: number;
    activeMembers: number;
    totalBooks: number;
    totalStaff: number;
    activeStaff: number;
  };
  weeklyFlow: { date: string; borrowed: number; returned: number }[];
  pendingReservations: {
    id: number;
    name: string;
    room: string;
    date: string;
    dayOffset: number;
    time: string;
    people: number;
    purpose: string;
  }[];
  dueLoans: {
    id: number;
    bookId: number;
    title: string;
    borrower: string;
    dueAt: string;
    dueOffset: number;
    lateDays: number;
    fineEstimate: number;
  }[];
  topBooks: {
    id: number;
    bookId: number;
    title: string;
    author: string;
    coverType: string;
    coverKey: string | null;
    count: number;
  }[];
  generatedAt: string;
}

@Injectable()
export class DashboardService {
  private cache: { value: DashboardSummary; expiresAt: number } | null = null;

  constructor(private readonly prisma: PrismaService) {}

  clearCache() {
    this.cache = null;
  }

  async getSummary(options: { refresh?: boolean; now?: Date } = {}): Promise<DashboardSummary> {
    const now = options.now ?? new Date();
    if (!options.refresh && this.cache && this.cache.expiresAt > now.getTime()) {
      return this.cache.value;
    }

    const today = todayLocal(now);
    const weekStart = addDays(today, -6);
    const tomorrow = addDays(today, 1);

    const [
      activeLoans,
      overdue,
      pendingCount,
      activeMembers,
      totalBooks,
      totalStaff,
      activeStaff,
      weeklyLoans,
      pendingRows,
      dueRows,
      topGrouped,
      { finePerDay },
    ] = await Promise.all([
      this.prisma.loan.count({ where: { status: 'ACTIVE' } }),
      this.prisma.loan.count({ where: { status: 'ACTIVE', dueAt: { lt: today } } }),
      this.prisma.reservation.count({ where: { status: 'PENDING' } }),
      this.prisma.user.count({ where: { role: 'MEMBER', isActive: true } }),
      this.prisma.book.count({ where: { inCatalog: true } }),
      this.prisma.user.count({ where: { role: { in: ['STAFF', 'ADMIN'] } } }),
      this.prisma.user.count({ where: { role: { in: ['STAFF', 'ADMIN'] }, isActive: true } }),
      this.prisma.loan.findMany({
        where: {
          OR: [
            { borrowedAt: { gte: weekStart, lt: tomorrow } },
            { returnedAt: { gte: weekStart, lt: tomorrow } },
          ],
        },
        select: { borrowedAt: true, returnedAt: true },
      }),
      this.prisma.reservation.findMany({
        where: { status: 'PENDING' },
        orderBy: [{ date: 'asc' }, { slot: { sortOrder: 'asc' } }],
        take: 5,
        select: {
          id: true,
          date: true,
          people: true,
          purpose: true,
          requester: { select: { name: true } },
          room: { select: { name: true } },
          slot: { select: { startTime: true, endTime: true } },
        },
      }),
      this.prisma.loan.findMany({
        where: { status: 'ACTIVE' },
        orderBy: { dueAt: 'asc' },
        take: 5,
        select: {
          id: true,
          bookId: true,
          dueAt: true,
          book: { select: { title: true } },
          member: { select: { name: true } },
        },
      }),
      this.prisma.loan.groupBy({
        by: ['bookId'],
        _count: { _all: true },
        orderBy: { _count: { bookId: 'desc' } },
        take: 5,
      }),
      getLoanRules(this.prisma),
    ]);

    // 7 hari terakhir (today-6 s/d today) dihitung dari satu query (tanpa loop query ke DB)
    const flowMap = new Map<string, { borrowed: number; returned: number }>();
    const flowDates: string[] = [];
    for (let i = -6; i <= 0; i++) {
      const key = toDateOnly(addDays(today, i));
      flowDates.push(key);
      flowMap.set(key, { borrowed: 0, returned: 0 });
    }
    for (const loan of weeklyLoans) {
      const bKey = toDateOnly(loan.borrowedAt);
      const bBucket = flowMap.get(bKey);
      if (bBucket) bBucket.borrowed += 1;
      if (loan.returnedAt) {
        const rKey = toDateOnly(loan.returnedAt);
        const rBucket = flowMap.get(rKey);
        if (rBucket) rBucket.returned += 1;
      }
    }
    const weeklyFlow = flowDates.map((date) => ({
      date,
      ...flowMap.get(date)!,
    }));

    // Ambil detail buku populer sekaligus dalam satu query (cegah N+1)
    const topBookIds = topGrouped.map((g) => g.bookId);
    const topBookRows = topBookIds.length
      ? await this.prisma.book.findMany({
          where: { id: { in: topBookIds } },
          select: { id: true, title: true, author: true, coverType: true, coverKey: true },
        })
      : [];
    const bookById = new Map(topBookRows.map((b) => [b.id, b]));
    const topBooks = topGrouped
      .map((g) => {
        const b = bookById.get(g.bookId);
        if (!b) return null;
        return {
          id: b.id,
          bookId: b.id,
          title: b.title,
          author: b.author,
          coverType: b.coverType,
          coverKey: b.coverKey,
          count: g._count._all,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const summary: DashboardSummary = {
      stats: {
        activeLoans,
        overdue,
        pendingReservations: pendingCount,
        activeMembers,
        totalBooks,
        totalStaff,
        activeStaff,
      },
      weeklyFlow,
      pendingReservations: pendingRows.map((r) => ({
        id: r.id,
        name: r.requester.name,
        room: r.room.name,
        date: toDateOnly(r.date),
        dayOffset: diffDays(r.date, today),
        time: `${r.slot.startTime}–${r.slot.endTime}`,
        people: r.people,
        purpose: r.purpose,
      })),
      dueLoans: dueRows.map((l) => {
        const dueOffset = diffDays(l.dueAt, today);
        const lateDays = dueOffset < 0 ? -dueOffset : 0;
        return {
          id: l.id,
          bookId: l.bookId,
          title: l.book.title,
          borrower: l.member.name,
          dueAt: toDateOnly(l.dueAt),
          dueOffset,
          lateDays,
          fineEstimate: lateDays * finePerDay,
        };
      }),
      topBooks,
      generatedAt: now.toISOString(),
    };

    this.cache = { value: summary, expiresAt: now.getTime() + CACHE_TTL_MS };
    return summary;
  }
}
