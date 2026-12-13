import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { CreateLoanDto, LoanQueryDto } from './dto/loan.dto';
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

  @Roles('STAFF', 'ADMIN')
  @Patch(':id/return')
  @ApiOperation({ summary: 'Mengembalikan buku yang dipinjam dan menghitung denda keterlambatan' })
  returnLoan(@Param('id', ParseIntPipe) id: number) {
    return this.loans.returnLoan(id);
  }
}

