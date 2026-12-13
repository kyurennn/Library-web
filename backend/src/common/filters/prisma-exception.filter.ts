import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus } from '@nestjs/common';
import type { Response } from 'express';
import { Prisma } from '../../generated/prisma/client';

const MAP: Record<string, { status: number; message: string }> = {
  P2002: { status: HttpStatus.CONFLICT, message: 'Data dengan nilai tersebut sudah ada.' },
  P2003: { status: HttpStatus.CONFLICT, message: 'Data masih terkait dengan data lain.' },
  P2025: { status: HttpStatus.NOT_FOUND, message: 'Data tidak ditemukan.' },
  P2000: { status: HttpStatus.BAD_REQUEST, message: 'Nilai terlalu panjang untuk kolom tersebut.' },
};

/** Mengubah error Prisma yang dikenal menjadi respons HTTP yang tepat (bukan 500 mentah). */
@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaExceptionFilter implements ExceptionFilter {
  catch(exception: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    const mapped = MAP[exception.code] ?? { status: HttpStatus.INTERNAL_SERVER_ERROR, message: 'Terjadi kesalahan pada server.' };
    res.status(mapped.status).json({ statusCode: mapped.status, message: mapped.message, error: HttpStatus[mapped.status] });
  }
}
