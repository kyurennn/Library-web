import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  PayloadTooLargeException,
  UseFilters,
  UseInterceptors,
  applyDecorators,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes } from '@nestjs/swagger';
import type { Response } from 'express';
import type { UploadKind } from './uploads.service';

// 10 MB = batas per file di paket gratis Cloudinary
const MAX_MB: Record<UploadKind, number> = { image: 5, avatar: 2, pdf: 10 };

/** Mengganti pesan bawaan "File too large" dengan batas yang jelas. */
@Catch(PayloadTooLargeException)
class FileTooLargeFilter implements ExceptionFilter {
  constructor(private readonly maxMb: number) {}

  catch(_error: PayloadTooLargeException, host: ArgumentsHost) {
    host.switchToHttp().getResponse<Response>().status(413).json({
      statusCode: 413,
      message: `Ukuran file maksimal ${this.maxMb} MB.`,
      error: 'Payload Too Large',
    });
  }
}

/** Menerima satu file dari field "file" (multipart). File ditahan di memori, tidak ditulis ke disk. */
export const AcceptFile = (kind: UploadKind) =>
  applyDecorators(
    UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_MB[kind] * 1024 * 1024, files: 1 } })),
    UseFilters(new FileTooLargeFilter(MAX_MB[kind])),
    ApiConsumes('multipart/form-data'),
    ApiBody({ schema: { type: 'object', required: ['file'], properties: { file: { type: 'string', format: 'binary' } } } }),
  );
