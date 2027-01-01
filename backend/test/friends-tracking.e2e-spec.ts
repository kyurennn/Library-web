// Gunakan TEST_DATABASE_URL khusus pengujian, terpisah dari data aplikasi.
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? '';
process.env.JWT_SECRET = 'lacak-teman-khusus-database-uji';
process.env.LOGIN_RATE_LIMIT = '1000';

import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import * as bcrypt from 'bcryptjs';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';

const describeDb = process.env.TEST_DATABASE_URL ? describe : describe.skip;

describeDb('Lacak teman (PostgreSQL)', () => {
  let app: INestApplication;
  let db: PrismaService;
  const users: number[] = [];
  const tokens: string[] = [];
  const get = (who: number, path: string) => request(app.getHttpServer()).get(`/api/${path}`).set('Authorization', tokens[who]);
  const share = (who: number, body: object) =>
    request(app.getHttpServer()).put('/api/locations/me').set('Authorization', tokens[who]).send(body);
  const inside = { latitude: -6.97144, longitude: 107.63201 };

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
    db = app.get(PrismaService);
    const tag = randomUUID().slice(0, 8);
    const passwordHash = await bcrypt.hash('Rahasia123', 4);
    for (const name of ['acul', 'jaki', 'asing']) {
      const username = name + tag;
      const user = await db.user.create({ data: { username, name, email: `${username}@example.org`, passwordHash } });
      users.push(user.id);
      const login = await request(app.getHttpServer()).post('/api/auth/login').send({ username, password: 'Rahasia123' });
      tokens.push(`Bearer ${login.body.accessToken}`);
    }
    await db.friendship.create({ data: { requesterId: users[0], addresseeId: users[1], status: 'ACCEPTED' } });
    await db.friendship.create({ data: { requesterId: users[2], addresseeId: users[0], status: 'PENDING' } });
  });

  afterAll(async () => {
    await db?.user.deleteMany({ where: { id: { in: users } } });
    await app?.close();
  });

  it('teman yang berbagi lokasi muncul di daftar teman dan di peta', async () => {
    await share(1, { ...inside, isAnonymous: true, zone: 'Zona Belajar Mandiri' }).expect(200);
    await share(2, { ...inside, isAnonymous: true }).expect(200);
    await db.user.update({ where: { id: users[1] }, data: { lastSeenAt: new Date() } });

    expect((await get(0, 'friends').expect(200)).body).toMatchObject([
      { name: 'jaki', isOnline: true, zone: 'Zona Belajar Mandiri', status: 'accepted' },
    ]);
    expect((await get(0, 'locations/map?filter=friends').expect(200)).body).toMatchObject([
      { userId: users[1], name: 'jaki', isFriend: true },
    ]);
    // Permintaan yang belum diterima tetap anonim
    const all = (await get(0, 'locations/map').expect(200)).body;
    expect(all.filter((row: any) => users.includes(row.userId)).map((row: any) => row.name)).toEqual(['jaki']);
    expect(all.some((row: any) => row.name === 'asing')).toBe(false);
  });

  it('zona hilang setelah teman keluar dari area perpustakaan', async () => {
    await share(1, { latitude: -6.9, longitude: 107.6 }).expect(200);
    expect((await get(0, 'friends')).body[0].zone).toBeNull();
    expect((await get(0, 'locations/map?filter=friends')).body).toEqual([]);
  });
});
