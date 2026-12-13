import { ConflictException, NotFoundException } from '@nestjs/common';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { BooksService } from './books.service';

const member: AuthUser = { id: 1, username: 'm', name: 'M', email: 'm@t.id', role: 'MEMBER' };
const staff: AuthUser = { ...member, id: 2, role: 'STAFF' };

function makeService(overrides: Record<string, unknown> = {}) {
  const prisma: any = {
    book: { findUnique: jest.fn(), update: jest.fn(), delete: jest.fn(), create: jest.fn(), count: jest.fn(), findMany: jest.fn() },
    category: { findUnique: jest.fn().mockResolvedValue({ id: 1 }) },
    loan: { count: jest.fn().mockResolvedValue(0), groupBy: jest.fn().mockResolvedValue([]) },
    ...overrides,
  };
  return { prisma, service: new BooksService(prisma) };
}

describe('BooksService.buildWhere', () => {
  const { service } = makeService();
  it('anggota selalu dibatasi inCatalog=true, walau meminta false', () => {
    expect(service.buildWhere({ inCatalog: 'false' }, member)).toMatchObject({ inCatalog: true });
  });
  it('staf boleh memfilter inCatalog', () => {
    expect(service.buildWhere({ inCatalog: 'false' }, staff)).toMatchObject({ inCatalog: false });
    expect(service.buildWhere({}, staff)).not.toHaveProperty('inCatalog');
  });
  it('pencarian mencakup judul, penulis, ISBN, dan genre tanpa peka huruf besar', () => {
    const where = service.buildWhere({ search: 'laskar' }, staff);
    expect(where.OR).toHaveLength(4);
    expect(JSON.stringify(where.OR)).toContain('insensitive');
  });
});

describe('BooksService.findOne', () => {
  it('buku tersembunyi dibalas 404 untuk anggota', async () => {
    const { prisma, service } = makeService();
    prisma.book.findUnique.mockResolvedValue({ id: 9, inCatalog: false });
    await expect(service.findOne(9, member)).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('BooksService.update', () => {
  it('menolak totalCopies di bawah jumlah pinjaman aktif (409)', async () => {
    const { prisma, service } = makeService();
    prisma.book.findUnique.mockResolvedValue({ id: 1 });
    prisma.loan.groupBy.mockResolvedValue([{ bookId: 1, _count: { _all: 3 } }]);
    await expect(service.update(1, { totalCopies: 2 })).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.book.update).not.toHaveBeenCalled();
  });
  it('404 bila buku tidak ada', async () => {
    const { prisma, service } = makeService();
    prisma.book.findUnique.mockResolvedValue(null);
    await expect(service.update(1, { title: 'x' })).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('BooksService.remove', () => {
  it('menolak menghapus buku yang punya riwayat pinjam (409)', async () => {
    const { prisma, service } = makeService();
    prisma.book.findUnique.mockResolvedValue({ id: 1 });
    prisma.loan.count.mockResolvedValue(2);
    await expect(service.remove(1)).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.book.delete).not.toHaveBeenCalled();
  });
  it('menghapus buku tanpa riwayat', async () => {
    const { prisma, service } = makeService();
    prisma.book.findUnique.mockResolvedValue({ id: 1 });
    await service.remove(1);
    expect(prisma.book.delete).toHaveBeenCalledWith({ where: { id: 1 } });
  });
});
