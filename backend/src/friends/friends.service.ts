import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { ACTIVE_WINDOW_MS } from '../locations/library-zones';
import { PrismaService } from '../prisma/prisma.service';
import { CreateFriendRequestDto } from './dto/friend.dto';
import { isOnline } from './online';

const MEMBER_SELECT = { id: true, name: true, memberCode: true } as const;
// Status online dan zona hanya untuk teman yang sudah diterima.
const FRIEND_SELECT = {
  ...MEMBER_SELECT,
  avatarUrl: true,
  lastSeenAt: true,
  location: { select: { zone: true, updatedAt: true } },
} as const;

@Injectable()
export class FriendsService {
  constructor(private readonly prisma: PrismaService) {}

  async listFriends(user: AuthUser) {
    const rows = await this.prisma.friendship.findMany({
      where: {
        status: 'ACCEPTED',
        OR: [{ requesterId: user.id }, { addresseeId: user.id }],
      },
      include: {
        requester: { select: FRIEND_SELECT },
        addressee: { select: FRIEND_SELECT },
      },
      orderBy: { updatedAt: 'desc' },
    });

    const now = Date.now();
    return rows.map((row) => {
      const other = row.requesterId === user.id ? row.addressee : row.requester;
      const location = other.location;
      return {
        id: row.id,
        name: other.name,
        memberCode: other.memberCode,
        status: 'accepted' as const,
        avatarUrl: other.avatarUrl,
        isOnline: isOnline(other.lastSeenAt, now),
        // Kosong bila teman tidak berbagi lokasi atau posisinya sudah lama
        zone: location && now - location.updatedAt.getTime() <= ACTIVE_WINDOW_MS ? location.zone : null,
      };
    });
  }

  async listRequests(user: AuthUser) {
    const rows = await this.prisma.friendship.findMany({
      where: { addresseeId: user.id, status: 'PENDING' },
      include: { requester: { select: MEMBER_SELECT } },
      orderBy: { createdAt: 'desc' },
    });

    return rows.map((row) => ({
      id: row.id,
      status: 'incoming' as const,
      requestedAt: row.createdAt,
      requester: {
        id: row.requester.id,
        name: row.requester.name,
        memberCode: row.requester.memberCode,
      },
    }));
  }

  async search(user: AuthUser, rawQuery?: string) {
    const relations = await this.prisma.friendship.findMany({
      where: { OR: [{ requesterId: user.id }, { addresseeId: user.id }] },
      select: { requesterId: true, addresseeId: true },
    });

    const excludedIds = new Set<number>([user.id]);
    for (const rel of relations) {
      excludedIds.add(rel.requesterId);
      excludedIds.add(rel.addresseeId);
    }

    const q = rawQuery?.trim();
    const users = await this.prisma.user.findMany({
      where: {
        role: 'MEMBER',
        isActive: true,
        id: { notIn: [...excludedIds] },
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: 'insensitive' } },
                { username: { contains: q, mode: 'insensitive' } },
                { memberCode: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      select: MEMBER_SELECT,
      orderBy: { name: 'asc' },
      take: 50,
    });

    return users.map((u) => ({
      id: u.id,
      name: u.name,
      memberCode: u.memberCode,
      status: 'directory' as const,
    }));
  }

  async sendRequest(user: AuthUser, dto: CreateFriendRequestDto) {
    if (dto.memberId === user.id) {
      throw new BadRequestException('Tidak dapat mengirim permintaan pertemanan ke diri sendiri.');
    }

    const target = await this.prisma.user.findUnique({
      where: { id: dto.memberId },
      select: { ...MEMBER_SELECT, role: true, isActive: true },
    });
    if (!target || !target.isActive || target.role !== 'MEMBER') {
      throw new NotFoundException('Anggota tidak ditemukan.');
    }

    const existing = await this.prisma.friendship.findFirst({
      where: {
        OR: [
          { requesterId: user.id, addresseeId: dto.memberId },
          { requesterId: dto.memberId, addresseeId: user.id },
        ],
      },
    });
    if (existing) {
      throw new ConflictException(
        existing.status === 'ACCEPTED' ? 'Sudah berteman dengan anggota ini.' : 'Permintaan pertemanan sudah ada.',
      );
    }

    const sender = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: { name: true, memberCode: true, username: true },
    });
    const senderName = sender?.name ?? user.name;
    const senderCode = sender?.memberCode ?? sender?.username ?? user.username;

    return this.prisma.$transaction(async (tx) => {
      const friendship = await tx.friendship.create({
        data: { requesterId: user.id, addresseeId: dto.memberId, status: 'PENDING' },
      });

      await tx.notification.create({
        data: {
          userId: dto.memberId,
          type: 'FRIEND_REQUEST',
          title: `${senderName} ingin berteman`,
          message: `${senderCode} mengirim permintaan pertemanan`,
        },
      });

      return {
        id: friendship.id,
        status: 'pending' as const,
        requestedAt: friendship.createdAt,
        addressee: { id: target.id, name: target.name, memberCode: target.memberCode },
      };
    });
  }

  async acceptRequest(user: AuthUser, id: number) {
    const row = await this.prisma.friendship.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Permintaan pertemanan tidak ditemukan.');
    if (row.addresseeId !== user.id) throw new ForbiddenException('Anda tidak berhak menyetujui permintaan ini.');
    if (row.status !== 'PENDING') throw new BadRequestException('Permintaan pertemanan sudah diproses.');

    const updated = await this.prisma.friendship.update({
      where: { id },
      data: { status: 'ACCEPTED' },
      include: { requester: { select: MEMBER_SELECT } },
    });

    return {
      id: updated.id,
      name: updated.requester.name,
      memberCode: updated.requester.memberCode,
      status: 'accepted' as const,
    };
  }

  async declineRequest(user: AuthUser, id: number) {
    const row = await this.prisma.friendship.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Permintaan pertemanan tidak ditemukan.');
    if (row.addresseeId !== user.id) throw new ForbiddenException('Anda tidak berhak menolak permintaan ini.');
    if (row.status !== 'PENDING') throw new BadRequestException('Permintaan pertemanan sudah diproses.');

    await this.prisma.friendship.delete({ where: { id } });
    return { id, declined: true };
  }

  async removeFriend(user: AuthUser, id: number) {
    const row = await this.prisma.friendship.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Pertemanan tidak ditemukan.');
    if (row.requesterId !== user.id && row.addresseeId !== user.id) {
      throw new ForbiddenException('Anda tidak berhak menghapus pertemanan ini.');
    }
    if (row.status !== 'ACCEPTED') {
      throw new BadRequestException('Data bukan pertemanan aktif.');
    }

    await this.prisma.friendship.delete({ where: { id } });
    return { id, removed: true };
  }
}
