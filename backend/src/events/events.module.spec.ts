import { NotFoundException } from '@nestjs/common';
import { EventsController } from './events.module';
import type { PrismaService } from '../prisma/prisma.service';

describe('EventsController', () => {
  const sampleEvents = [
    {
      id: 1,
      tag: 'BEDAH SASTRA',
      title: 'Menulis Nasional Cerpen, Sastra',
      description: 'Telaah kritis manuskrip sastra klasik.',
      dateLabel: '24 OKT • 14:00 WIB',
      isPrimary: true,
    },
  ];

  it('mengembalikan daftar event terurut primary dulu', async () => {
    const prisma = {
      event: { findMany: jest.fn().mockResolvedValue(sampleEvents) },
    };
    const controller = new EventsController(prisma as unknown as PrismaService);
    const res = await controller.findAll();

    expect(res).toEqual(sampleEvents);
    expect(prisma.event.findMany).toHaveBeenCalledWith({
      orderBy: [{ isPrimary: 'desc' }, { id: 'asc' }],
    });
  });

  it('mengembalikan detail event berdasarkan id dan lempar 404 jika tidak ada', async () => {
    const prisma = {
      event: {
        findUnique: jest
          .fn()
          .mockResolvedValueOnce(sampleEvents[0])
          .mockResolvedValueOnce(null),
      },
    };
    const controller = new EventsController(prisma as unknown as PrismaService);

    expect(await controller.findOne(1)).toEqual(sampleEvents[0]);
    await expect(controller.findOne(999)).rejects.toThrow(NotFoundException);
  });
});
