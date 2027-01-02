import { Controller, Delete, HttpCode, Injectable, Module, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class PresenceService {
  constructor(private readonly prisma: PrismaService) {}

  /** Anggota dianggap online selama lastSeenAt belum lewat 60 detik. */
  async online(user: AuthUser) {
    await this.prisma.user.update({ where: { id: user.id }, data: { lastSeenAt: new Date() } });
  }

  async offline(user: AuthUser) {
    await this.prisma.user.update({ where: { id: user.id }, data: { lastSeenAt: null } });
  }
}

// Aplikasi mengirim tiap 30 detik dan banyak anggota bisa berbagi satu IP Wi-Fi kampus
@ApiTags('Presence')
@ApiBearerAuth()
@Roles('MEMBER')
@Throttle({ default: { limit: 900, ttl: 60_000 } })
@Controller('presence')
export class PresenceController {
  constructor(private readonly presence: PresenceService) {}

  @Put()
  @HttpCode(204)
  @ApiOperation({ summary: 'Menandai diri sedang memakai aplikasi' })
  online(@CurrentUser() user: AuthUser) {
    return this.presence.online(user);
  }

  @Delete()
  @HttpCode(204)
  @ApiOperation({ summary: 'Menandai diri sudah keluar dari aplikasi' })
  offline(@CurrentUser() user: AuthUser) {
    return this.presence.offline(user);
  }
}

@Module({ controllers: [PresenceController], providers: [PresenceService] })
export class PresenceModule {}
