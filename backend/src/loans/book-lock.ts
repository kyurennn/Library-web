import { BadRequestException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client';

// Semua perubahan stok, antrean, dan perpanjangan diserialisasi per buku.
export async function lockBook(tx: Prisma.TransactionClient, bookId: number) {
  if (bookId < 1 || bookId > 2147483647) throw new BadRequestException('ID buku tidak valid.');
  await tx.$queryRaw`SELECT id FROM books WHERE id = ${bookId} FOR UPDATE`;
}
