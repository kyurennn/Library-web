import type { Prisma } from '../generated/prisma/client';

/** Aturan pinjam dari tabel loan_rules. Barisnya (id = 1) dibuat oleh migrasi. */
export const getLoanRules = (db: Pick<Prisma.TransactionClient, 'loanRules'>) =>
  db.loanRules.findUniqueOrThrow({ where: { id: 1 }, omit: { id: true, updatedAt: true } });
