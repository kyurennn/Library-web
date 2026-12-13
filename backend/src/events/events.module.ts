import { Controller, Get, Module } from '@nestjs/common';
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
}

@Module({ controllers: [EventsController] })
export class EventsModule {}
