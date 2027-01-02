import { Controller, Module, Post, UploadedFile } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../common/decorators/roles.decorator';
import { AcceptFile } from './accept-file.decorator';
import { UploadsService } from './uploads.service';
import type { UploadedFileData } from './uploads.service';

@ApiTags('Uploads')
@ApiBearerAuth()
@Roles('ADMIN')
@Controller('uploads')
export class UploadsController {
  constructor(private readonly uploads: UploadsService) {}

  @Post('image')
  @AcceptFile('image')
  @ApiOperation({ summary: 'Unggah foto JPG/PNG/WebP, maksimal 5 MB (admin)' })
  async image(@UploadedFile() file?: UploadedFileData) {
    return { url: await this.uploads.upload(file, 'image') };
  }

  @Post('pdf')
  @AcceptFile('pdf')
  @ApiOperation({ summary: 'Unggah PDF, maksimal 10 MB (admin)' })
  async pdf(@UploadedFile() file?: UploadedFileData) {
    return { url: await this.uploads.upload(file, 'pdf') };
  }
}

/** Dipakai bersama. Modul lain (mis. foto profil di auth/avatar.ts) cukup `imports: [UploadsModule]`, lalu pakai AcceptFile dan UploadsService. */
@Module({
  controllers: [UploadsController],
  providers: [UploadsService],
  exports: [UploadsService],
})
export class UploadsModule {}
