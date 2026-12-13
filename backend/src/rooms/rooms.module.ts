import { Controller, Get, Module } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('Rooms')
@ApiBearerAuth()
@Controller('rooms')
export class RoomsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: 'Daftar ruangan aktif dan sesi waktu' })
  async findAll() {
    const [rooms, timeSlots] = await Promise.all([
      this.prisma.room.findMany({ where: { isActive: true }, orderBy: { id: 'asc' } }),
      this.prisma.timeSlot.findMany({ orderBy: { sortOrder: 'asc' } }),
    ]);
    return {
      rooms: rooms.map((r) => ({
        id: r.id,
        code: r.code,
        name: r.name,
        type: r.type,
        capacityMin: r.capacityMin,
        capacityMax: r.capacityMax,
        location: r.location,
        facilities: r.facilities,
      })),
      timeSlots: timeSlots.map((s) => ({ id: s.id, startTime: s.startTime, endTime: s.endTime, label: `${s.startTime}–${s.endTime}` })),
    };
  }
}

@Module({ controllers: [RoomsController] })
export class RoomsModule {}
