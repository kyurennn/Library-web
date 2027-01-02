import { Controller, Delete, Injectable, Post, UploadedFile } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { toUserView } from '../common/views/user.view';
import { PrismaService } from '../prisma/prisma.service';
import { AcceptFile } from '../uploads/accept-file.decorator';
import { UploadsService } from '../uploads/uploads.service';
import type { UploadedFileData } from '../uploads/uploads.service';

@Injectable()
export class AvatarService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly uploads: UploadsService,
  ) {}

  async replace(userId: number, file?: UploadedFileData) {
    return this.save(userId, await this.uploads.upload(file, 'avatar'));
  }

  remove(userId: number) {
    return this.save(userId, null);
  }

  private async save(id: number, avatarUrl: string | null) {
    const old = await this.prisma.user.findUniqueOrThrow({ where: { id }, select: { avatarUrl: true } });
    const user = await this.prisma.user.update({ where: { id }, data: { avatarUrl } });
    // Foto lama dihapus setelah profil tersimpan, supaya profil tidak pernah menunjuk foto yang sudah hilang
    await this.uploads.removeAvatar(old.avatarUrl);
    return toUserView(user);
  }
}

@ApiTags('Auth')
@ApiBearerAuth()
@Controller('auth/me/avatar')
export class AvatarController {
  constructor(private readonly avatar: AvatarService) {}

  @Post()
  @AcceptFile('avatar')
  @ApiOperation({ summary: 'Ganti foto profil sendiri (JPG/PNG, maksimal 2 MB)' })
  replace(@CurrentUser() user: AuthUser, @UploadedFile() file?: UploadedFileData) {
    return this.avatar.replace(user.id, file);
  }

  @Delete()
  @ApiOperation({ summary: 'Hapus foto profil sendiri' })
  remove(@CurrentUser() user: AuthUser) {
    return this.avatar.remove(user.id);
  }
}
