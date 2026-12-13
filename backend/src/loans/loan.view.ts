import type { Prisma } from '../generated/prisma/client';
import { diffDays, toDateOnly, todayLocal } from '../common/utils/date.util';

export const FINE_PER_DAY = 1000;

export const loanInclude = {
  book: {
    select: {
      id: true,
      title: true,
      author: true,
      shelf: true,
      coverType: true,
      coverKey: true,
      coverUrl: true,
    },
  },
  member: {
    select: {
      id: true,
      name: true,
      username: true,
      memberCode: true,
    },
  },
  handledBy: {
    select: {
      id: true,
      name: true,
      staffCode: true,
    },
  },
} satisfies Prisma.LoanInclude;

export type LoanWithDetails = Prisma.LoanGetPayload<{ include: typeof loanInclude }>;

export function toLoanView(loan: LoanWithDetails, now: Date = new Date()) {
  const referenceDate =
    loan.status === 'RETURNED' && loan.returnedAt ? todayLocal(loan.returnedAt) : todayLocal(now);
  const lateDays = Math.max(0, diffDays(referenceDate, loan.dueAt));
  const fineEstimate = loan.status === 'RETURNED' ? loan.fineAmount : lateDays * FINE_PER_DAY;

  return {
    id: loan.id,
    bookId: loan.bookId,
    memberId: loan.memberId,
    handledById: loan.handledById,
    book: loan.book,
    member: loan.member,
    handledBy: loan.handledBy,
    borrowedAt: toDateOnly(loan.borrowedAt),
    durationDays: loan.durationDays,
    dueAt: toDateOnly(loan.dueAt),
    returnedAt: loan.returnedAt ? toDateOnly(loan.returnedAt) : null,
    status: loan.status,
    lateDays,
    fineAmount: loan.fineAmount,
    fineEstimate,
  };
}

