import { Body, Controller, Delete, Get, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { MapQueryDto, UpdateLocationDto } from './dto/location.dto';
import { LocationsService } from './locations.service';

// Peta diperbarui tiap beberapa detik dan banyak anggota bisa berbagi satu IP Wi-Fi kampus
const LIVE_LIMIT = { default: { limit: 900, ttl: 60_000 } };

@ApiTags('Locations')
@ApiBearerAuth()
@Roles('MEMBER')
@Controller('locations')
export class LocationsController {
  constructor(private readonly locations: LocationsService) {}

  @Get('zones')
  @ApiOperation({ summary: 'Daftar lantai dan zona Open Library' })
  zones() {
    return this.locations.zones();
  }

  @Throttle(LIVE_LIMIT)
  @Put('me')
  @ApiOperation({ summary: 'Memperbarui posisi sendiri (hanya di dalam radius perpustakaan)' })
  updateMine(@CurrentUser() user: AuthUser, @Body() dto: UpdateLocationDto) {
    return this.locations.updateMine(user, dto);
  }

  @Delete('me')
  @ApiOperation({ summary: 'Menghapus posisi sendiri' })
  removeMine(@CurrentUser() user: AuthUser) {
    return this.locations.removeMine(user);
  }

  @Throttle(LIVE_LIMIT)
  @Get('map')
  @ApiOperation({ summary: 'Anggota yang sedang berbagi lokasi' })
  map(@CurrentUser() user: AuthUser, @Query() query: MapQueryDto) {
    return this.locations.map(user, query);
  }
}
