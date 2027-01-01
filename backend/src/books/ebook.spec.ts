import { ExecutionContext, INestApplication } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configureApp } from '../app.setup';
import { RolesGuard } from '../common/guards/roles.guard';
import { PrismaService } from '../prisma/prisma.service';
import { BooksController } from './books.controller';
import { BooksService } from './books.service';

describe('E-book', () => {
  let app: INestApplication;
  const book = { findUnique: jest.fn(), update: jest.fn() };
  const loan = { groupBy: jest.fn().mockResolvedValue([]) };
  const url = 'https://res.cloudinary.com/test/raw/upload/v1/athenaeum/pdf/file.pdf';
  const record = { id: 5, inCatalog: true, ebookUrl: url, category: { id: 1, name: 'Filsafat' }, totalCopies: 0 };
  const original = process.env.CLOUDINARY_URL;
  const api = () => request(app.getHttpServer());

  beforeAll(async () => {
    process.env.CLOUDINARY_URL = 'cloudinary://test:test@test';
    const mod = await Test.createTestingModule({
      controllers: [BooksController],
      providers: [BooksService, { provide: PrismaService, useValue: { book, loan } }],
    }).compile();
    app = mod.createNestApplication();
    configureApp(app);
    app.useGlobalGuards({ canActivate(ctx: ExecutionContext) {
      const req = ctx.switchToHttp().getRequest();
      req.user = { role: req.headers['x-role'] || 'MEMBER' };
      return true;
    } }, new RolesGuard(app.get(Reflector)));
    await app.init();
  });

  afterAll(async () => {
    if (original === undefined) delete process.env.CLOUDINARY_URL;
    else process.env.CLOUDINARY_URL = original;
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    book.findUnique.mockResolvedValue(record);
    book.update.mockResolvedValue(record);
  });
  afterEach(() => { jest.restoreAllMocks(); });

  it('anggota membaca buku tanpa stok dan tanpa pinjaman', async () => {
    const source = jest.spyOn(global, 'fetch').mockResolvedValue(new Response('%PDF-1.7'));
    const res = await api().get('/api/books/5/ebook').expect(200);
    expect(res.headers['content-disposition']).toBe('inline');
    expect(res.headers['content-type']).toContain('application/pdf');
    expect(res.body.toString()).toBe('%PDF-1.7');
    expect(source).toHaveBeenCalledWith(url, expect.objectContaining({ redirect: 'error' }));
    expect(loan.groupBy).not.toHaveBeenCalled();
  });

  it('hanya admin memasang URL dari storage aplikasi, URL tidak tampil di respons katalog', async () => {
    await api().patch('/api/books/5').send({ ebookUrl: url }).expect(403);
    await api().patch('/api/books/5').set('x-role', 'ADMIN').send({ ebookUrl: 'http://localhost/test.pdf' }).expect(400);
    const res = await api().patch('/api/books/5').set('x-role', 'ADMIN').send({ ebookUrl: url }).expect(200);
    expect(book.update.mock.calls[0][0].data).toMatchObject({ ebookUrl: url });
    expect(res.body.hasEbook).toBe(true);
    expect(res.body.ebookUrl).toBeUndefined();
  });

  it('menolak buku tersembunyi, buku tanpa e-book, dan respons bukan PDF', async () => {
    const source = jest.spyOn(global, 'fetch').mockResolvedValue(new Response('<html>'));
    book.findUnique.mockResolvedValueOnce({ ...record, inCatalog: false }).mockResolvedValueOnce({ ...record, ebookUrl: null });
    await api().get('/api/books/5/ebook').expect(404);
    await api().get('/api/books/5/ebook').expect(404);
    expect(source).not.toHaveBeenCalled();
    await api().get('/api/books/5/ebook').expect(502);
  });
});
