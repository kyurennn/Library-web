import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { Sanitize } from '../../common/utils/sanitize';

export class CreateEventDto {
  @ApiProperty({ example: 'Menulis Cerpen Bersama Penulis Nasional' })
  @Sanitize()
  @IsString()
  @MinLength(1)
  @MaxLength(150)
  title: string;

  @ApiProperty({ example: 'Telaah kritis manuskrip sastra klasik bersama kurator naskah kuno.' })
  @Sanitize()
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  description: string;

  @ApiProperty({ example: 'BEDAH SASTRA' })
  @Sanitize()
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  tag: string;

  @ApiProperty({ example: '24 OKT • 14:00 WIB', description: 'Teks tanggal sesuai tampilan.' })
  @Sanitize()
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  dateLabel: string;

  @ApiPropertyOptional({ example: 'Hybrid' })
  @IsOptional()
  @Sanitize()
  @IsString()
  @MaxLength(30)
  badge?: string | null;

  @ApiPropertyOptional({ example: '18 Kuota Tersisa' })
  @IsOptional()
  @Sanitize()
  @IsString()
  @MaxLength(60)
  meta?: string | null;

  @ApiPropertyOptional({ example: 'Warta Riset' })
  @IsOptional()
  @Sanitize()
  @IsString()
  @MaxLength(60)
  footerText?: string | null;

  @ApiPropertyOptional({ example: 'https://contoh.id/acara.jpg' })
  @IsOptional()
  @Matches(/^https?:\/\/[^\s]+$/, { message: 'imageUrl harus berupa URL http(s).' })
  @MaxLength(500)
  imageUrl?: string | null;

  @ApiProperty({ example: 'Daftar' })
  @Sanitize()
  @IsString()
  @MinLength(1)
  @MaxLength(30)
  actionLabel: string;

  @ApiProperty({ enum: ['button', 'link'] })
  @IsIn(['button', 'link'], { message: 'actionType harus button atau link.' })
  actionType: string;

  @ApiProperty({ description: 'true = acara utama, tampil paling atas.' })
  @IsBoolean()
  isPrimary: boolean;
}

// skipNullProperties: false -> kolom wajib tidak boleh dikirim null saat mengubah
export class UpdateEventDto extends PartialType(CreateEventDto, { skipNullProperties: false }) {}
