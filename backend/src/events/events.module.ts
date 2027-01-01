import { Controller, Get, Module, NotFoundException, Param, ParseIntPipe } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('Events')
@ApiBearerAuth()
@Controller('events')
export class EventsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: 'Event & berita untuk beranda' })
  findAll() {
    return this.prisma.event.findMany({ orderBy: [{ isPrimary: 'desc' }, { id: 'asc' }] });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detail satu event atau berita perpustakaan' })
  async findOne(@Param('id', ParseIntPipe) id: number) {
    const event = await this.prisma.event.findUnique({ where: { id } });
    if (!event) throw new NotFoundException('Acara tidak ditemukan.');
    return event;
  }
}

@Module({ controllers: [EventsController] })
export class EventsModule {}
