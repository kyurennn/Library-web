import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

const MAX_ACTIVE_LOANS = 3;

@Injectable()
export class MembersService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    const [members, activeCounts] = await Promise.all([
      this.prisma.user.findMany({
        where: { role: 'MEMBER' },
        select: {
          id: true,
          name: true,
          username: true,
          email: true,
          memberCode: true,
          isActive: true,
          createdAt: true,
        },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
      }),
      this.prisma.loan.groupBy({
        by: ['memberId'],
        where: { status: 'ACTIVE' },
        _count: { _all: true },
      }),
    ]);

    const countMap = new Map(activeCounts.map((row) => [row.memberId, row._count._all]));

    return members.map((member) => {
      const activeLoans = countMap.get(member.id) ?? 0;
      return {
        ...member,
        activeLoans,
        maxActiveLoans: MAX_ACTIVE_LOANS,
        remainingQuota: Math.max(0, MAX_ACTIVE_LOANS - activeLoans),
      };
    });
  }
}

