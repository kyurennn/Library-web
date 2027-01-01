import { CanActivate, ExecutionContext, INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configureApp } from '../app.setup';
import { RolesGuard } from '../common/guards/roles.guard';
import { LocationsController } from './locations.controller';
import { LocationsService } from './locations.service';

let role = 'MEMBER';
const fakeLogin: CanActivate = {
  canActivate(context: ExecutionContext) {
    context.switchToHttp().getRequest().user = { id: 1, role };
    return true;
  },
};

const service = {
  zones: jest.fn().mockReturnValue({}),
  updateMine: jest.fn().mockResolvedValue({}),
  removeMine: jest.fn().mockResolvedValue({}),
  map: jest.fn().mockResolvedValue([]),
};

describe('LocationsController', () => {
  let app: INestApplication;
  const api = () => request(app.getHttpServer());
  const body = { latitude: -6.97144, longitude: 107.63201 };

  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      controllers: [LocationsController],
      providers: [
        { provide: LocationsService, useValue: service },
        { provide: APP_GUARD, useValue: fakeLogin },
        { provide: APP_GUARD, useClass: RolesGuard },
      ],
    }).compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(() => app.close());

  it.each(['STAFF', 'ADMIN'])('%s ditolak 403 di semua endpoint', async (value) => {
    role = value;
    await api().get('/api/locations/zones').expect(403);
    await api().put('/api/locations/me').send(body).expect(403);
    await api().delete('/api/locations/me').expect(403);
    await api().get('/api/locations/map').expect(403);
  });

  it('MEMBER boleh mengakses dan input divalidasi', async () => {
    role = 'MEMBER';
    await api().get('/api/locations/zones').expect(200);
    await api().put('/api/locations/me').send(body).expect(200);
    await api().delete('/api/locations/me').expect(200);
    await api().get('/api/locations/map?filter=friends').expect(200);
    await api().get('/api/locations/map?filter=semua').expect(400);
    await api().put('/api/locations/me').send({ latitude: 200, longitude: 0 }).expect(400);
    await api().put('/api/locations/me').send({ ...body, zone: 5 }).expect(400);
    await api().put('/api/locations/me').send({ ...body, userId: 9 }).expect(400);
  });
});
