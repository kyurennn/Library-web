import { ExecutionContext, INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { createHash } from 'node:crypto';
import request from 'supertest';
import { configureApp } from '../app.setup';
import { RolesGuard } from '../common/guards/roles.guard';
import { UploadsController } from './uploads.module';
import { UploadsService } from './uploads.service';

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
const PDF = Buffer.from('%PDF-1.7\nisi');
const SECRET = 'rahasia-uji';

// Lewat HTTP supaya peran, batas ukuran, dan pembacaan multipart ikut teruji. Cloudinary diganti tiruan.
describe('Uploads', () => {
  let app: INestApplication;
  let cloudinaryUrl: string;
  let fetchMock: jest.SpyInstance;
  const send = (path: string, file: Buffer, role = 'ADMIN') =>
    request(app.getHttpServer()).post(`/api/uploads/${path}`).set('x-role', role).attach('file', file, 'a.bin');
  const reply = (status: number, body: unknown) =>
    fetchMock.mockResolvedValue({ status, json: async () => body } as Response);

  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      controllers: [UploadsController],
      providers: [UploadsService, { provide: ConfigService, useValue: { get: () => cloudinaryUrl } }],
    }).compile();
    mod.useLogger(false);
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
    cloudinaryUrl = `cloudinary://kunci:${SECRET}@awan`;
    fetchMock = jest.spyOn(global, 'fetch');
    reply(200, { secure_url: 'https://res.cloudinary.com/awan/hasil' });
  });
  afterEach(() => jest.restoreAllMocks());

  it.each([
    ['image', PNG, 'image', /^[\w-]{36}$/],
    ['pdf', PDF, 'raw', /^[\w-]{36}\.pdf$/],
  ])('admin mengunggah %s dengan tanda tangan yang benar', async (path, file, resourceType, idPattern) => {
    const res = await send(path, file).expect(201);
    expect(res.body).toEqual({ url: 'https://res.cloudinary.com/awan/hasil' });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`https://api.cloudinary.com/v1_1/awan/${resourceType}/upload`);
    const form = init.body as FormData;
    const signed = ['folder', 'public_id', 'timestamp'].map((key) => `${key}=${form.get(key)}`).join('&');
    expect(form.get('public_id')).toMatch(idPattern);
    expect(form.get('signature')).toBe(createHash('sha1').update(signed + SECRET).digest('hex'));
    form.forEach((value) => expect(value).not.toBe(SECRET));
    expect(Buffer.from(await (form.get('file') as Blob).arrayBuffer())).toEqual(file);
  });

  it.each(['MEMBER', 'STAFF'])('menolak %s', async (role) => {
    await send('image', PNG, role).expect(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('menolak file kosong, jenis yang salah, dan file terlalu besar', async () => {
    await request(app.getHttpServer()).post('/api/uploads/image').set('x-role', 'ADMIN').expect(400);
    await send('image', PDF).expect(400);
    await send('image', Buffer.from('<svg onload="alert(1)"/>')).expect(400);
    await send('pdf', PNG).expect(400);
    const big = await send('image', Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)])).expect(413);
    expect(big.body.message).toBe('Ukuran file maksimal 5 MB.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('503 bila belum dikonfigurasi atau kunci ditolak, tanpa membocorkan kunci', async () => {
    reply(401, { error: { message: `Invalid Signature ${SECRET}` } });
    const denied = await send('image', PNG).expect(503);
    expect(denied.text).not.toContain(SECRET);
    cloudinaryUrl = '';
    await send('image', PNG).expect(503);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('502 bila Cloudinary bermasalah, 504 bila terlalu lama', async () => {
    reply(500, null);
    await send('image', PNG).expect(502);
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    await send('image', PNG).expect(502);
    fetchMock.mockRejectedValue(new DOMException('lama', 'TimeoutError'));
    await send('image', PNG).expect(504);
  });
});
