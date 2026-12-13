import { Controller, Get, Module } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('Library')
@ApiBearerAuth()
@Controller('library')
export class LibraryController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('stats')
  @ApiOperation({ summary: 'Statistik umum perpustakaan untuk beranda' })
  async stats() {
    const [titles, copies, members, activeLoans, rooms] = await Promise.all([
      this.prisma.book.count({ where: { inCatalog: true } }),
      this.prisma.book.aggregate({ where: { inCatalog: true }, _sum: { totalCopies: true } }),
      this.prisma.user.count({ where: { role: 'MEMBER', isActive: true } }),
      this.prisma.loan.count({ where: { status: 'ACTIVE' } }),
      this.prisma.room.count({ where: { isActive: true } }),
    ]);
    return { titles, copies: copies._sum.totalCopies ?? 0, members, activeLoans, rooms };
  }
}

@Module({ controllers: [LibraryController] })
export class LibraryModule {}
