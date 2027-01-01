import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ReservationsService } from './reservations.service';

const member: AuthUser = { id: 1, username: 'm', name: 'M', email: 'm@t.id', role: 'MEMBER' };
const staff: AuthUser = { ...member, id: 2, role: 'STAFF' };
const dto = { roomId: 1, slotId: 2, date: '2027-01-15', people: 6, purpose: 'Diskusi' };
const date = new Date(dto.date);
const room = { name: 'Meeting Room A', capacityMin: 5, capacityMax: 10, isActive: true };
const slot = { startTime: '10:00', endTime: '12:00' };
const row = {
  ...dto, id: 9, date, room, slot, status: 'PENDING', requesterId: member.id,
  requester: { name: member.name, memberCode: 'LIB-1', passwordHash: 'rahasia' },
};
const conflict = 'Ruangan sudah dipesan pada tanggal dan sesi tersebut.';

function makeService() {
  const prisma = {
    room: { findUnique: jest.fn().mockResolvedValue(room) },
    timeSlot: { findUnique: jest.fn().mockResolvedValue(slot) },
    reservation: {
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      findMany: jest.fn().mockResolvedValue([row]),
      findUnique: jest.fn().mockResolvedValue(row),
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockImplementation(({ data }) => ({ ...row, ...data })),
      update: jest.fn().mockImplementation(({ data }) => ({ ...row, ...data })),
    },
    $transaction: jest.fn(),
  };
  prisma.$transaction.mockImplementation((run) => run(prisma));
  return { prisma, service: new ReservationsService(prisma as unknown as PrismaService) };
}

const offset = process.env.APP_UTC_OFFSET_HOURS;
beforeEach(() => {
  process.env.APP_UTC_OFFSET_HOURS = '7';
  jest.useFakeTimers().setSystemTime(new Date('2027-01-14T03:00:00Z'));
});
afterEach(() => {
  jest.useRealTimers();
  if (offset === undefined) delete process.env.APP_UTC_OFFSET_HOURS;
  else process.env.APP_UTC_OFFSET_HOURS = offset;
});

describe('ReservationsService.findAll', () => {
  it('membatasi anggota dan menggabungkan filter, terbaru dahulu', async () => {
    const { service, prisma } = makeService();
    const result = await service.findAll({ status: 'PENDING', date: dto.date, roomId: 1 }, member);
    expect(prisma.reservation.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { requesterId: 1, status: 'PENDING', date, roomId: 1 },
      orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
    }));
    expect(result).toMatchObject([{ memberId: 'LIB-1', room: room.name, time: '10:00–12:00', date: dto.date }]);
    expect(JSON.stringify(result)).not.toContain('rahasia');
  });

  it.each(['STAFF', 'ADMIN'] as const)('%s melihat seluruh reservasi', async (role) => {
    const { service, prisma } = makeService();
    await service.findAll({}, { ...staff, role });
    expect(prisma.reservation.findMany.mock.calls[0][0].where).toEqual({});
  });
});

describe('ReservationsService.create', () => {
  it('menyimpan PENDING dengan id anggota dari JWT', async () => {
    const { service, prisma } = makeService();
    await expect(service.create(dto, member)).resolves.toMatchObject({ status: 'PENDING', requesterId: 1 });
    expect(prisma.reservation.create.mock.calls[0][0].data).toMatchObject({ ...dto, date, status: 'PENDING', requesterId: 1 });
  });

  it('404 bila ruangan tidak ditemukan', async () => {
    const { service, prisma } = makeService();
    prisma.room.findUnique.mockResolvedValue(null);
    await expect(service.create(dto, member)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('menolak ruangan tidak aktif', async () => {
    const { service, prisma } = makeService();
    prisma.room.findUnique.mockResolvedValue({ ...room, isActive: false });
    await expect(service.create(dto, member)).rejects.toThrow('Ruangan tidak aktif.');
  });

  it('404 bila sesi tidak ditemukan', async () => {
    const { service, prisma } = makeService();
    prisma.timeSlot.findUnique.mockResolvedValue(null);
    await expect(service.create(dto, member)).rejects.toBeInstanceOf(NotFoundException);
  });

  it.each(['2027-02-31', '2027-01-13', '2027-01-14'])('menolak tanggal atau sesi %s', async (value) => {
    const { service } = makeService();
    await expect(service.create({ ...dto, date: value }, member)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('masih menerima satu detik sebelum mulai sesuai zona waktu aplikasi', async () => {
    process.env.APP_UTC_OFFSET_HOURS = '8';
    jest.setSystemTime(new Date('2027-01-15T01:59:59Z'));
    const { service } = makeService();
    await expect(service.create(dto, member)).resolves.toMatchObject({ status: 'PENDING' });
    jest.advanceTimersByTime(1000);
    await expect(service.create(dto, member)).rejects.toThrow('Sesi sudah dimulai');
  });

  it.each([4, 11])('menolak %i orang di luar kapasitas', async (people) => {
    const { service } = makeService();
    await expect(service.create({ ...dto, people }, member)).rejects.toThrow('Jumlah peserta');
  });

  it.each([
    ['APPROVED', 1, date, 2, true],
    ['APPROVED', 1, date, 3, false],
    ['APPROVED', 2, date, 2, false],
    ['APPROVED', 1, new Date('2027-01-16'), 2, false],
    ['REJECTED', 1, date, 2, false],
    ['PENDING', 1, date, 2, false],
  ])('cek %s ruang %i tanggal %s sesi %i', async (status, roomId, day, slotId, blocked) => {
    const { service, prisma } = makeService();
    prisma.reservation.findFirst.mockImplementation(({ where }) =>
      where.status === status && where.roomId === roomId && where.slotId === slotId && where.date.getTime() === Number(day)
        ? { id: 8 } : null);
    const result = service.create(dto, member);
    if (blocked) {
      await expect(result).rejects.toThrow(conflict);
      expect(prisma.reservation.create).not.toHaveBeenCalled();
    } else {
      await expect(result).resolves.toMatchObject({ status: 'PENDING' });
    }
  });
});

describe('ReservationsService.review', () => {
  it.each([['approve', 'APPROVED'], ['reject', 'REJECTED']] as const)('%s mencatat staf dan waktu', async (action, status) => {
    const { service, prisma } = makeService();
    if (action === 'reject') prisma.reservation.findFirst.mockResolvedValue({ id: 8 });
    const data = { status, reviewedById: staff.id, reviewedAt: new Date() };
    await expect(service[action](9, staff)).resolves.toMatchObject(data);
    expect(prisma.reservation.update.mock.calls[0][0]).toMatchObject({ where: { id: 9, status: 'PENDING' }, data });
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: 'Serializable' });
    if (action === 'reject') expect(prisma.reservation.findFirst).not.toHaveBeenCalled();
  });

  it.each(['approve', 'reject'] as const)('%s hanya untuk reservasi PENDING yang ada', async (action) => {
    const { service, prisma } = makeService();
    prisma.reservation.findUnique.mockResolvedValueOnce(null).mockResolvedValue({ ...row, status: 'APPROVED' });
    await expect(service[action](9, staff)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service[action](9, staff)).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.reservation.update).not.toHaveBeenCalled();
  });

  it('memeriksa ulang aktivitas ruangan dan waktu sesi', async () => {
    const { service, prisma } = makeService();
    prisma.room.findUnique.mockResolvedValueOnce({ ...room, isActive: false });
    await expect(service.approve(9, staff)).rejects.toThrow('Ruangan tidak aktif.');
    jest.setSystemTime(new Date('2027-01-15T06:00:00Z'));
    await expect(service.approve(9, staff)).rejects.toThrow('Sesi sudah dimulai');
  });

  it('menolak persetujuan bila slot bentrok', async () => {
    const { service, prisma } = makeService();
    prisma.reservation.findFirst.mockResolvedValue({ id: 8 });
    await expect(service.approve(9, staff)).rejects.toThrow(conflict);
    expect(prisma.reservation.update).not.toHaveBeenCalled();
  });

  it('memeriksa ulang bentrok saat COMMIT gagal di adapter pg', async () => {
    const { service, prisma } = makeService();
    prisma.$transaction.mockRejectedValueOnce(new Error('Konflik', { cause: { kind: 'TransactionWriteConflict' } }));
    prisma.reservation.findFirst.mockResolvedValue({ id: 8 });
    await expect(service.approve(9, staff)).rejects.toThrow(conflict);
    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
  });

  it.each([['P2034', 3], ['P2002', 1]] as const)('mengembalikan 409 saat %s', async (code, attempts) => {
    const { service, prisma } = makeService();
    prisma.$transaction.mockRejectedValue(new Prisma.PrismaClientKnownRequestError('Konflik', { code, clientVersion: '7.10.1' }));
    await expect(service.approve(9, staff)).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.$transaction).toHaveBeenCalledTimes(attempts);
  });
});

describe('ReservationsService.cancel', () => {
  it.each(['PENDING', 'APPROVED'])('menghapus %s milik sendiri sebelum sesi', async status => {
    const { service, prisma } = makeService();
    prisma.reservation.findUnique.mockResolvedValue({ ...row, status });
    jest.setSystemTime(new Date('2027-01-15T02:59:59Z'));
    await service.cancel(9, member);
    expect(prisma.reservation.deleteMany).toHaveBeenCalledWith({ where: { id: 9, requesterId: member.id, status } });
  });

  it('membatasi pencarian ke pemilik dan menyembunyikan reservasi anggota lain', async () => {
    const { service, prisma } = makeService();
    prisma.reservation.findUnique.mockResolvedValue(null);
    await expect(service.cancel(9, member)).rejects.toThrow(NotFoundException);
    expect(prisma.reservation.findUnique.mock.calls[0][0].where).toEqual({ id: 9, requesterId: member.id });
    expect(prisma.reservation.deleteMany).not.toHaveBeenCalled();
  });

  it.each(['2027-01-15T03:00:00Z', '2027-01-16T01:00:00Z'])('menolak sesi yang sudah dimulai pada %s', async now => {
    jest.setSystemTime(new Date(now));
    const { service, prisma } = makeService();
    await expect(service.cancel(9, member)).rejects.toThrow(BadRequestException);
    expect(prisma.reservation.deleteMany).not.toHaveBeenCalled();
  });

  it('tidak menghapus penolakan atau menimpa keputusan petugas yang berubah', async () => {
    const { service, prisma } = makeService();
    prisma.reservation.findUnique.mockResolvedValueOnce({ ...row, status: 'REJECTED' });
    await expect(service.cancel(9, member)).rejects.toThrow(ConflictException);
    expect(prisma.reservation.deleteMany).not.toHaveBeenCalled();
    prisma.reservation.deleteMany.mockResolvedValueOnce({ count: 0 });
    await expect(service.cancel(9, member)).rejects.toThrow(ConflictException);
  });
});
