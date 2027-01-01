import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';

export class CreateBookReservationDto {
  @ApiProperty({ example: 1, description: 'ID buku yang akan direservasi' })
  @Type(() => Number)
  @IsInt({ message: 'bookId harus berupa angka.' })
  @Min(1, { message: 'bookId tidak valid.' })
  @Max(2147483647, { message: 'bookId tidak valid.' })
  bookId!: number;
}
