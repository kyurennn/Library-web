import { Type } from 'class-transformer';
import { IsEnum, IsIn, IsInt, IsOptional, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { FinePaymentMethod, LoanStatus } from '../../generated/prisma/client';

export class CreateLoanDto {
  @ApiProperty({ example: 1, description: 'ID buku yang akan dipinjam' })
  @Type(() => Number)
  @IsInt({ message: 'bookId harus berupa angka.' })
  @Min(1, { message: 'bookId tidak valid.' })
  bookId!: number;

  @ApiPropertyOptional({
    example: 4,
    description: 'ID member peminjam (wajib diisi oleh STAFF/ADMIN; otomatis dari JWT jika MEMBER)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'memberId harus berupa angka.' })
  @Min(1, { message: 'memberId tidak valid.' })
  memberId?: number;

  @ApiPropertyOptional({
    example: 14,
    enum: [7, 14, 21],
    default: 14,
    description: 'Lama peminjaman dalam hari (7, 14, atau 21 hari)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsIn([7, 14, 21], { message: 'Lama peminjaman harus 7, 14, atau 21 hari.' })
  durationDays?: number;
}

export class LoanQueryDto {
  @ApiPropertyOptional({ enum: LoanStatus, description: 'Filter berdasarkan status peminjaman' })
  @IsOptional()
  @IsEnum(LoanStatus, { message: 'Status harus ACTIVE atau RETURNED.' })
  status?: LoanStatus;
}

export class PayFineDto {
  @ApiProperty({ enum: FinePaymentMethod, example: 'QRIS' })
  @IsEnum(FinePaymentMethod, { message: 'Metode pembayaran harus QRIS, VA, atau LOKET.' })
  method!: FinePaymentMethod;
}
