import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsIn, IsLatitude, IsLongitude, IsNumber, IsOptional, IsString } from 'class-validator';
import { LocationVisibility } from '../../generated/prisma/client';

export class UpdateLocationDto {
  @ApiProperty({ example: -6.97144 })
  @IsNumber({}, { message: 'latitude harus berupa angka.' })
  @IsLatitude({ message: 'latitude tidak valid.' })
  latitude!: number;

  @ApiProperty({ example: 107.63201 })
  @IsNumber({}, { message: 'longitude harus berupa angka.' })
  @IsLongitude({ message: 'longitude tidak valid.' })
  longitude!: number;

  @ApiPropertyOptional({ description: 'Check-in zona manual; kosong = zona terdekat' })
  @IsOptional()
  @IsString({ message: 'Zona tidak dikenal.' })
  zone?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean({ message: 'isAnonymous harus true atau false.' })
  isAnonymous?: boolean;

  @ApiPropertyOptional({ enum: LocationVisibility, default: LocationVisibility.ALL })
  @IsOptional()
  @IsEnum(LocationVisibility, { message: 'visibility harus ALL atau FRIENDS.' })
  visibility?: LocationVisibility;
}

export class MapQueryDto {
  @ApiPropertyOptional({ enum: ['all', 'friends'], default: 'all' })
  @IsOptional()
  @IsIn(['all', 'friends'], { message: 'filter harus all atau friends.' })
  filter?: 'all' | 'friends';
}
