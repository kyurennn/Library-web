// Gunakan TEST_DATABASE_URL khusus pengujian, terpisah dari data aplikasi.
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? '';
process.env.JWT_SECRET = 'member3-khusus-database-uji';
process.env.LOGIN_RATE_LIMIT = '1000';

import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import * as bcrypt from 'bcryptjs';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';
import { addDays, toDateOnly, todayLocal } from '../src/common/utils/date.util';

const describeDb = process.env.TEST_DATABASE_URL ? describe : describe.skip;
describeDb('FR-05 dan FR-06 (PostgreSQL)', () => {
  let app: INestApplication;
  let db: PrismaService;
  let categoryId: number;
  const users: number[] = [];
  const tokens: string[] = [];
  const tag = randomUUID().slice(0, 8);
  const api = () => request(app.getHttpServer());
  const reserve = (token: string, bookId: number) =>
    api().post('/api/book-reservations').set('Authorization', token).send({ bookId });
  const borrow = (token: string, bookId: number) =>
    api().post('/api/loans').set('Authorization', token).send({ bookId, durationDays: 7 });
  const extend = (token: string, id: number) =>
    api().patch('/api/loans/' + id + '/extend').set('Authorization', token);
  const mine = (token: string) =>
    api().get('/api/book-reservations/mine').set('Authorization', token);
  const cancel = (token: string, id: number) =>
    api().delete('/api/book-reservations/' + id).set('Authorization', token);
  const createBook = () => db.book.create({
    data: { title: 'Uji ' + tag, author: 'PPB', categoryId, shelf: 'A', publishYear: 2026, totalCopies: 1 },
  });

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
    db = app.get(PrismaService);
    categoryId = (await db.category.create({ data: { name: 'test-' + tag } })).id;
    const password = randomUUID();
    const passwordHash = await bcrypt.hash(password, 4);
    for (const role of ['MEMBER', 'MEMBER', 'MEMBER', 'STAFF'] as const) {
      const username = 'm3-' + tag + users.length;
      const user = await db.user.create({
        data: { username, name: username, email: username + '@example.org', passwordHash, role },
      });
      users.push(user.id);
      const login = await api().post('/api/auth/login').send({ username, password, role });
      expect(login.body.accessToken).toBeTruthy();
      tokens.push('Bearer ' + login.body.accessToken);
    }
  });

  afterAll(async () => {
    if (db && categoryId) {
      await db.bookReservation.deleteMany({ where: { memberId: { in: users } } });
      await db.loan.deleteMany({ where: { memberId: { in: users } } });
      await db.book.deleteMany({ where: { categoryId } });
      await db.category.delete({ where: { id: categoryId } });
      await db.user.deleteMany({ where: { id: { in: users } } });
    }
    await app?.close();
  });

  it('menolak stok tersedia, duplikat, akses anggota lain, dan perpanjangan saat ada antrean', async () => {
    const [a, b, , staff] = tokens;
    const book = await createBook();
    await api().get('/api/book-reservations/mine').expect(401);
    await mine(staff).expect(403);
    await reserve(b, 0).expect(400);
    await reserve(b, book.id).expect(409);
    const loan = (await borrow(a, book.id).expect(201)).body;
    await reserve(a, book.id).expect(409);
    await reserve(staff, book.id).expect(403);
    const reservation = (await reserve(b, book.id).expect(201)).body;
    await reserve(b, book.id).expect(409);
    expect((await mine(b).expect(200)).body[0]).toMatchObject({ id: reservation.id, position: 1 });
    expect((await mine(a).expect(200)).body).toEqual([]);
    await cancel(a, reservation.id).expect(404);
    await extend(staff, loan.id).expect(403);
    await extend(b, loan.id).expect(404);
    await extend(a, loan.id).expect(409);
    const list = (await api().get('/api/loans/mine').set('Authorization', a).expect(200)).body;
    expect(list[0]).toMatchObject({ hasOtherReservation: true, renewalCount: 0, dueAt: loan.dueAt });
    expect(list[0].book.bookReservations).toBeUndefined();
    await cancel(b, reservation.id).expect(204);
    expect((await mine(b)).body).toEqual([]);
    const results = await Promise.all([extend(a, loan.id), extend(a, loan.id)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const saved = await db.loan.findUniqueOrThrow({ where: { id: loan.id } });
    expect(saved.renewalCount).toBe(1);
    expect(toDateOnly(saved.dueAt)).toBe(toDateOnly(addDays(new Date(loan.dueAt), 7)));
  });

  it('memprioritaskan antrean saat stok kembali dan menghapus reservasi yang terpenuhi', async () => {
    const [a, b, c, staff] = tokens;
    const book = await createBook();
    const loan = (await borrow(a, book.id).expect(201)).body;
    await reserve(b, book.id).expect(201);
    expect((await reserve(c, book.id).expect(201)).body.position).toBe(2);
    await api().patch('/api/loans/' + loan.id + '/return').set('Authorization', staff).expect(200);
    await extend(a, loan.id).expect(409);
    await borrow(c, book.id).expect(409);
    await borrow(b, book.id).expect(201);
    expect((await mine(b)).body).toEqual([]);
    expect((await mine(c)).body[0].position).toBe(1);
  });

  it('dua permintaan serentak hanya membuat satu nomor antrean', async () => {
    const [owner, reader] = tokens;
    const book = await createBook();
    const loan = (await borrow(owner, book.id).expect(201)).body;
    const results = await Promise.all([reserve(reader, book.id), reserve(reader, book.id)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    const { body } = await mine(reader).expect(200);
    expect(body).toMatchObject([{ position: 1, book: { id: book.id } }]);
    await cancel(reader, body[0].id).expect(204);
    await api().patch('/api/loans/' + loan.id + '/return').set('Authorization', owner).expect(200);
  });

  it('menolak pinjaman yang sudah lewat jatuh tempo', async () => {
    const book = await createBook();
    const loan = await db.loan.create({ data: {
      memberId: users[2], bookId: book.id, borrowedAt: addDays(todayLocal(), -15),
      dueAt: addDays(todayLocal(), -1),
    } });
    await extend(tokens[2], loan.id).expect(409);
  });

  it('denda diajukan pemilik tepat sekali, lalu lunas setelah dikonfirmasi petugas', async () => {
    const [owner, other, , staff] = tokens;
    const book = await createBook();
    const loan = await db.loan.create({ data: {
      memberId: users[0], bookId: book.id, borrowedAt: addDays(todayLocal(), -17),
      dueAt: addDays(todayLocal(), -3),
    } });
    const pay = (token: string, method: string) => api().patch('/api/loans/' + loan.id + '/pay-fine')
      .set('Authorization', token).send({ method });
    await pay(owner, 'VA').expect(409);
    const returnPath = '/api/loans/' + loan.id + '/return';
    await api().patch(returnPath).set('Authorization', other).expect(403);
    await api().patch(returnPath).set('Authorization', owner).expect(200);
    await pay(other, 'QRIS').expect(404);
    await pay(staff, 'LOKET').expect(403);
    await pay(owner, 'CASH').expect(400);
    await api().patch('/api/loans/' + loan.id + '/pay-fine').set('Authorization', owner)
      .send({ method: 'VA', fineAmount: 0 }).expect(400);
    const results = await Promise.all([pay(owner, 'QRIS'), pay(owner, 'VA')]);
    expect(results.map(r => r.status).sort()).toEqual([200, 409]);
    const paid = results.find(r => r.status === 200)!.body;
    expect(paid.fineAmount).toBe(3000);
    expect(['QRIS', 'VA']).toContain(paid.fineSubmittedMethod);
    expect(Date.parse(paid.fineSubmittedAt)).toBeGreaterThan(0);
    expect(paid).toMatchObject({ finePaidAt: null, finePaymentMethod: null });
    await pay(owner, 'LOKET').expect(409);
    const confirm = (token: string) => api().patch('/api/loans/' + loan.id + '/confirm-fine').set('Authorization', token);
    await confirm(owner).expect(403);
    const confirmations = await Promise.all([confirm(staff), confirm(staff)]);
    expect(confirmations.map(r => r.status).sort()).toEqual([200, 409]);
    const settled = confirmations.find(r => r.status === 200)!.body;
    expect(settled.finePaymentMethod).toBe(paid.fineSubmittedMethod);
    expect(Date.parse(settled.finePaidAt)).toBeGreaterThan(0);
    await pay(owner, 'LOKET').expect(409);
    const history = (await api().get('/api/loans/mine?status=RETURNED')
      .set('Authorization', owner).expect(200)).body;
    expect(history.every((r: any) => r.status === 'RETURNED' && r.memberId === users[0])).toBe(true);
    expect(history).toContainEqual(settled);
    const stored = await db.loan.findUniqueOrThrow({ where: { id: loan.id } });
    expect(stored.finePaidAt?.toISOString()).toBe(settled.finePaidAt);
    expect(stored.finePaymentMethod).toBe(settled.finePaymentMethod);
  });

  it.each(['QRIS', 'VA', 'LOKET'] as const)('menyimpan %s dan membacanya dari endpoint staf yang lama', async (method) => {
    const book = await createBook();
    const loan = await db.loan.create({ data: {
      memberId: users[2], bookId: book.id, borrowedAt: addDays(todayLocal(), -17),
      dueAt: addDays(todayLocal(), -3), returnedAt: todayLocal(), status: 'RETURNED', fineAmount: 3000,
    } });
    const path = '/api/loans/' + loan.id + '/pay-fine';
    await api().patch(path).send({ method }).expect(401);
    const result = await api().patch(path).set('Authorization', tokens[2]).send({ method }).expect(200);
    expect(result.body).toMatchObject({ id: loan.id, fineAmount: 3000, fineSubmittedMethod: method, finePaidAt: null });
    const stored = await db.loan.findUniqueOrThrow({ where: { id: loan.id } });
    expect(stored.fineSubmittedAt?.toISOString()).toBe(result.body.fineSubmittedAt);
    expect(stored.fineSubmittedMethod).toBe(method);
    const list = await api().get('/api/loans?status=RETURNED').set('Authorization', tokens[3]).expect(200);
    expect(list.body).toContainEqual(result.body);
  });
});
