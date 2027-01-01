import { Controller, Get, Module } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';

// Informasi resmi lokasi dan kontak Open Library Telkom University
export const LIBRARY_INFO = {
  name: 'Open Library Telkom University',
  subtitle: 'Gedung Manterawu Lantai 5',
  code: '3204122D00000002',
  category: 'Perpustakaan Pusat',
  address: 'Jl. Telekomunikasi No. 1, Terusan Buah Batu, Bandung 40257 Indonesia',
  shortAddress: 'Gedung Manterawu Lt. 5, Jl. Telekomunikasi No. 1, Bandung 40257',
  openingHours: 'Senin – Jumat • 08.00 – 19.30 WIB',
  phone: '+62 22 7566 456',
  email: 'library@telkomuniversity.ac.id',
  facilities: ['Ruang Baca', 'Wi-Fi', 'Ruang Diskusi', 'E-Katalog'],
  about:
    'Perpustakaan pusat Telkom University di Gedung Manterawu Lantai 5 dengan koleksi cetak, digital, ruang baca, dan ruang diskusi untuk sivitas akademika.',
  latitude: -6.97144,
  longitude: 107.63201,
  radiusMeters: 50,
} as const;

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
    return LIBRARY_INFO;
  }
}

@Module({ controllers: [LibraryController] })
export class LibraryModule {}
