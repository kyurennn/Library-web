import type { Prisma } from '../generated/prisma/client';
import { diffDays, toDateOnly, todayLocal } from '../common/utils/date.util';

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
      // Satu anggota hanya bisa mengantre sekali untuk buku yang sama.
      bookReservations: { select: { memberId: true }, take: 2 },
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

export function toLoanView(loan: LoanWithDetails, finePerDay: number, now: Date = new Date()) {
  const referenceDate =
    loan.status === 'RETURNED' && loan.returnedAt ? todayLocal(loan.returnedAt) : todayLocal(now);
  const lateDays = Math.max(0, diffDays(referenceDate, loan.dueAt));
  const fineEstimate = loan.status === 'RETURNED' ? loan.fineAmount : lateDays * finePerDay;

  // Jangan kirim identitas anggota lain ke peminjam.
  const { bookReservations = [], ...book } = loan.book;
  return {
    id: loan.id,
    bookId: loan.bookId,
    memberId: loan.memberId,
    handledById: loan.handledById,
    book,
    renewalCount: loan.renewalCount,
    hasOtherReservation: bookReservations.some((r) => r.memberId !== loan.memberId),
    member: loan.member,
    handledBy: loan.handledBy,
    borrowedAt: toDateOnly(loan.borrowedAt),
    durationDays: loan.durationDays,
    dueAt: toDateOnly(loan.dueAt),
    returnedAt: loan.returnedAt ? toDateOnly(loan.returnedAt) : null,
    status: loan.status,
    lateDays,
    fineAmount: loan.fineAmount,
    finePaidAt: loan.finePaidAt?.toISOString() ?? null,
    finePaymentMethod: loan.finePaymentMethod ?? null,
    fineSubmittedAt: loan.fineSubmittedAt?.toISOString() ?? null,
    fineSubmittedMethod: loan.fineSubmittedMethod ?? null,
    fineEstimate,
  };
}
