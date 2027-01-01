import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { BookReservationsService } from './book-reservations.service';
import { CreateBookReservationDto } from './dto/book-reservation.dto';

@ApiTags('Book Reservations')
@ApiBearerAuth()
@Roles('MEMBER')
@Controller('book-reservations')
export class BookReservationsController {
  constructor(private readonly reservations: BookReservationsService) {}

  @Get('mine')
  @ApiOperation({ summary: 'Antrean reservasi buku saya' })
  mine(@CurrentUser() user: AuthUser) {
    return this.reservations.mine(user.id);
  }

  @Post()
  @ApiOperation({ summary: 'Reservasi buku saat stok habis' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateBookReservationDto) {
    return this.reservations.create(user.id, dto.bookId);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Batalkan reservasi buku sendiri' })
  cancel(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.reservations.cancel(user.id, id);
  }
}
