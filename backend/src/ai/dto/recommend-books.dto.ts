import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { Sanitize } from '../../common/utils/sanitize';

export class RecommendBooksDto {
  @ApiProperty({ example: 'novel Indonesia yang menginspirasi tentang mimpi dan persahabatan', minLength: 3, maxLength: 300 })
  @Sanitize()
  @IsString({ message: 'Minat baca harus berupa teks.' })
  @MinLength(3, { message: 'Minat baca minimal 3 karakter.' })
  @MaxLength(300, { message: 'Minat baca maksimal 300 karakter.' })
  preference!: string;
}
