// Tes e2e: butuh database nyata. Jalankan dengan TEST_DATABASE_URL (database KOSONG/uji, bukan Neon produksi!).
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? '';
process.env.JWT_SECRET = 'rahasia-uji-minimal-16-karakter';
process.env.CORS_ORIGINS = 'http://localhost:5173';
process.env.LOGIN_RATE_LIMIT = '1000'; // batas longgar agar tes lain tidak terkena 429

import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';

const describeDb = process.env.TEST_DATABASE_URL ? describe : describe.skip;

describeDb('Auth (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const api = () => request(app.getHttpServer());
  const login = (username: string, password: string, role?: string) => api().post('/api/auth/login').send({ username, password, role });

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    await prisma.user.deleteMany({ where: { username: { in: ['e2e-member', 'e2e-staff', 'e2e-off'] } } });
    const hash = await bcrypt.hash('Rahasia123', 10);
    await prisma.user.createMany({
      data: [
        { username: 'e2e-member', email: 'e2e-member@t.id', name: 'Uji Member', role: 'MEMBER', passwordHash: hash, memberCode: 'LIB-E2E-1' },
        { username: 'e2e-staff', email: 'e2e-staff@t.id', name: 'Uji Staf', role: 'STAFF', passwordHash: hash, staffCode: 'STF-E2E', shift: 'PAGI' },
        { username: 'e2e-off', email: 'e2e-off@t.id', name: 'Nonaktif', role: 'MEMBER', passwordHash: hash, isActive: false },
      ],
    });
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { username: { in: ['e2e-member', 'e2e-staff', 'e2e-off'] } } });
    await app.close();
  });

  it('GET /api/health publik dan menyentuh database', async () => {
    const res = await api().get('/api/health').expect(200);
    expect(res.body).toMatchObject({ status: 'ok', database: 'up' });
  });

  it('login berhasil mengembalikan token dan profil tanpa passwordHash', async () => {
    const res = await login('E2E-MEMBER', 'Rahasia123').expect(200); // username tidak peka huruf besar
    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({ username: 'e2e-member', role: 'MEMBER' });
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|\$2[aby]\$/);
  });

  it('login gagal: sandi salah, user tidak ada, peran tidak cocok, akun nonaktif -> 401 dengan pesan sama', async () => {
    const msgs = [
      (await login('e2e-member', 'salah').expect(401)).body.message,
      (await login('tidak-ada', 'Rahasia123').expect(401)).body.message,
      (await login('e2e-member', 'Rahasia123', 'ADMIN').expect(401)).body.message,
      (await login('e2e-off', 'Rahasia123').expect(401)).body.message,
    ];
    expect(new Set(msgs).size).toBe(1);
  });

  it('validasi: field tak dikenal dan body kosong -> 400', async () => {
    await api().post('/api/auth/login').send({ username: 'a', password: 'b', admin: true }).expect(400);
    await api().post('/api/auth/login').send({}).expect(400);
  });

  it('GET /api/auth/me butuh token valid', async () => {
    await api().get('/api/auth/me').expect(401);
    await api().get('/api/auth/me').set('Authorization', 'Bearer palsu').expect(401);
    const { accessToken } = (await login('e2e-staff', 'Rahasia123').expect(200)).body;
    const res = await api().get('/api/auth/me').set('Authorization', `Bearer ${accessToken}`).expect(200);
    expect(res.body).toMatchObject({ username: 'e2e-staff', role: 'STAFF', shiftTime: '08:00 - 13:00' });
  });

  it('akun yang dinonaktifkan kehilangan akses meski token masih berlaku', async () => {
    const { accessToken } = (await login('e2e-member', 'Rahasia123').expect(200)).body;
    await api().get('/api/auth/me').set('Authorization', `Bearer ${accessToken}`).expect(200);
    await prisma.user.update({ where: { username: 'e2e-member' }, data: { isActive: false } });
    await api().get('/api/auth/me').set('Authorization', `Bearer ${accessToken}`).expect(401);
    await prisma.user.update({ where: { username: 'e2e-member' }, data: { isActive: true } });
  });

  it('PATCH /api/auth/me mengubah nama (disanitasi) dan menolak email milik akun lain', async () => {
    const { accessToken } = (await login('e2e-member', 'Rahasia123').expect(200)).body;
    const auth = { Authorization: `Bearer ${accessToken}` };
    const ok = await api().patch('/api/auth/me').set(auth).send({ name: '<b>Nama Baru</b>' }).expect(200);
    expect(ok.body.name).toBe('Nama Baru');
    await api().patch('/api/auth/me').set(auth).send({ email: 'e2e-staff@t.id' }).expect(409);
    await api().patch('/api/auth/me').set(auth).send({ email: 'bukan-email' }).expect(400);
  });

  it('PATCH /api/auth/me mengganti username; yang sudah dipakai atau terlalu pendek ditolak', async () => {
    const { accessToken } = (await login('e2e-member', 'Rahasia123').expect(200)).body;
    const auth = { Authorization: `Bearer ${accessToken}` };
    const patch = (username: string) => api().patch('/api/auth/me').set(auth).send({ username });
    const taken = await patch('E2E-STAFF').expect(409);
    expect(taken.body.message).toBe('Username sudah dipakai.');
    await patch('ab').expect(400);

    // Huruf besar/kecil username sendiri boleh diubah, dan token lama tetap berlaku
    const ok = await patch('E2E-Member').expect(200);
    expect(ok.body.username).toBe('E2E-Member');
    await login('e2e-member', 'Rahasia123').expect(200);
    await patch('e2e-member').expect(200);
  });

  it('PATCH /api/auth/password: sandi lama salah ditolak, berhasil lalu bisa login dengan sandi baru', async () => {
    const { accessToken } = (await login('e2e-staff', 'Rahasia123').expect(200)).body;
    const auth = { Authorization: `Bearer ${accessToken}` };
    await api().patch('/api/auth/password').set(auth).send({ currentPassword: 'salah', newPassword: 'BaruBaru123' }).expect(400);
    await api().patch('/api/auth/password').set(auth).send({ currentPassword: 'Rahasia123', newPassword: 'pendek' }).expect(400);
    await api().patch('/api/auth/password').set(auth).send({ currentPassword: 'Rahasia123', newPassword: 'BaruBaru123' }).expect(200);
    await login('e2e-staff', 'Rahasia123').expect(401);
    await login('e2e-staff', 'BaruBaru123').expect(200);
  });
});
