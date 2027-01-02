import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { Sanitize } from '../../common/utils/sanitize';

export class UpdateProfileDto {
  @ApiPropertyOptional({ example: 'kane', description: 'Username unik (huruf besar/kecil diabaikan).' })
  @IsOptional()
  @Sanitize()
  @IsString()
  @MinLength(3)
  @MaxLength(40)
  username?: string;

  @ApiPropertyOptional({ example: 'Kane Fukukitaru' })
  @IsOptional()
  @Sanitize()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name?: string;

  @ApiPropertyOptional({ example: 'kane@email.com' })
  @IsOptional()
  @Sanitize()
  @IsEmail()
  @MaxLength(120)
  email?: string;
}

export class ChangePasswordDto {
  @ApiProperty()
  @IsString()
  @MaxLength(72)
  currentPassword: string;

  @ApiProperty({ description: 'Minimal 8 karakter, maksimal 72.' })
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  newPassword: string;
}
