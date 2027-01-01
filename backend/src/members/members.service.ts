import { Injectable } from '@nestjs/common';
import { getLoanRules } from '../loans/loan-rules';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class MembersService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    const [members, activeCounts, { maxActiveLoans }] = await Promise.all([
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
      getLoanRules(this.prisma),
    ]);

    const countMap = new Map(activeCounts.map((row) => [row.memberId, row._count._all]));

    return members.map((member) => {
      const activeLoans = countMap.get(member.id) ?? 0;
      return {
        ...member,
        activeLoans,
        maxActiveLoans,
        remainingQuota: Math.max(0, maxActiveLoans - activeLoans),
      };
    });
  }
}

