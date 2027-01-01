import { LIBRARY_INFO, LibraryController } from './library.module';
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

  it('mengembalikan informasi lokasi dan koordinat Open Library Telkom University', () => {
    const controller = new LibraryController({} as PrismaService);
    const info = controller.info();

    expect(info).toEqual(LIBRARY_INFO);
    expect(info.name).toBe('Open Library Telkom University');
    expect(info.radiusMeters).toBe(50);
  });
});
