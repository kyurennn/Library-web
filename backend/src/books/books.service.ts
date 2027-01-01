import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { assertEbookUrl, readEbook } from './ebook';
import { Prisma } from '../generated/prisma/client';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { parseDateOnly } from '../common/utils/date.util';
import { PrismaService } from '../prisma/prisma.service';
import { toBookView } from './book.view';
import { BookQueryDto, BookSort, CreateBookDto, UpdateBookDto } from './dto/book.dto';

const ORDER: Record<BookSort, Prisma.BookOrderByWithRelationInput[]> = {
  [BookSort.TITLE]: [{ title: 'asc' }, { id: 'asc' }],
  [BookSort.NEWEST]: [{ createdAt: 'desc' }, { id: 'desc' }],
  [BookSort.YEAR]: [{ publishYear: 'desc' }, { title: 'asc' }],
};

@Injectable()
export class BooksService {
  constructor(private readonly prisma: PrismaService) {}

  /** Jumlah pinjaman aktif per buku untuk daftar id tertentu (satu query, bukan N+1). */
  private async activeLoanCounts(bookIds: number[]): Promise<Map<number, number>> {
    if (bookIds.length === 0) return new Map();
    const rows = await this.prisma.loan.groupBy({
      by: ['bookId'],
      where: { bookId: { in: bookIds }, status: 'ACTIVE' },
      _count: { _all: true },
    });
    return new Map(rows.map((r) => [r.bookId, r._count._all]));
  }

  buildWhere(query: BookQueryDto, user: AuthUser): Prisma.BookWhereInput {
    const isMember = user.role === 'MEMBER';
    const where: Prisma.BookWhereInput = {};
    // Anggota hanya melihat buku yang tampil di katalog; staf/admin boleh memfilter sendiri.
    if (isMember) where.inCatalog = true;
    else if (query.inCatalog !== undefined) where.inCatalog = query.inCatalog === 'true';
    if (query.categoryId) where.categoryId = query.categoryId;
    if (query.featured === 'true') where.featured = true;
    if (query.search) {
      const contains = { contains: query.search, mode: 'insensitive' as const };
      where.OR = [{ title: contains }, { author: contains }, { isbn: contains }, { genre: contains }];
    }
    return where;
  }

  async findAll(query: BookQueryDto, user: AuthUser) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 12;
    const where = this.buildWhere(query, user);
    const [total, books] = await Promise.all([
      this.prisma.book.count({ where }),
      this.prisma.book.findMany({
        where,
        include: { category: true },
        orderBy: ORDER[query.sort ?? BookSort.TITLE],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);
    const counts = await this.activeLoanCounts(books.map((b) => b.id));
    return {
      data: books.map((b) => toBookView(b, counts.get(b.id) ?? 0)),
      meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async findOne(id: number, user: AuthUser) {
    const book = await this.prisma.book.findUnique({ where: { id }, include: { category: true } });
    // Buku yang disembunyikan dari katalog dibalas 404 untuk anggota (bukan 403) agar keberadaannya tidak bocor.
    if (!book || (user.role === 'MEMBER' && !book.inCatalog)) throw new NotFoundException('Buku tidak ditemukan.');
    const counts = await this.activeLoanCounts([id]);
    return toBookView(book, counts.get(id) ?? 0);
  }

  async ebook(id: number, user: AuthUser) {
    if (id < 1 || id > 2147483647) throw new NotFoundException('Buku tidak ditemukan.');
    const book = await this.prisma.book.findUnique({
      where: { id },
      select: { inCatalog: true, ebookUrl: true },
    });
    if (!book?.ebookUrl || (user.role === 'MEMBER' && !book.inCatalog)) {
      throw new NotFoundException('E-book belum tersedia.');
    }
    return readEbook(book.ebookUrl);
  }

  async create(dto: CreateBookDto) {
    assertEbookUrl(dto.ebookUrl);
    await this.assertCategory(dto.categoryId);
    const { publishedAt, coverStyle, ...rest } = dto;
    const book = await this.prisma.book.create({
      data: {
        ...rest,
        publishedAt: publishedAt ? parseDateOnly(publishedAt) : undefined,
        coverStyle: coverStyle as Prisma.InputJsonValue | undefined,
      },
      include: { category: true },
    });
    return toBookView(book, 0);
  }

  async update(id: number, dto: UpdateBookDto) {
    assertEbookUrl(dto.ebookUrl);
    const existing = await this.prisma.book.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Buku tidak ditemukan.');
    if (dto.categoryId !== undefined) await this.assertCategory(dto.categoryId);

    const active = (await this.activeLoanCounts([id])).get(id) ?? 0;
    if (dto.totalCopies !== undefined && dto.totalCopies < active) {
      throw new ConflictException(`Jumlah eksemplar tidak boleh kurang dari pinjaman aktif (${active}).`);
    }

    const { publishedAt, coverStyle, ...rest } = dto;
    const book = await this.prisma.book.update({
      where: { id },
      data: {
        ...rest,
        ...(publishedAt !== undefined ? { publishedAt: parseDateOnly(publishedAt) } : {}),
        ...(coverStyle !== undefined ? { coverStyle: coverStyle as Prisma.InputJsonValue } : {}),
      },
      include: { category: true },
    });
    return toBookView(book, active);
  }

  async remove(id: number) {
    const existing = await this.prisma.book.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Buku tidak ditemukan.');
    const loans = await this.prisma.loan.count({ where: { bookId: id } });
    if (loans > 0) {
      throw new ConflictException('Buku ini memiliki riwayat peminjaman dan tidak dapat dihapus. Sembunyikan dari katalog saja.');
    }
    await this.prisma.book.delete({ where: { id } });
  }

  private async assertCategory(id: number) {
    if (!(await this.prisma.category.findUnique({ where: { id } }))) throw new NotFoundException('Kategori tidak ditemukan.');
  }
}
