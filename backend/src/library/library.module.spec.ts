import { LibraryController } from './library.module';
import type { PrismaService } from '../prisma/prisma.service';

describe('LibraryController', () => {
  it('mengembalikan statistik umum perpustakaan', async () => {
    const prisma = {
      book: {
        count: jest.fn().mockResolvedValue(13),
        aggregate: jest.fn().mockResolvedValue({ _sum: { totalCopies: 38 } }),
      },
      user: { count: jest.fn().mockResolvedValue(15) },
      loan: { count: jest.fn().mockResolvedValue(6) },
      room: { count: jest.fn().mockResolvedValue(5) },
    };

    const controller = new LibraryController(prisma as unknown as PrismaService);
    const stats = await controller.stats();

    expect(stats).toEqual({
      titles: 13,
      copies: 38,
      members: 15,
      activeLoans: 6,
      rooms: 5,
    });
  });

  it('membaca info dan aturan pinjam dari database tanpa kolom internal', async () => {
    const prisma = {
      libraryInfo: { findUniqueOrThrow: jest.fn().mockResolvedValue({ name: 'Perpustakaan' }) },
      loanRules: { findUniqueOrThrow: jest.fn().mockResolvedValue({ finePerDay: 500 }) },
    };
    const controller = new LibraryController(prisma as unknown as PrismaService);
    const query = { where: { id: 1 }, omit: { id: true, updatedAt: true } };

    await expect(controller.info()).resolves.toEqual({ name: 'Perpustakaan' });
    await expect(controller.loanRules()).resolves.toEqual({ finePerDay: 500 });
    expect(prisma.libraryInfo.findUniqueOrThrow).toHaveBeenCalledWith(query);
    expect(prisma.loanRules.findUniqueOrThrow).toHaveBeenCalledWith(query);
  });
});
