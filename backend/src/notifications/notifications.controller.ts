import { Controller, Get, Param, ParseIntPipe, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { NotificationsService } from './notifications.service';

@ApiTags('Notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: 'Daftar inbox notifikasi; pengingat pinjaman, antrean, dan ruangan dibuat otomatis' })
  findAll(@CurrentUser() user: AuthUser) {
    return this.notifications.findAll(user);
  }

  @Patch('read-all')
  @ApiOperation({ summary: 'Tandai semua notifikasi sebagai sudah dibaca' })
  markAllAsRead(@CurrentUser() user: AuthUser) {
    return this.notifications.markAllAsRead(user);
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Tandai satu notifikasi sebagai sudah dibaca' })
  markAsRead(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.notifications.markAsRead(user, id);
  }
}
