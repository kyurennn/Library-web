import { BadRequestException } from '@nestjs/common';
import { RoomsController } from './rooms.module';
import type { PrismaService } from '../prisma/prisma.service';

describe('RoomsController', () => {
  const sampleRooms = [
    {
      id: 1,
      code: 'meeting-a',
      name: 'Ruangan Meeting A',
      type: 'MEETING',
      category: 'Studio bersama',
      imageUrl: 'https://cdn.example/meeting.jpg',
      capacityMin: 4,
      capacityMax: 8,
      location: 'Lantai 3 · Sayap Barat',
      facilities: ['Proyektor', 'Whiteboard'],
    },
    {
      id: 2,
      code: 'private-1',
      name: 'Private Study 1',
      type: 'PRIVATE',
      capacityMin: 1,
      capacityMax: 2,
      location: 'Lantai 2 · Zona Tenang',
      facilities: ['AC', 'Colokan'],
    },
  ];

  const sampleSlots = [
    { id: 1, startTime: '08:00', endTime: '10:00', sortOrder: 1 },
    { id: 2, startTime: '10:00', endTime: '12:00', sortOrder: 2 },
  ];

  function createController(bookedRows: { roomId: number; slotId: number }[] = []) {
    const prisma = {
      room: { findMany: jest.fn().mockResolvedValue(sampleRooms) },
      timeSlot: { findMany: jest.fn().mockResolvedValue(sampleSlots) },
      reservation: { findMany: jest.fn().mockResolvedValue(bookedRows) },
    };
    return {
      controller: new RoomsController(prisma as unknown as PrismaService),
      prisma,
    };
  }

  it('mengembalikan ruangan dan sesi waktu tanpa query date', async () => {
    const { controller, prisma } = createController();
    const res = await controller.findAll();

    expect(res.date).toBeNull();
    expect(res.rooms).toHaveLength(2);
    expect(res.rooms[0]).toMatchObject({ category: 'Studio bersama', imageUrl: 'https://cdn.example/meeting.jpg' });
    expect(res.rooms[0].bookedSlotIds).toEqual([]);
    expect(res.timeSlots[0].label).toBe('08:00–10:00');
    expect(prisma.reservation.findMany).not.toHaveBeenCalled();
  });

  it('mengisi bookedSlotIds sesuai reservasi APPROVED pada tanggal yang diminta', async () => {
    const { controller, prisma } = createController([
      { roomId: 1, slotId: 2 },
      { roomId: 1, slotId: 1 },
    ]);
    const res = await controller.findAll('2027-01-15');

    expect(res.date).toBe('2027-01-15');
    expect(res.rooms[0].bookedSlotIds).toEqual([1, 2]);
    expect(res.rooms[1].bookedSlotIds).toEqual([]);
    expect(prisma.reservation.findMany).toHaveBeenCalledWith({
      where: { date: new Date(Date.UTC(2027, 0, 15)), status: 'APPROVED' },
      select: { roomId: true, slotId: true },
    });
  });

  it('mengembalikan ketersediaan slot lewat endpoint /rooms/availability', async () => {
    const { controller, prisma } = createController([{ roomId: 2, slotId: 1 }]);
    const res = await controller.availability('2027-01-15');

    expect(res.date).toBe('2027-01-15');
    expect(res.rooms[0].bookedSlotIds).toEqual([]);
    expect(res.rooms[1].bookedSlotIds).toEqual([1]);
    expect(prisma.reservation.findMany).toHaveBeenCalledWith({
      where: { date: new Date(Date.UTC(2027, 0, 15)), status: 'APPROVED' },
      select: { roomId: true, slotId: true },
    });
  });

  it('menolak /rooms/availability tanpa tanggal atau dengan tanggal tidak valid', async () => {
    const { controller } = createController();
    await expect(controller.availability(undefined)).rejects.toThrow(BadRequestException);
    await expect(controller.availability('   ')).rejects.toThrow(BadRequestException);
    await expect(controller.availability('2027-02-31')).rejects.toThrow(BadRequestException);
  });

  it('menolak format tanggal yang tidak valid', async () => {
    const { controller } = createController();
    await expect(controller.findAll('2027-02-31')).rejects.toThrow(BadRequestException);
    await expect(controller.findAll('15-01-2027')).rejects.toThrow(BadRequestException);
    await expect(controller.findAll(['2027-01-15'] as unknown as string)).rejects.toThrow(
      BadRequestException,
    );
  });
});
