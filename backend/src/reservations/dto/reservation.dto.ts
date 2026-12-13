import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, Max, Min, MinLength } from 'class-validator';
import { ReservationStatus } from '../../generated/prisma/client';
import { IsDateOnly } from '../../common/utils/is-date-only';
import { Sanitize } from '../../common/utils/sanitize';

export class CreateReservationDto {
  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  @Max(2147483647)
  roomId: number;

  @ApiProperty({ example: 2 })
  @IsInt()
  @Min(1)
  @Max(2147483647)
  slotId: number;

  @ApiProperty({ example: '2027-01-15', description: 'Format YYYY-MM-DD.' })
  @IsDateOnly()
  date: string;

  @ApiProperty({ example: 6 })
  @IsInt()
  @Min(1)
  people: number;

  @ApiProperty({ example: 'Diskusi kelompok tugas akhir' })
  @Sanitize()
  @IsString()
  @MinLength(1, { message: 'Tujuan reservasi wajib diisi.' })
  purpose: string;

  @ApiPropertyOptional({ example: 'Membutuhkan proyektor' })
  @IsOptional()
  @Sanitize()
  @IsString()
  note?: string;
}

export class ReservationQueryDto {
  @ApiPropertyOptional({ enum: ReservationStatus })
  @IsOptional()
  @IsEnum(ReservationStatus)
  status?: ReservationStatus;

  @ApiPropertyOptional({ example: '2027-01-15' })
  @IsOptional()
  @IsDateOnly()
  date?: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2147483647)
  roomId?: number;
}
