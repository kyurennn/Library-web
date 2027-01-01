import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { availableCopies } from '../books/book.view';
import { PrismaService } from '../prisma/prisma.service';
import { lockBook } from '../loans/book-lock';
import { bookReservationInclude, toBookReservationView } from './book-reservation.view';

@Injectable()
export class BookReservationsService {
  constructor(private readonly prisma: PrismaService) {}

  async mine(memberId: number) {
    const rows = await this.prisma.bookReservation.findMany({
      where: { memberId },
      include: bookReservationInclude,
      orderBy: { id: 'desc' },
    });
    return rows.map(toBookReservationView);
  }

  async create(memberId: number, bookId: number) {
    return this.prisma.$transaction(async (tx) => {
      await lockBook(tx, bookId);
      const book = await tx.book.findUnique({
        where: { id: bookId },
        select: { inCatalog: true, status: true, totalCopies: true },
      });
      if (!book?.inCatalog) throw new NotFoundException('Buku tidak ditemukan.');
      const active = await tx.loan.count({ where: { bookId, status: 'ACTIVE' } });
      if (availableCopies(book, active) > 0) {
        throw new ConflictException('Buku masih tersedia. Silakan ajukan peminjaman.');
      }
      const loan = await tx.loan.findFirst({
        where: { memberId, bookId, status: 'ACTIVE' },
        select: { id: true },
      });
      if (loan) {
        throw new ConflictException('Kamu sedang meminjam buku ini.');
      }
      const existing = await tx.bookReservation.findUnique({
        where: { memberId_bookId: { memberId, bookId } },
        select: { id: true },
      });
      if (existing) {
        throw new ConflictException('Kamu sudah masuk antrean buku ini.');
      }
      const row = await tx.bookReservation.create({
        data: { memberId, bookId },
        include: bookReservationInclude,
      });
      return toBookReservationView(row);
    });
  }

  async cancel(memberId: number, id: number) {
    if (id < 1 || id > 2147483647) throw new BadRequestException('ID reservasi tidak valid.');
    await this.prisma.$transaction(async (tx) => {
      const row = await tx.bookReservation.findFirst({ where: { id, memberId } });
      if (!row) throw new NotFoundException('Reservasi tidak ditemukan.');
      await lockBook(tx, row.bookId);
      const { count } = await tx.bookReservation.deleteMany({ where: { id, memberId } });
      if (!count) throw new NotFoundException('Reservasi tidak ditemukan.');
    });
  }
}
