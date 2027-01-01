import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Module,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../common/decorators/roles.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { CreateEventDto, UpdateEventDto } from './dto/event.dto';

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

  @Roles('ADMIN')
  @Post()
  @ApiOperation({ summary: 'Tambah event atau berita (admin)' })
  create(@Body() dto: CreateEventDto) {
    return this.prisma.event.create({ data: dto });
  }

  // Id yang tidak ada menjadi 404 lewat PrismaExceptionFilter (P2025).
  @Roles('ADMIN')
  @Patch(':id')
  @ApiOperation({ summary: 'Ubah event atau berita (admin)' })
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateEventDto) {
    return this.prisma.event.update({ where: { id }, data: dto });
  }

  @Roles('ADMIN')
  @HttpCode(204)
  @Delete(':id')
  @ApiOperation({ summary: 'Hapus event atau berita (admin)' })
  async remove(@Param('id', ParseIntPipe) id: number) {
    await this.prisma.event.delete({ where: { id } });
  }
}

@Module({ controllers: [EventsController] })
export class EventsModule {}
