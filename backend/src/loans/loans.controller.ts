import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { CreateLoanDto, LoanQueryDto, PayFineDto } from './dto/loan.dto';
import { LoansService } from './loans.service';

@ApiTags('Loans')
@ApiBearerAuth()
@Controller('loans')
export class LoansController {
  constructor(private readonly loans: LoansService) {}

  @Roles('STAFF', 'ADMIN')
  @Get()
  @ApiOperation({ summary: 'Menampilkan seluruh data peminjaman (staf & admin)' })
  findAll(@Query() query: LoanQueryDto) {
    return this.loans.findAll(query);
  }

  @Get('rules')
  @ApiOperation({ summary: 'Aturan yang berlaku untuk peminjaman dan perpanjangan buku' })
  rules() {
    return this.loans.rules();
  }

  @Get('mine')
  @ApiOperation({ summary: 'Menampilkan riwayat peminjaman milik pengguna yang sedang login' })
  findMine(@CurrentUser() user: AuthUser, @Query() query: LoanQueryDto) {
    return this.loans.findMine(user, query);
  }

  @Post()
  @ApiOperation({ summary: 'Membuat peminjaman buku baru' })
  create(@Body() dto: CreateLoanDto, @CurrentUser() user: AuthUser) {
    return this.loans.create(dto, user);
  }

  @Roles('MEMBER')
  @Patch(':id/extend')
  @ApiOperation({ summary: 'Perpanjang pinjaman sendiri sesuai aturan pinjam' })
  extend(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.loans.extend(id, user);
  }

  @Roles('MEMBER')
  @Patch(':id/pay-fine')
  @ApiOperation({ summary: 'Ajukan pembayaran denda sendiri, lalu menunggu konfirmasi petugas' })
  payFine(@Param('id', ParseIntPipe) id: number, @Body() dto: PayFineDto, @CurrentUser() user: AuthUser) {
    return this.loans.payFine(id, dto, user);
  }

  @Roles('STAFF', 'ADMIN')
  @Patch(':id/confirm-fine')
  @ApiOperation({ summary: 'Konfirmasi pembayaran denda yang diajukan anggota (staf & admin)' })
  confirmFine(@Param('id', ParseIntPipe) id: number) {
    return this.loans.confirmFine(id);
  }

  @Patch(':id/return')
  @ApiOperation({
    summary: 'Mengembalikan buku dan menghitung denda keterlambatan (staf/admin: semua pinjaman; anggota: hanya miliknya sendiri)',
  })
  returnLoan(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.loans.returnLoan(id, user);
  }
}
