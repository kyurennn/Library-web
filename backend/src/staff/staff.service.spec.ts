import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { StaffService } from './staff.service';

const actorAdmin: AuthUser = {
  id: 1,
  username: 'Agnes Tachyon',
  name: 'Agnes Tachyon',
  email: 'agnes@perpus.example',
  role: 'ADMIN',
};

const sampleAdmin = {
  id: 1,
  username: 'Agnes Tachyon',
  name: 'Agnes Tachyon',
  email: 'agnes@perpus.example',
  role: 'ADMIN' as const,
  isActive: true,
  staffCode: 'ADM-01',
  shift: 'PAGI' as const,
  avatarUrl: null,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
};

const sampleStaff = {
  id: 2,
  username: 'raka.mahendra',
  name: 'Raka Mahendra',
  email: 'raka@perpus.example',
  role: 'STAFF' as const,
  isActive: true,
  staffCode: 'STF-02',
  shift: 'PAGI' as const,
  avatarUrl: null,
  createdAt: new Date('2026-01-02T00:00:00.000Z'),
};

describe('StaffService', () => {
  let service: StaffService;
  const prisma = {
    user: {
      count: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    loan: { count: jest.fn() },
    reservation: { count: jest.fn() },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [StaffService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = moduleRef.get(StaffService);
  });

  describe('buildWhere', () => {
    it('selalu membatasi scope ke STAFF dan ADMIN, serta menghapus # dari kata kunci', () => {
      // Arrange & Act
      const where = service.buildWhere({ search: '#ADM-01', isActive: 'true' });

      // Assert
      expect(where.role).toEqual({ in: ['STAFF', 'ADMIN'] });
      expect(where.isActive).toBe(true);
      expect(JSON.stringify(where.OR)).toContain('ADM-01');
      expect(JSON.stringify(where.OR)).not.toContain('#ADM-01');
    });
  });

  describe('findAll', () => {
    it('mengembalikan data staf terpaginasi, statistik ringkasan, dan tanpa passwordHash', async () => {
      // Arrange
      prisma.user.count
        .mockResolvedValueOnce(2) // filteredTotal
        .mockResolvedValueOnce(6) // total
        .mockResolvedValueOnce(2) // admin
        .mockResolvedValueOnce(4) // staff
        .mockResolvedValueOnce(5); // active
      prisma.user.findMany.mockResolvedValue([sampleAdmin, sampleStaff]);

      // Act
      const result = await service.findAll({ page: 1, limit: 20 });

      // Assert
      expect(result.data).toHaveLength(2);
      expect(result.data[0]).toMatchObject({
        id: 1,
        staffCode: 'ADM-01',
        shiftTime: '08:00 - 13:00',
      });
      expect(result.data[0]).not.toHaveProperty('passwordHash');
      expect(result.stats).toEqual({ total: 6, admin: 2, staff: 4, active: 5 });
      expect(result.meta).toEqual({ page: 1, limit: 20, total: 2, totalPages: 1 });
    });
  });

  describe('findOne', () => {
    it('melempar 404 jika staf tidak ditemukan', async () => {
      prisma.user.findFirst.mockResolvedValue(null);
      await expect(service.findOne(999)).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('create', () => {
    it('membuat staf baru dengan staffCode bersih dan hash bcrypt', async () => {
      // Arrange
      prisma.user.findFirst.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue(sampleStaff);

      // Act
      const created = await service.create({
        name: 'Raka Mahendra',
        email: 'Raka@Perpus.Example',
        staffCode: '#stf-02',
        role: 'STAFF',
        shift: 'PAGI',
      });

      // Assert
      expect(created.staffCode).toBe('STF-02');
      const createArg = prisma.user.create.mock.calls[0][0];
      expect(createArg.data.email).toBe('raka@perpus.example');
      expect(createArg.data.staffCode).toBe('STF-02');
      expect(createArg.data.username).toBe('raka.mahendra');
      expect(createArg.data.passwordHash).toMatch(/^\$2[aby]\$/);
    });

    it('menolak email duplikat dengan 409 Conflict', async () => {
      prisma.user.findFirst.mockResolvedValueOnce({ id: 9 });
      await expect(
        service.create({
          name: 'Baru',
          email: 'raka@perpus.example',
          staffCode: 'STF-99',
          role: 'STAFF',
          shift: 'PAGI',
        }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.user.create).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('menolak menonaktifkan akun sendiri (403 Forbidden)', async () => {
      prisma.user.findFirst.mockResolvedValueOnce(sampleAdmin);

      await expect(service.update(1, { isActive: false }, actorAdmin)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('menolak menurunkan peran Admin aktif terakhir menjadi STAFF (409 Conflict)', async () => {
      prisma.user.findFirst.mockResolvedValueOnce({ ...sampleAdmin, id: 4 });
      prisma.user.count.mockResolvedValueOnce(1);

      await expect(service.update(4, { role: 'STAFF' }, actorAdmin)).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('memperbolehkan menonaktifkan Admin lain jika masih ada minimal 2 Admin aktif', async () => {
      const otherAdmin = { ...sampleAdmin, id: 4, email: 'laras@perpus.example', staffCode: 'ADM-04' };
      prisma.user.findFirst.mockResolvedValueOnce(otherAdmin);
      prisma.user.count.mockResolvedValueOnce(2);
      prisma.user.update.mockResolvedValueOnce({ ...otherAdmin, isActive: false });

      const updated = await service.updateStatus(4, false, actorAdmin);

      expect(updated.isActive).toBe(false);
      expect(prisma.user.update).toHaveBeenCalledTimes(1);
    });
  });

  describe('remove', () => {
    it('menolak menghapus akun sendiri (403 Forbidden)', async () => {
      prisma.user.findFirst.mockResolvedValueOnce(sampleAdmin);

      await expect(service.remove(1, actorAdmin)).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.user.delete).not.toHaveBeenCalled();
    });

    it('menolak menghapus staf yang memiliki riwayat pinjaman/reservasi (409 Conflict)', async () => {
      prisma.user.findFirst.mockResolvedValueOnce(sampleStaff);
      prisma.loan.count.mockResolvedValueOnce(3);
      prisma.reservation.count.mockResolvedValueOnce(0);

      await expect(service.remove(2, actorAdmin)).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.user.delete).not.toHaveBeenCalled();
    });

    it('menghapus staf tanpa riwayat transaksi', async () => {
      prisma.user.findFirst.mockResolvedValueOnce(sampleStaff);
      prisma.loan.count.mockResolvedValueOnce(0);
      prisma.reservation.count.mockResolvedValueOnce(0);

      await service.remove(2, actorAdmin);

      expect(prisma.user.delete).toHaveBeenCalledWith({ where: { id: 2 } });
    });
  });
});
