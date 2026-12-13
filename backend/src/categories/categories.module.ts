import { Controller, Get, Module } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('Categories')
@ApiBearerAuth()
@Controller('categories')
export class CategoriesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: 'Daftar kategori beserta jumlah judul buku di katalog' })
  async findAll() {
    const rows = await this.prisma.category.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { books: { where: { inCatalog: true } } } } },
    });
    return rows.map((c) => ({ id: c.id, name: c.name, bookCount: c._count.books }));
  }
}

@Module({ controllers: [CategoriesController] })
export class CategoriesModule {}
