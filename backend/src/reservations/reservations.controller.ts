import { Body, Controller, Delete, HttpCode, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { CreateReservationDto, ReservationQueryDto } from './dto/reservation.dto';
import { ReservationsService } from './reservations.service';

@ApiTags('Reservations')
@ApiBearerAuth()
@Controller('reservations')
export class ReservationsController {
  constructor(private readonly reservations: ReservationsService) {}

  @Get()
  @ApiOperation({ summary: 'Daftar reservasi (anggota hanya melihat milik sendiri)' })
  findAll(@Query() query: ReservationQueryDto, @CurrentUser() user: AuthUser) {
    return this.reservations.findAll(query, user);
  }

  @Roles('MEMBER')
  @Post()
  @ApiOperation({ summary: 'Ajukan reservasi ruangan (anggota)' })
  create(@Body() dto: CreateReservationDto, @CurrentUser() user: AuthUser) {
    return this.reservations.create(dto, user);
  }

  @Roles('MEMBER')
  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Batalkan reservasi sendiri sebelum sesi dimulai' })
  cancel(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.reservations.cancel(id, user);
  }

  @Roles('STAFF')
  @Patch(':id/approve')
  @ApiOperation({ summary: 'Setujui reservasi ruangan (staf)' })
  approve(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.reservations.approve(id, user);
  }

  @Roles('STAFF')
  @Patch(':id/reject')
  @ApiOperation({ summary: 'Tolak reservasi ruangan (staf)' })
  reject(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.reservations.reject(id, user);
  }
}
