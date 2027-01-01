import { BadRequestException, Controller, Get, Module, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { parseDateOnly } from '../common/utils/date.util';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('Rooms')
@ApiBearerAuth()
@Controller('rooms')
export class RoomsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('availability')
  @ApiOperation({ summary: 'Daftar ruangan beserta ID sesi terisi pada tanggal tertentu' })
  @ApiQuery({
    name: 'date',
    required: true,
    example: '2027-01-15',
    description: 'Tanggal pengecekan slot terisi (format YYYY-MM-DD)',
  })
  async availability(@Query('date') date?: string) {
    if (typeof date !== 'string' || !date.trim()) {
      throw new BadRequestException('Tanggal wajib diisi. Gunakan YYYY-MM-DD.');
    }
    return this.findAll(date);
  }

  @Get()
  @ApiOperation({ summary: 'Daftar ruangan aktif, sesi waktu, dan ketersediaan slot per tanggal' })
  @ApiQuery({
    name: 'date',
    required: false,
    example: '2027-01-15',
    description: 'Tanggal pengecekan slot terisi (format YYYY-MM-DD)',
  })
  async findAll(@Query('date') dateParam?: string) {
    if (dateParam !== undefined && typeof dateParam !== 'string') {
      throw new BadRequestException('Format tanggal tidak valid. Gunakan YYYY-MM-DD.');
    }
    let parsedDate: Date | null = null;
    if (dateParam !== undefined && dateParam.trim() !== '') {
      parsedDate = parseDateOnly(dateParam.trim());
      if (!parsedDate) {
        throw new BadRequestException('Format tanggal tidak valid. Gunakan YYYY-MM-DD.');
      }
    }

    const [rooms, timeSlots, bookedRows] = await Promise.all([
      this.prisma.room.findMany({ where: { isActive: true }, orderBy: { id: 'asc' } }),
      this.prisma.timeSlot.findMany({ orderBy: { sortOrder: 'asc' } }),
      parsedDate
        ? this.prisma.reservation.findMany({
            where: { date: parsedDate, status: 'APPROVED' },
            select: { roomId: true, slotId: true },
          })
        : Promise.resolve([]),
    ]);

    const bookedByRoom = new Map<number, Set<number>>();
    for (const row of bookedRows) {
      const slots = bookedByRoom.get(row.roomId) ?? new Set<number>();
      slots.add(row.slotId);
      bookedByRoom.set(row.roomId, slots);
    }

    return {
      date: parsedDate ? dateParam!.trim() : null,
      rooms: rooms.map((r) => ({
        id: r.id,
        code: r.code,
        name: r.name,
        type: r.type,
        category: r.category,
        imageUrl: r.imageUrl,
        capacityMin: r.capacityMin,
        capacityMax: r.capacityMax,
        location: r.location,
        facilities: r.facilities,
        bookedSlotIds: [...(bookedByRoom.get(r.id) ?? [])].sort((a, b) => a - b),
      })),
      timeSlots: timeSlots.map((s) => ({
        id: s.id,
        startTime: s.startTime,
        endTime: s.endTime,
        label: `${s.startTime}–${s.endTime}`,
      })),
    };
  }
}

@Module({ controllers: [RoomsController] })
export class RoomsModule {}
