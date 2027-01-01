import { Module } from '@nestjs/common';
import { BookReservationsController } from './book-reservations.controller';
import { BookReservationsService } from './book-reservations.service';

@Module({
  controllers: [BookReservationsController],
  providers: [BookReservationsService],
})
export class BookReservationsModule {}
