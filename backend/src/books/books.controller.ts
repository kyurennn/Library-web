import { Body, Controller, Delete, Get, Header, StreamableFile, HttpCode, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiOkResponse, ApiProduces, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { BooksService } from './books.service';
import { BookQueryDto, CreateBookDto, UpdateBookDto } from './dto/book.dto';

@ApiTags('Books')
@ApiBearerAuth()
@Controller('books')
export class BooksController {
  constructor(private readonly books: BooksService) {}

  @Get()
  @ApiOperation({ summary: 'Daftar buku (cari, filter, urutkan, halaman)' })
  findAll(@Query() query: BookQueryDto, @CurrentUser() user: AuthUser) {
    return this.books.findAll(query, user);
  }

  @Get(':id/ebook')
  @ApiOperation({ summary: 'Baca PDF katalog tanpa meminjam buku fisik' })
  @ApiProduces('application/pdf')
  @ApiOkResponse({ schema: { type: 'string', format: 'binary' } })
  @Header('Cache-Control', 'private, no-store')
  async ebook(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
    const file = await this.books.ebook(id, user);
    return new StreamableFile(file, { type: 'application/pdf', disposition: 'inline' });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detail satu buku' })
  findOne(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.books.findOne(id, user);
  }

  @Roles('ADMIN')
  @Post()
  @ApiOperation({ summary: 'Tambah buku (admin)' })
  create(@Body() dto: CreateBookDto) {
    return this.books.create(dto);
  }

  @Roles('ADMIN')
  @Patch(':id')
  @ApiOperation({ summary: 'Ubah buku (admin)' })
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateBookDto) {
    return this.books.update(id, dto);
  }

  @Roles('ADMIN')
  @HttpCode(204)
  @Delete(':id')
  @ApiOperation({ summary: 'Hapus buku tanpa riwayat pinjam (admin)' })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.books.remove(id);
  }
}
