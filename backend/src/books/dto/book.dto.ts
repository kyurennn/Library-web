import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsEnum, IsInt, IsObject, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { BookStatus, CoverType } from '../../generated/prisma/client';
import { IsDateOnly } from '../../common/utils/is-date-only';
import { Sanitize } from '../../common/utils/sanitize';

const NEXT_YEAR = new Date().getFullYear() + 1;

export class CreateBookDto {
  @ApiProperty({ example: 'Laskar Pelangi' })
  @Sanitize()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title: string;

  @ApiProperty({ example: 'Andrea Hirata' })
  @Sanitize()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  author: string;

  @ApiPropertyOptional({ example: '978-979-3062-79-2' })
  @IsOptional()
  @Sanitize()
  @Matches(/^[0-9Xx-]{10,20}$/, { message: 'ISBN hanya boleh angka, X, dan tanda minus (10-20 karakter).' })
  isbn?: string;

  @ApiProperty({ example: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  categoryId: number;

  @ApiPropertyOptional({ example: 'Fiksi Indonesia' })
  @IsOptional()
  @Sanitize()
  @IsString()
  @MaxLength(80)
  genre?: string;

  @ApiProperty({ example: 2005 })
  @Type(() => Number)
  @IsInt()
  @Min(1000)
  @Max(NEXT_YEAR)
  publishYear: number;

  @ApiPropertyOptional({ example: '2005-09-26', description: 'Format YYYY-MM-DD.' })
  @IsOptional()
  @IsDateOnly()
  publishedAt?: string;

  @ApiProperty({ example: 'Rak B-12' })
  @Sanitize()
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  shelf: string;

  @ApiPropertyOptional({ example: 'Lantai 2 (Fiksi Indonesia)' })
  @IsOptional()
  @Sanitize()
  @IsString()
  @MaxLength(120)
  locationDetail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Sanitize()
  @IsString()
  @MaxLength(3000)
  synopsis?: string;

  @ApiPropertyOptional({ example: 3, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  totalCopies?: number;

  @ApiPropertyOptional({ enum: BookStatus })
  @IsOptional()
  @IsEnum(BookStatus)
  status?: BookStatus;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  inCatalog?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  featured?: boolean;

  @ApiPropertyOptional({ enum: CoverType })
  @IsOptional()
  @IsEnum(CoverType)
  coverType?: CoverType;

  @ApiPropertyOptional({ description: 'URL dari POST /uploads/pdf. Isi null untuk melepas e-book.', nullable: true, type: String })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  ebookUrl?: string | null;

  @ApiPropertyOptional({ example: 'LP' })
  @IsOptional()
  @Sanitize()
  @IsString()
  @MaxLength(40)
  coverKey?: string;

  @ApiPropertyOptional({ example: 'https://contoh.id/sampul.jpg' })
  @IsOptional()
  @Matches(/^https?:\/\/[^\s]+$/, { message: 'coverUrl harus berupa URL http(s).' })
  @MaxLength(500)
  coverUrl?: string;

  @ApiPropertyOptional({ description: 'Gaya sampul GRAPHIC, mis. { from, to, dark, graphicTitle }' })
  @IsOptional()
  @IsObject()
  coverStyle?: Record<string, unknown>;
}

export class UpdateBookDto extends PartialType(CreateBookDto) {}

export enum BookSort {
  TITLE = 'title',
  NEWEST = 'newest',
  YEAR = 'year',
}

export class BookQueryDto {
  @ApiPropertyOptional({ description: 'Cari judul, penulis, ISBN, atau genre.' })
  @IsOptional()
  @Sanitize()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  categoryId?: number;

  @ApiPropertyOptional({ description: 'true = hanya buku unggulan.' })
  @IsOptional()
  @Matches(/^(true|false)$/)
  featured?: string;

  @ApiPropertyOptional({ description: 'Hanya staf/admin; anggota selalu hanya melihat buku yang tampil di katalog.' })
  @IsOptional()
  @Matches(/^(true|false)$/)
  inCatalog?: string;

  @ApiPropertyOptional({ enum: BookSort, default: BookSort.TITLE })
  @IsOptional()
  @IsEnum(BookSort)
  sort?: BookSort;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 12, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
