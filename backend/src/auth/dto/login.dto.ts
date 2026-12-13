import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { Role } from '../../generated/prisma/client';
import { Sanitize } from '../../common/utils/sanitize';

export class LoginDto {
  @ApiProperty({ example: 'wisadel', description: 'Username (huruf besar/kecil diabaikan).' })
  @Sanitize()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  username: string;

  @ApiProperty({ example: 'staff123' })
  @IsString()
  @MinLength(1)
  @MaxLength(72)
  password: string;

  @ApiPropertyOptional({ enum: Role, description: 'Opsional: bila diisi harus sama dengan peran akun.' })
  @IsOptional()
  @IsEnum(Role)
  role?: Role;
}
