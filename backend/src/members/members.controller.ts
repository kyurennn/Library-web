import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../common/decorators/roles.decorator';
import { MembersService } from './members.service';

@ApiTags('Members')
@ApiBearerAuth()
@Roles('STAFF', 'ADMIN')
@Controller('members')
export class MembersController {
  constructor(private readonly members: MembersService) {}

  @Get()
  @ApiOperation({ summary: 'Menampilkan data member sesuai kebutuhan fitur peminjaman' })
  findAll() {
    return this.members.findAll();
  }
}

