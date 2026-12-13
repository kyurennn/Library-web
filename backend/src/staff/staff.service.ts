import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { Prisma, Role } from '../generated/prisma/client';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { SHIFT_TIME } from '../common/views/user.view';
import { PrismaService } from '../prisma/prisma.service';
import { CreateStaffDto, STAFF_ROLES, StaffQueryDto, UpdateStaffDto } from './dto/staff.dto';

/** Kolom aman yang diambil dari DB (tanpa passwordHash, cegah over-fetching & kebocoran hash). */
const STAFF_SELECT = {
  id: true,
  username: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  staffCode: true,
  shift: true,
  avatarUrl: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

type StaffRow = Prisma.UserGetPayload<{ select: typeof STAFF_SELECT }>;

function toStaffView(user: StaffRow) {
  return {
    id: user.id,
    username: user.username,
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    staffCode: user.staffCode,
    shift: user.shift,
    shiftTime: user.shift ? SHIFT_TIME[user.shift] : null,
    avatarUrl: user.avatarUrl,
    joinedAt: user.createdAt,
  };
}

function cleanStaffCode(code: string): string {
  return code.trim().replace(/^#/, '').toUpperCase();
}

function toUsernameSlug(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.|\.$/g, '');
}

@Injectable()
export class StaffService {
  constructor(private readonly prisma: PrismaService) {}

  buildWhere(query: StaffQueryDto): Prisma.UserWhereInput {
    const where: Prisma.UserWhereInput = {
      role: query.role ? (query.role as Role) : { in: [...STAFF_ROLES] },
    };
    if (query.isActive !== undefined) {
      where.isActive = query.isActive === 'true';
    }
    if (query.search) {
      const cleaned = query.search.replace(/^#/, '').trim();
      const contains = { contains: cleaned || query.search, mode: 'insensitive' as const };
      where.OR = [
        { name: contains },
        { email: contains },
        { username: contains },
        { staffCode: contains },
      ];
    }
    return where;
  }

  async findAll(query: StaffQueryDto) {
    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 20, 100);
    const where = this.buildWhere(query);
    const staffScope: Prisma.UserWhereInput = { role: { in: [...STAFF_ROLES] } };

    const [filteredTotal, rows, total, admin, staff, active] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        select: STAFF_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.user.count({ where: staffScope }),
      this.prisma.user.count({ where: { role: 'ADMIN' } }),
      this.prisma.user.count({ where: { role: 'STAFF' } }),
      this.prisma.user.count({ where: { ...staffScope, isActive: true } }),
    ]);

    return {
      data: rows.map(toStaffView),
      stats: { total, admin, staff, active },
      meta: {
        page,
        limit,
        total: filteredTotal,
        totalPages: Math.max(1, Math.ceil(filteredTotal / limit)),
      },
    };
  }

  async findOne(id: number) {
    const user = await this.findStaffOrThrow(id);
    return toStaffView(user);
  }

  async create(dto: CreateStaffDto) {
    const email = dto.email.toLowerCase();
    const staffCode = cleanStaffCode(dto.staffCode);
    const username = dto.username?.trim() || toUsernameSlug(dto.name) || staffCode.toLowerCase();

    await this.assertUnique({ email, staffCode, username });

    const rawPassword = dto.password || process.env.SEED_DEFAULT_PASSWORD || 'Password123!';
    const passwordHash = await bcrypt.hash(rawPassword, 10);

    const created = await this.prisma.user.create({
      data: {
        username,
        email,
        passwordHash,
        name: dto.name,
        role: dto.role,
        shift: dto.shift,
        staffCode,
        isActive: dto.isActive ?? true,
      },
      select: STAFF_SELECT,
    });

    return toStaffView(created);
  }

  async update(id: number, dto: UpdateStaffDto, actor: AuthUser) {
    const existing = await this.findStaffOrThrow(id);

    const nextRole = dto.role ?? existing.role;
    const nextActive = dto.isActive ?? existing.isActive;

    // Aturan 1: Admin tidak boleh menonaktifkan akunnya sendiri.
    if (existing.id === actor.id && !nextActive) {
      throw new ForbiddenException('Anda tidak dapat menonaktifkan akun yang sedang digunakan.');
    }

    // Aturan 2: Minimal satu Administrator aktif wajib dipertahankan.
    await this.assertNotRemovingLastAdmin(existing, nextRole, nextActive);

    const email = dto.email !== undefined ? dto.email.toLowerCase() : undefined;
    const staffCode = dto.staffCode !== undefined ? cleanStaffCode(dto.staffCode) : undefined;
    const username = dto.username !== undefined ? dto.username.trim() : undefined;

    await this.assertUnique({ email, staffCode, username }, id);

    const passwordHash = dto.password ? await bcrypt.hash(dto.password, 10) : undefined;

    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(email !== undefined ? { email } : {}),
        ...(username !== undefined ? { username } : {}),
        ...(staffCode !== undefined ? { staffCode } : {}),
        ...(dto.role !== undefined ? { role: dto.role } : {}),
        ...(dto.shift !== undefined ? { shift: dto.shift } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        ...(passwordHash !== undefined ? { passwordHash } : {}),
      },
      select: STAFF_SELECT,
    });

    return toStaffView(updated);
  }

  async updateStatus(id: number, isActive: boolean, actor: AuthUser) {
    return this.update(id, { isActive }, actor);
  }

  async remove(id: number, actor: AuthUser) {
    const existing = await this.findStaffOrThrow(id);

    if (existing.id === actor.id) {
      throw new ForbiddenException('Anda tidak dapat menghapus akun Anda sendiri.');
    }

    await this.assertNotRemovingLastAdmin(existing, 'STAFF', false);

    const [handledLoans, reviewedReservations] = await Promise.all([
      this.prisma.loan.count({ where: { handledById: id } }),
      this.prisma.reservation.count({ where: { reviewedById: id } }),
    ]);

    if (handledLoans > 0 || reviewedReservations > 0) {
      throw new ConflictException(
        'Staf ini memiliki riwayat penanganan pinjaman atau reservasi dan tidak dapat dihapus. Nonaktifkan akun saja.',
      );
    }

    await this.prisma.user.delete({ where: { id } });
  }

  private async findStaffOrThrow(id: number): Promise<StaffRow> {
    const user = await this.prisma.user.findFirst({
      where: { id, role: { in: [...STAFF_ROLES] } },
      select: STAFF_SELECT,
    });
    if (!user) throw new NotFoundException('Data staf tidak ditemukan.');
    return user;
  }

  private async assertNotRemovingLastAdmin(existing: StaffRow, nextRole: Role, nextActive: boolean) {
    const wasActiveAdmin = existing.role === 'ADMIN' && existing.isActive;
    const staysActiveAdmin = nextRole === 'ADMIN' && nextActive;
    if (!wasActiveAdmin || staysActiveAdmin) return;

    const activeAdmins = await this.prisma.user.count({
      where: { role: 'ADMIN', isActive: true },
    });
    if (activeAdmins <= 1) {
      throw new ConflictException('Minimal satu Administrator aktif wajib dipertahankan.');
    }
  }

  private async assertUnique(
    fields: { email?: string; staffCode?: string; username?: string },
    excludeId?: number,
  ) {
    const notSelf = excludeId ? { NOT: { id: excludeId } } : {};

    if (fields.email) {
      const taken = await this.prisma.user.findFirst({
        where: { email: { equals: fields.email, mode: 'insensitive' }, ...notSelf },
        select: { id: true },
      });
      if (taken) throw new ConflictException('Email sudah digunakan oleh akun lain.');
    }

    if (fields.staffCode) {
      const taken = await this.prisma.user.findFirst({
        where: { staffCode: { equals: fields.staffCode, mode: 'insensitive' }, ...notSelf },
        select: { id: true },
      });
      if (taken) throw new ConflictException(`ID Staf #${fields.staffCode} sudah terdaftar.`);
    }

    if (fields.username) {
      const taken = await this.prisma.user.findFirst({
        where: { username: { equals: fields.username, mode: 'insensitive' }, ...notSelf },
        select: { id: true },
      });
      if (taken) throw new ConflictException('Username sudah digunakan oleh akun lain.');
    }
  }
}
