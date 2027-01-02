import { CanActivate, ExecutionContext, INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import request from 'supertest';
import { configureApp } from '../app.setup';
import { RolesGuard } from '../common/guards/roles.guard';
import { PrismaService } from '../prisma/prisma.service';
import { PresenceController, PresenceService } from './presence.module';

let role = 'MEMBER';
const fakeLogin: CanActivate = {
  canActivate(context: ExecutionContext) {
    context.switchToHttp().getRequest().user = { id: 7, role };
    return true;
  },
};
const update = jest.fn().mockResolvedValue({});

describe('Presence', () => {
  let app: INestApplication;
  const api = () => request(app.getHttpServer());

  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      // Batas umum dibuat sangat kecil untuk memastikan presence memakai batasnya sendiri
      imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 1 }])],
      controllers: [PresenceController],
      providers: [
        PresenceService,
        { provide: PrismaService, useValue: { user: { update } } },
        { provide: APP_GUARD, useClass: ThrottlerGuard },
        { provide: APP_GUARD, useValue: fakeLogin },
        { provide: APP_GUARD, useClass: RolesGuard },
      ],
    }).compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(() => app.close());
  beforeEach(() => {
    role = 'MEMBER';
    update.mockClear();
  });

  it('PUT mengisi lastSeenAt milik sendiri dengan waktu sekarang', async () => {
    const before = Date.now();
    await api().put('/api/presence').expect(204);
    const { where, data } = update.mock.calls[0][0];
    expect(where).toEqual({ id: 7 });
    expect(data.lastSeenAt.getTime()).toBeGreaterThanOrEqual(before);
    expect(data.lastSeenAt.getTime()).toBeLessThanOrEqual(Date.now());
  });

  it('DELETE mengosongkan lastSeenAt', async () => {
    await api().delete('/api/presence').expect(204);
    expect(update).toHaveBeenCalledWith({ where: { id: 7 }, data: { lastSeenAt: null } });
  });

  it('tidak memakai batas permintaan umum', async () => {
    for (let i = 0; i < 5; i++) {
      const res = await api().put('/api/presence').expect(204);
      expect(res.headers['x-ratelimit-limit']).toBe('900');
    }
  });

  it.each(['STAFF', 'ADMIN'])('%s ditolak 403', async (value) => {
    role = value;
    await api().put('/api/presence').expect(403);
    await api().delete('/api/presence').expect(403);
    expect(update).not.toHaveBeenCalled();
  });
});
