import { ExecutionContext, INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { createHash } from 'node:crypto';
import request from 'supertest';
import { configureApp } from '../app.setup';
import { PrismaService } from '../prisma/prisma.service';
import { UploadsService } from '../uploads/uploads.service';
import { AvatarController, AvatarService } from './avatar';

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
const JPG = Buffer.from('ffd8ffe000104a46494600', 'hex');
const WEBP = Buffer.from('RIFF\0\0\0\0WEBPVP8 ', 'latin1');
const SECRET = 'rahasia-uji';
const PHOTOS = 'https://res.cloudinary.com/awan/image/upload/v1/athenaeum/avatars';

// Lewat HTTP supaya multipart dan batas ukuran ikut teruji. Cloudinary dan database diganti tiruan.
describe('Foto profil', () => {
  let app: INestApplication;
  let fetchMock: jest.SpyInstance;
  let saved: string | null;
  const prisma = { user: { findUniqueOrThrow: jest.fn(), update: jest.fn() } };
  const send = (file: Buffer) => request(app.getHttpServer()).post('/api/auth/me/avatar').attach('file', file, 'a.bin');
  const calls = () => fetchMock.mock.calls.map(([url, init]) => ({ action: String(url).split('/').pop(), form: init.body as FormData }));

  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      controllers: [AvatarController],
      providers: [
        AvatarService,
        UploadsService,
        { provide: PrismaService, useValue: prisma },
        { provide: ConfigService, useValue: { get: () => `cloudinary://kunci:${SECRET}@awan` } },
      ],
    }).compile();
    mod.useLogger(false);
    app = mod.createNestApplication();
    configureApp(app);
    app.useGlobalGuards({
      canActivate(ctx: ExecutionContext) {
        ctx.switchToHttp().getRequest().user = { id: 7, role: 'MEMBER' };
        return true;
      },
    });
    await app.init();
  });
  afterAll(() => app.close());

  beforeEach(() => {
    saved = null;
    prisma.user.findUniqueOrThrow.mockImplementation(async () => ({ avatarUrl: saved }));
    prisma.user.update.mockReset().mockImplementation(async ({ where, data }) => {
      saved = data.avatarUrl;
      return { id: where.id, passwordHash: 'x', ...data };
    });
    fetchMock = jest.spyOn(global, 'fetch').mockImplementation(
      async () => ({ status: 200, json: async () => ({ secure_url: `${PHOTOS}/baru.jpg` }) }) as Response,
    );
  });
  afterEach(() => jest.restoreAllMocks());

  it.each([['JPG', JPG], ['PNG', PNG]])('menyimpan foto %s ke akun sendiri', async (_name, file) => {
    const res = await send(file).expect(201);
    expect(res.body).toMatchObject({ id: 7, avatarUrl: `${PHOTOS}/baru.jpg` });
    expect(res.body).not.toHaveProperty('passwordHash');
    expect(prisma.user.update).toHaveBeenCalledWith({ where: { id: 7 }, data: { avatarUrl: `${PHOTOS}/baru.jpg` } });
    expect(calls().map((c) => c.action)).toEqual(['upload']);
    expect(calls()[0].form.get('folder')).toBe('athenaeum/avatars');
  });

  it('menolak WebP, bukan gambar, kosong, dan lebih dari 2 MB tanpa mengubah profil', async () => {
    expect((await send(WEBP).expect(400)).body.message).toBe('Foto profil harus berupa JPG atau PNG.');
    await send(Buffer.from('<svg onload="alert(1)"/>')).expect(400);
    await request(app.getHttpServer()).post('/api/auth/me/avatar').expect(400);
    const big = await send(Buffer.concat([PNG, Buffer.alloc(2 * 1024 * 1024)])).expect(413);
    expect(big.body.message).toBe('Ukuran file maksimal 2 MB.');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('foto lama ikut dihapus dari penyimpanan dengan tanda tangan yang benar', async () => {
    saved = `${PHOTOS}/lama.png`;
    await send(JPG).expect(201);
    expect(calls().map((c) => c.action)).toEqual(['upload', 'destroy']);

    const { form } = calls()[1];
    expect(form.get('public_id')).toBe('athenaeum/avatars/lama');
    const signed = ['invalidate', 'public_id', 'timestamp'].map((key) => `${key}=${form.get(key)}`).join('&');
    expect(form.get('signature')).toBe(createHash('sha1').update(signed + SECRET).digest('hex'));
  });

  it('DELETE mengosongkan foto, juga saat penyimpanan sedang bermasalah', async () => {
    saved = `${PHOTOS}/lama.png`;
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    const res = await request(app.getHttpServer()).delete('/api/auth/me/avatar').expect(200);
    expect(res.body.avatarUrl).toBeNull();
    expect(calls().map((c) => c.action)).toEqual(['destroy']);
  });

  it.each([
    'https://res.cloudinary.com/awan/image/upload/v1/athenaeum/images/sampul.png',
    'https://res.cloudinary.com/lain/image/upload/v1/athenaeum/avatars/a.png',
    'https://contoh.id/foto.png',
  ])('tidak menghapus file di luar folder foto profil: %s', async (url) => {
    saved = url;
    await request(app.getHttpServer()).delete('/api/auth/me/avatar').expect(200);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
