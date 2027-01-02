import type { Book, Category } from '../generated/prisma/client';
import { toDateOnly } from '../common/utils/date.util';

export type BookWithCategory = Book & { category: Category };

/** Eksemplar tersedia = total - pinjaman aktif (tidak pernah negatif). Buku UNAVAILABLE dianggap 0. */
export function availableCopies(book: Pick<Book, 'totalCopies' | 'status'>, activeLoans: number): number {
  if (book.status !== 'AVAILABLE') return 0;
  return Math.max(0, book.totalCopies - activeLoans);
}

export function toBookView(book: BookWithCategory, activeLoans: number) {
  return {
    id: book.id,
    title: book.title,
    hasEbook: Boolean(book.ebookUrl),
    author: book.author,
    isbn: book.isbn,
    category: { id: book.category.id, name: book.category.name },
    genre: book.genre,
    publishYear: book.publishYear,
    publishedAt: book.publishedAt ? toDateOnly(book.publishedAt) : null,
    shelf: book.shelf,
    locationDetail: book.locationDetail,
    synopsis: book.synopsis,
    totalCopies: book.totalCopies,
    activeLoans,
    availableCopies: availableCopies(book, activeLoans),
    status: book.status,
    inCatalog: book.inCatalog,
    featured: book.featured,
    coverUrl: book.coverUrl,
    cover: { type: book.coverType, key: book.coverKey, url: book.coverUrl, style: book.coverStyle },
  };
}
