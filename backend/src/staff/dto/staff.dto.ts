import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { Shift } from '../../generated/prisma/client';
import { Sanitize } from '../../common/utils/sanitize';

export const STAFF_ROLES = ['STAFF', 'ADMIN'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export class CreateStaffDto {
  @ApiProperty({ example: 'Raka Mahendra' })
  @Sanitize()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name: string;

  @ApiProperty({ example: 'raka@perpus.example' })
  @Sanitize()
  @IsEmail({}, { message: 'Format email tidak valid.' })
  @MaxLength(120)
  email: string;

  @ApiPropertyOptional({
    example: 'raka.mahendra',
    description: 'Opsional; jika kosong dibuat otomatis dari nama.',
  })
  @IsOptional()
  @Sanitize()
  @IsString()
  @MinLength(3)
  @MaxLength(50)
  username?: string;

  @ApiPropertyOptional({
    example: 'Password123!',
    description: 'Opsional; jika kosong memakai kata sandi bawaan server (maks 72 karakter untuk bcrypt).',
  })
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password?: string;

  @ApiProperty({ example: 'STF-07', description: 'Kode pegawai/admin (tanda # di depan opsional).' })
  @Sanitize()
  @IsString()
  @MinLength(2)
  @MaxLength(20)
  staffCode: string;

  @ApiProperty({ enum: STAFF_ROLES, example: 'STAFF' })
  @IsIn(STAFF_ROLES, { message: 'Peran harus STAFF atau ADMIN.' })
  role: StaffRole;

  @ApiProperty({ enum: Shift, example: Shift.PAGI })
  @IsEnum(Shift, { message: 'Shift harus PAGI atau SIANG.' })
  shift: Shift;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateStaffDto extends PartialType(CreateStaffDto) {}

export class UpdateStaffStatusDto {
  @ApiProperty({ example: false })
  @IsBoolean()
  isActive: boolean;
}

export class StaffQueryDto {
  @ApiPropertyOptional({ enum: STAFF_ROLES, description: 'Filter peran (STAFF atau ADMIN).' })
  @IsOptional()
  @IsIn(STAFF_ROLES)
  role?: StaffRole;

  @ApiPropertyOptional({ description: 'Filter status aktif: true atau false.' })
  @IsOptional()
  @Matches(/^(true|false)$/)
  isActive?: string;

  @ApiPropertyOptional({ description: 'Cari nama, email, username, atau kode staf.' })
  @IsOptional()
  @Sanitize()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
