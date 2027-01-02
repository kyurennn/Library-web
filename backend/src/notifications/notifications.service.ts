import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { createAutoNotifications } from './auto-notifications';

const NOTIFICATION_SELECT = {
  id: true,
  type: true,
  key: true,
  title: true,
  message: true,
  isRead: true,
  createdAt: true,
} as const;

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(user: AuthUser) {
    if (user.role === 'MEMBER') await createAutoNotifications(this.prisma, user.id);
    return this.prisma.notification.findMany({
      where: { userId: user.id },
      select: NOTIFICATION_SELECT,
      orderBy: { createdAt: 'desc' },
    });
  }

  async markAsRead(user: AuthUser, id: number) {
    const row = await this.prisma.notification.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Notifikasi tidak ditemukan.');
    if (row.userId !== user.id) throw new ForbiddenException('Anda tidak berhak mengakses notifikasi ini.');

    return this.prisma.notification.update({
      where: { id },
      data: { isRead: true },
      select: NOTIFICATION_SELECT,
    });
  }

  async markAllAsRead(user: AuthUser) {
    const result = await this.prisma.notification.updateMany({
      where: { userId: user.id, isRead: false },
      data: { isRead: true },
    });
    return { updatedCount: result.count };
  }
}
