import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { FriendsService } from './friends.service';

const me: AuthUser = { id: 1, username: 'rayka', name: 'Rayka', email: 'rayka@t.id', role: 'MEMBER' };

function makeService() {
  const tx = {
    friendship: { create: jest.fn() },
    notification: { create: jest.fn() },
  };
  const prisma = {
    friendship: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    user: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
    },
    $transaction: jest.fn((fn: (client: typeof tx) => unknown) => fn(tx)),
  };
  const service = new FriendsService(prisma as unknown as PrismaService);
  return { prisma, tx, service };
}

describe('FriendsService', () => {
  it('listFriends mengembalikan teman ACCEPTED dari kedua sisi relasi', async () => {
    const { prisma, service } = makeService();
    const now = Date.now();
    const location = (minutes: number) => ({ zone: 'Lobi', updatedAt: new Date(now - minutes * 60_000) });
    prisma.friendship.findMany.mockResolvedValue([
      {
        id: 10,
        requesterId: 1,
        addresseeId: 2,
        status: 'ACCEPTED',
        requester: { id: 1, name: 'Rayka', memberCode: 'LIB-001' },
        addressee: { id: 2, name: 'Budi', memberCode: 'LIB-002', avatarUrl: 'b.png', lastSeenAt: new Date(now - 30_000), location: location(1) },
      },
      {
        id: 11,
        requesterId: 3,
        addresseeId: 1,
        status: 'ACCEPTED',
        requester: { id: 3, name: 'Siti', memberCode: 'LIB-003', avatarUrl: null, lastSeenAt: new Date(now - 61_000), location: location(6) },
        addressee: { id: 1, name: 'Rayka', memberCode: 'LIB-001' },
      },
      {
        id: 12,
        requesterId: 1,
        addresseeId: 4,
        status: 'ACCEPTED',
        requester: { id: 1, name: 'Rayka', memberCode: 'LIB-001' },
        addressee: { id: 4, name: 'Andi', memberCode: 'LIB-004', avatarUrl: null, lastSeenAt: null, location: null },
      },
    ]);

    await expect(service.listFriends(me)).resolves.toEqual([
      { id: 10, name: 'Budi', memberCode: 'LIB-002', status: 'accepted', avatarUrl: 'b.png', isOnline: true, zone: 'Lobi' },
      { id: 11, name: 'Siti', memberCode: 'LIB-003', status: 'accepted', avatarUrl: null, isOnline: false, zone: null },
      { id: 12, name: 'Andi', memberCode: 'LIB-004', status: 'accepted', avatarUrl: null, isOnline: false, zone: null },
    ]);
  });

  it('listRequests mengembalikan permintaan masuk PENDING', async () => {
    const { prisma, service } = makeService();
    const createdAt = new Date('2026-12-28T10:00:00Z');
    prisma.friendship.findMany.mockResolvedValue([
      {
        id: 21,
        requesterId: 4,
        addresseeId: 1,
        status: 'PENDING',
        createdAt,
        requester: { id: 4, name: 'Andi', memberCode: 'LIB-004' },
      },
    ]);

    await expect(service.listRequests(me)).resolves.toEqual([
      {
        id: 21,
        status: 'incoming',
        requestedAt: createdAt,
        requester: { id: 4, name: 'Andi', memberCode: 'LIB-004' },
      },
    ]);
  });

  it('search mengecualikan diri sendiri dan relasi yang sudah ada', async () => {
    const { prisma, service } = makeService();
    prisma.friendship.findMany.mockResolvedValue([
      { requesterId: 1, addresseeId: 2 },
      { requesterId: 3, addresseeId: 1 },
    ]);
    prisma.user.findMany.mockResolvedValue([{ id: 5, name: 'Dewi', memberCode: 'LIB-005' }]);

    await expect(service.search(me, ' dewi ')).resolves.toEqual([
      { id: 5, name: 'Dewi', memberCode: 'LIB-005', status: 'directory' },
    ]);

    const where = prisma.user.findMany.mock.calls[0][0].where;
    expect(where.role).toBe('MEMBER');
    expect(where.id.notIn).toEqual(expect.arrayContaining([1, 2, 3]));
    expect(where.OR).toEqual([
      { name: { contains: 'dewi', mode: 'insensitive' } },
      { username: { contains: 'dewi', mode: 'insensitive' } },
      { memberCode: { contains: 'dewi', mode: 'insensitive' } },
    ]);
  });

  it('sendRequest menolak permintaan ke diri sendiri', async () => {
    const { service } = makeService();
    await expect(service.sendRequest(me, { memberId: 1 })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('sendRequest menolak jika target tidak ditemukan', async () => {
    const { prisma, service } = makeService();
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(service.sendRequest(me, { memberId: 99 })).rejects.toBeInstanceOf(NotFoundException);
  });

  it('sendRequest menolak jika sudah berteman atau pending', async () => {
    const { prisma, service } = makeService();
    prisma.user.findUnique.mockResolvedValue({ id: 2, name: 'Budi', memberCode: 'LIB-002', role: 'MEMBER', isActive: true });
    prisma.friendship.findFirst.mockResolvedValue({ id: 5, status: 'PENDING' });
    await expect(service.sendRequest(me, { memberId: 2 })).rejects.toBeInstanceOf(ConflictException);
  });

  it('sendRequest menyimpan friendship PENDING dan membuat notifikasi FRIEND_REQUEST', async () => {
    const { prisma, tx, service } = makeService();
    const createdAt = new Date('2026-12-28T11:00:00Z');
    prisma.user.findUnique
      .mockResolvedValueOnce({ id: 2, name: 'Budi', memberCode: 'LIB-002', role: 'MEMBER', isActive: true })
      .mockResolvedValueOnce({ name: 'Rayka', memberCode: 'LIB-001', username: 'rayka' });
    prisma.friendship.findFirst.mockResolvedValue(null);
    tx.friendship.create.mockResolvedValue({ id: 30, requesterId: 1, addresseeId: 2, status: 'PENDING', createdAt });
    tx.notification.create.mockResolvedValue({ id: 100 });

    await expect(service.sendRequest(me, { memberId: 2 })).resolves.toEqual({
      id: 30,
      status: 'pending',
      requestedAt: createdAt,
      addressee: { id: 2, name: 'Budi', memberCode: 'LIB-002' },
    });

    expect(tx.notification.create).toHaveBeenCalledWith({
      data: {
        userId: 2,
        type: 'FRIEND_REQUEST',
        title: 'Rayka ingin berteman',
        message: 'LIB-001 mengirim permintaan pertemanan',
      },
    });
  });

  it('acceptRequest memvalidasi addressee dan status PENDING lalu mengubah ke ACCEPTED', async () => {
    const { prisma, service } = makeService();
    prisma.friendship.findUnique.mockResolvedValueOnce({ id: 21, requesterId: 4, addresseeId: 99, status: 'PENDING' });
    await expect(service.acceptRequest(me, 21)).rejects.toBeInstanceOf(ForbiddenException);

    prisma.friendship.findUnique.mockResolvedValueOnce({ id: 21, requesterId: 4, addresseeId: 1, status: 'ACCEPTED' });
    await expect(service.acceptRequest(me, 21)).rejects.toBeInstanceOf(BadRequestException);

    prisma.friendship.findUnique.mockResolvedValueOnce({ id: 21, requesterId: 4, addresseeId: 1, status: 'PENDING' });
    prisma.friendship.update.mockResolvedValue({
      id: 21,
      status: 'ACCEPTED',
      requester: { id: 4, name: 'Andi', memberCode: 'LIB-004' },
    });

    await expect(service.acceptRequest(me, 21)).resolves.toEqual({
      id: 21,
      name: 'Andi',
      memberCode: 'LIB-004',
      status: 'accepted',
    });
  });

  it('declineRequest memvalidasi addressee dan menghapus baris PENDING', async () => {
    const { prisma, service } = makeService();
    prisma.friendship.findUnique.mockResolvedValueOnce({ id: 21, requesterId: 4, addresseeId: 99, status: 'PENDING' });
    await expect(service.declineRequest(me, 21)).rejects.toBeInstanceOf(ForbiddenException);

    prisma.friendship.findUnique.mockResolvedValueOnce({ id: 21, requesterId: 4, addresseeId: 1, status: 'PENDING' });
    await expect(service.declineRequest(me, 21)).resolves.toEqual({ id: 21, declined: true });
    expect(prisma.friendship.delete).toHaveBeenCalledWith({ where: { id: 21 } });
  });

  it('removeFriend memvalidasi kepemilikan dan status ACCEPTED lalu menghapus', async () => {
    const { prisma, service } = makeService();
    prisma.friendship.findUnique.mockResolvedValueOnce({ id: 10, requesterId: 2, addresseeId: 3, status: 'ACCEPTED' });
    await expect(service.removeFriend(me, 10)).rejects.toBeInstanceOf(ForbiddenException);

    prisma.friendship.findUnique.mockResolvedValueOnce({ id: 10, requesterId: 1, addresseeId: 2, status: 'PENDING' });
    await expect(service.removeFriend(me, 10)).rejects.toBeInstanceOf(BadRequestException);

    prisma.friendship.findUnique.mockResolvedValueOnce({ id: 10, requesterId: 1, addresseeId: 2, status: 'ACCEPTED' });
    await expect(service.removeFriend(me, 10)).resolves.toEqual({ id: 10, removed: true });
    expect(prisma.friendship.delete).toHaveBeenCalledWith({ where: { id: 10 } });
  });
});
