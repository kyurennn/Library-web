import { PrismaService } from '../prisma/prisma.service';
import { MembersService } from './members.service';

describe('MembersService.findAll', () => {
  it('menampilkan daftar member beserta activeLoans dan sisa kuota tanpa passwordHash', async () => {
    const prisma = {
      loanRules: { findUniqueOrThrow: jest.fn().mockResolvedValue({ maxActiveLoans: 4 }) },
      user: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 4,
            name: 'Raka',
            username: 'raka',
            email: 'raka@test.id',
            memberCode: 'LIB-2026-0142',
            isActive: true,
            createdAt: new Date('2026-01-01T00:00:00Z'),
          },
          {
            id: 5,
            name: 'Sinta',
            username: 'sinta',
            email: 'sinta@test.id',
            memberCode: 'LIB-2026-0143',
            isActive: true,
            createdAt: new Date('2026-01-02T00:00:00Z'),
          },
        ]),
      },
      loan: {
        groupBy: jest.fn().mockResolvedValue([{ memberId: 4, _count: { _all: 2 } }]),
      },
    };

    const service = new MembersService(prisma as unknown as PrismaService);
    const result = await service.findAll();

    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({
      id: 4,
      activeLoans: 2,
      maxActiveLoans: 4,
      remainingQuota: 2,
    });
    expect(result[1]).toMatchObject({
      id: 5,
      activeLoans: 0,
      maxActiveLoans: 4,
      remainingQuota: 4,
    });
  });
});

