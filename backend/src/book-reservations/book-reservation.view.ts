import { toBookView } from '../books/book.view';
import type { Prisma } from '../generated/prisma/client';

export const bookReservationInclude = {
  book: {
    include: {
      category: true,
      _count: { select: { loans: { where: { status: 'ACTIVE' } } } },
      bookReservations: { select: { id: true } },
    },
  },
} satisfies Prisma.BookReservationInclude;

export function toBookReservationView(row: Prisma.BookReservationGetPayload<{ include: typeof bookReservationInclude }>) {
  const { book, id, memberId, createdAt } = row;
  return {
    id,
    memberId,
    createdAt,
    // Nomor antrean ikut maju saat reservasi sebelumnya dibatalkan atau dipenuhi.
    position: book.bookReservations.filter((r) => r.id < id).length + 1,
    book: toBookView(book, book._count.loans),
  };
}
