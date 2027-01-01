import { Controller, Get, Module } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { getLoanRules } from '../loans/loan-rules';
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

  @Get('info')
  @ApiOperation({ summary: 'Informasi profil, kontak, dan koordinat Open Library Telkom University' })
  info() {
    return this.prisma.libraryInfo.findUniqueOrThrow({ where: { id: 1 }, omit: { id: true, updatedAt: true } });
  }

  @Get('loan-rules')
  @ApiOperation({ summary: 'Aturan peminjaman: denda, pilihan durasi, batas pinjaman, dan perpanjangan' })
  loanRules() {
    return getLoanRules(this.prisma);
  }
}

@Module({ controllers: [LibraryController] })
export class LibraryModule {}
