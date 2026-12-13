import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Roles } from '../common/decorators/roles.decorator';
import { DashboardService } from './dashboard.service';

@ApiTags('Dashboard')
@ApiBearerAuth()
@Roles('STAFF', 'ADMIN')
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get()
  @ApiOperation({ summary: 'Ringkasan operasional perpustakaan (staf & admin)' })
  @ApiQuery({
    name: 'refresh',
    required: false,
    description: 'Isi true untuk melewati cache 30 detik dan hitung ulang langsung dari database.',
  })
  getSummary(@Query('refresh') refresh?: string) {
    return this.dashboard.getSummary({ refresh: refresh === 'true' });
  }
}
