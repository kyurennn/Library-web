import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { createAutoNotifications } from './auto-notifications';
import { NotificationsService } from './notifications.service';

jest.mock('./auto-notifications', () => ({ createAutoNotifications: jest.fn() }));

const me: AuthUser = { id: 1, username: 'rayka', name: 'Rayka', email: 'rayka@t.id', role: 'MEMBER' };

function makeService() {
  const prisma = {
    notification: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
  };
  const service = new NotificationsService(prisma as unknown as PrismaService);
  return { prisma, service };
}

describe('NotificationsService', () => {
  it('findAll mengambil notifikasi milik user urut terbaru', async () => {
    const { prisma, service } = makeService();
    const createdAt = new Date('2026-12-28T10:00:00Z');
    const items = [
      { id: 1, type: 'FRIEND_REQUEST', title: 'Budi ingin berteman', message: 'LIB-002 mengirim permintaan pertemanan', isRead: false, createdAt },
    ];
    prisma.notification.findMany.mockResolvedValue(items);

    await expect(service.findAll(me)).resolves.toEqual(items);
    expect(prisma.notification.findMany).toHaveBeenCalledWith({
      where: { userId: 1 },
      select: { id: true, type: true, key: true, title: true, message: true, isRead: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
  });

  it('findAll membuat pengingat lebih dulu, khusus anggota', async () => {
    const { prisma, service } = makeService();
    const create = jest.mocked(createAutoNotifications);
    create.mockClear();
    prisma.notification.findMany.mockResolvedValue([]);

    await service.findAll({ ...me, role: 'STAFF' });
    expect(create).not.toHaveBeenCalled();

    await service.findAll(me);
    expect(create).toHaveBeenCalledWith(prisma, 1);
    expect(create.mock.invocationCallOrder[0]).toBeLessThan(prisma.notification.findMany.mock.invocationCallOrder[1]);
  });

  it('markAsRead menolak jika tidak ditemukan atau bukan milik user', async () => {
    const { prisma, service } = makeService();
    prisma.notification.findUnique.mockResolvedValueOnce(null);
    await expect(service.markAsRead(me, 99)).rejects.toBeInstanceOf(NotFoundException);

    prisma.notification.findUnique.mockResolvedValueOnce({ id: 2, userId: 2, isRead: false });
    await expect(service.markAsRead(me, 2)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('markAsRead menandai notifikasi milik user sebagai sudah dibaca', async () => {
    const { prisma, service } = makeService();
    const createdAt = new Date('2026-12-28T10:00:00Z');
    prisma.notification.findUnique.mockResolvedValue({ id: 5, userId: 1, isRead: false });
    prisma.notification.update.mockResolvedValue({
      id: 5,
      type: 'INFO',
      title: 'Info',
      message: 'Pesan',
      isRead: true,
      createdAt,
    });

    await expect(service.markAsRead(me, 5)).resolves.toMatchObject({ id: 5, isRead: true });
    expect(prisma.notification.update).toHaveBeenCalledWith({
      where: { id: 5 },
      data: { isRead: true },
      select: { id: true, type: true, key: true, title: true, message: true, isRead: true, createdAt: true },
    });
  });

  it('markAllAsRead menandai semua notifikasi belum dibaca milik user', async () => {
    const { prisma, service } = makeService();
    prisma.notification.updateMany.mockResolvedValue({ count: 3 });

    await expect(service.markAllAsRead(me)).resolves.toEqual({ updatedCount: 3 });
    expect(prisma.notification.updateMany).toHaveBeenCalledWith({
      where: { userId: 1, isRead: false },
      data: { isRead: true },
    });
  });
});
