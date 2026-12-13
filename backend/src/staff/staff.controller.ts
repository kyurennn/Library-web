import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import {
  CreateStaffDto,
  StaffQueryDto,
  UpdateStaffDto,
  UpdateStaffStatusDto,
} from './dto/staff.dto';
import { StaffService } from './staff.service';

@ApiTags('Staff')
@ApiBearerAuth()
@Roles('ADMIN')
@Controller('staff')
export class StaffController {
  constructor(private readonly staff: StaffService) {}

  @Get()
  @ApiOperation({ summary: 'Daftar staf & statistik ringkasan (admin)' })
  findAll(@Query() query: StaffQueryDto) {
    return this.staff.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detail satu staf (admin)' })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.staff.findOne(id);
  }

  @Post()
  @ApiOperation({ summary: 'Tambah staf/admin baru (admin)' })
  create(@Body() dto: CreateStaffDto) {
    return this.staff.create(dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Ubah data staf/admin (admin)' })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateStaffDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.staff.update(id, dto, actor);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Aktifkan atau nonaktifkan akun staf (admin)' })
  updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateStaffStatusDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.staff.updateStatus(id, dto.isActive, actor);
  }

  @HttpCode(204)
  @Delete(':id')
  @ApiOperation({ summary: 'Hapus staf tanpa riwayat transaksi (admin)' })
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthUser) {
    return this.staff.remove(id, actor);
  }
}
