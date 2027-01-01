import { ExecutionContext, INestApplication } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configureApp } from '../app.setup';
import { RolesGuard } from '../common/guards/roles.guard';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { EventsController } from './events.module';

const VALID = {
  title: 'Bedah Buku',
  description: 'Diskusi bersama penulis.',
  tag: 'SASTRA',
  dateLabel: '24 OKT • 14:00 WIB',
  actionLabel: 'Daftar',
  actionType: 'button',
  isPrimary: false,
};

// Lewat HTTP supaya peran, validasi, dan filter error ikut teruji. Database diganti tiruan.
describe('Events CRUD', () => {
  let app: INestApplication;
  const event = { create: jest.fn(), update: jest.fn(), delete: jest.fn() };
  const as = (role: string) => ({ 'x-role': role });
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      controllers: [EventsController],
      providers: [{ provide: PrismaService, useValue: { event } }],
    }).compile();
    app = mod.createNestApplication();
    configureApp(app);
    const fakeLogin = {
      canActivate(ctx: ExecutionContext) {
        const req = ctx.switchToHttp().getRequest();
        req.user = { role: req.headers['x-role'] };
        return true;
      },
    };
    app.useGlobalGuards(fakeLogin, new RolesGuard(app.get(Reflector)));
    await app.init();
  });

  afterAll(() => app.close());

  beforeEach(() => {
    jest.resetAllMocks();
    event.create.mockImplementation(({ data }) => Promise.resolve({ id: 9, ...data }));
    event.update.mockImplementation(({ where, data }) => Promise.resolve({ ...where, ...data }));
    event.delete.mockResolvedValue({ id: 9 });
  });

  it.each(['MEMBER', 'STAFF'])('menolak %s menambah, mengubah, dan menghapus', async (role) => {
    await http().post('/api/events').set(as(role)).send(VALID).expect(403);
    await http().patch('/api/events/9').set(as(role)).send({ title: 'X' }).expect(403);
    await http().delete('/api/events/9').set(as(role)).expect(403);
    expect(event.create).not.toHaveBeenCalled();
    expect(event.update).not.toHaveBeenCalled();
    expect(event.delete).not.toHaveBeenCalled();
  });

  it('admin menambah event dan tag HTML dibuang', async () => {
    const res = await http()
      .post('/api/events')
      .set(as('ADMIN'))
      .send({ ...VALID, title: ' <b>Bedah</b> Buku ', imageUrl: 'https://contoh.id/a.jpg' })
      .expect(201);
    expect(res.body).toMatchObject({ id: 9, title: 'Bedah Buku', imageUrl: 'https://contoh.id/a.jpg' });
  });

  it.each([
    ['judul kosong', { title: '   ' }],
    ['URL gambar bukan http(s)', { imageUrl: 'javascript:alert(1)' }],
    ['jenis tombol tidak dikenal', { actionType: 'popup' }],
    ['kolom asing', { id: 1 }],
  ])('menolak %s', async (_name, change) => {
    await http().post('/api/events').set(as('ADMIN')).send({ ...VALID, ...change }).expect(400);
    expect(event.create).not.toHaveBeenCalled();
  });

  it('admin mengubah sebagian; kolom opsional bisa dikosongkan, kolom wajib tidak', async () => {
    await http().patch('/api/events/9').set(as('ADMIN')).send({ title: 'Baru', imageUrl: null }).expect(200);
    expect(event.update).toHaveBeenCalledWith({ where: { id: 9 }, data: { title: 'Baru', imageUrl: null } });
    await http().patch('/api/events/9').set(as('ADMIN')).send({ title: null }).expect(400);
    expect(event.update).toHaveBeenCalledTimes(1);
  });

  it('admin menghapus; id yang tidak ada menjadi 404', async () => {
    await http().delete('/api/events/9').set(as('ADMIN')).expect(204);
    const missing = new Prisma.PrismaClientKnownRequestError('tidak ada', { code: 'P2025', clientVersion: 'uji' });
    event.delete.mockRejectedValue(missing);
    event.update.mockRejectedValue(missing);
    await http().delete('/api/events/404').set(as('ADMIN')).expect(404);
    await http().patch('/api/events/404').set(as('ADMIN')).send({ title: 'X' }).expect(404);
  });
});
