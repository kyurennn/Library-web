// Tes e2e tabel aturan & info: butuh database uji (TEST_DATABASE_URL).
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? '';
process.env.JWT_SECRET = 'rahasia-uji-minimal-16-karakter';
process.env.LOGIN_RATE_LIMIT = '1000';

import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';

const describeDb = process.env.TEST_DATABASE_URL ? describe : describe.skip;

describeDb('Info, zona, dan aturan dari database (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let token: string;
  const get = (path: string) => request(app.getHttpServer()).get(`/api/${path}`).set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    await prisma.user.deleteMany({ where: { username: 'aturan-uji' } });
    await prisma.user.create({
      data: { username: 'aturan-uji', email: 'aturan@t.id', name: 'Uji', passwordHash: await bcrypt.hash('Rahasia123', 4) },
    });
    const login = await request(app.getHttpServer()).post('/api/auth/login').send({ username: 'aturan-uji', password: 'Rahasia123' });
    token = login.body.accessToken;
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { username: 'aturan-uji' } });
    await app.close();
  });

  it('isi awal dari migrasi tampil dengan bentuk yang dipakai web dan mobile', async () => {
    const info = (await get('library/info').expect(200)).body;
    expect(info).toMatchObject({ name: 'Open Library Telkom University', latitude: -6.97144, radiusMeters: 50 });
    expect(info).not.toHaveProperty('id');

    const { library, floors } = (await get('locations/zones').expect(200)).body;
    expect(Object.keys(library).sort()).toEqual(['address', 'latitude', 'longitude', 'name', 'radiusMeters']);
    expect(floors).toHaveLength(1);
    expect(floors[0].zones).toHaveLength(7);
    expect(Object.keys(floors[0].zones[0]).sort()).toEqual(['ambience', 'capacity', 'floorLabel', 'latitude', 'longitude', 'name']);

    expect((await get('library/loan-rules').expect(200)).body).toEqual({
      finePerDay: 1000, durations: [7, 14, 21], defaultDuration: 14, maxActiveLoans: 3, maxRenewals: 1, renewalDays: 7, dueSoonDays: 3,
    });
  });

  it('perubahan di tabel langsung terbaca', async () => {
    const { finePerDay } = await prisma.loanRules.findUniqueOrThrow({ where: { id: 1 } });
    try {
      await prisma.loanRules.update({ where: { id: 1 }, data: { finePerDay: 2500 } });
      expect((await get('library/loan-rules')).body.finePerDay).toBe(2500);
    } finally {
      await prisma.loanRules.update({ where: { id: 1 }, data: { finePerDay } });
    }
  });
});
