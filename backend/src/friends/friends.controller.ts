import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { CreateFriendRequestDto, SearchFriendsQueryDto } from './dto/friend.dto';
import { FriendsService } from './friends.service';

@ApiTags('Friends')
@ApiBearerAuth()
@Controller('friends')
export class FriendsController {
  constructor(private readonly friends: FriendsService) {}

  @Get()
  @ApiOperation({ summary: 'Daftar teman yang sudah diterima, lengkap dengan status online dan zonanya' })
  listFriends(@CurrentUser() user: AuthUser) {
    return this.friends.listFriends(user);
  }

  @Get('requests')
  @ApiOperation({ summary: 'Daftar permintaan pertemanan masuk' })
  listRequests(@CurrentUser() user: AuthUser) {
    return this.friends.listRequests(user);
  }

  @Get('search')
  @ApiOperation({ summary: 'Cari anggota untuk ditambahkan sebagai teman' })
  search(@CurrentUser() user: AuthUser, @Query() query: SearchFriendsQueryDto) {
    return this.friends.search(user, query.q);
  }

  @Post('requests')
  @ApiOperation({ summary: 'Kirim permintaan pertemanan' })
  sendRequest(@CurrentUser() user: AuthUser, @Body() dto: CreateFriendRequestDto) {
    return this.friends.sendRequest(user, dto);
  }

  @Patch('requests/:id/accept')
  @ApiOperation({ summary: 'Terima permintaan pertemanan' })
  acceptRequest(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.friends.acceptRequest(user, id);
  }

  @Patch('requests/:id/decline')
  @ApiOperation({ summary: 'Tolak permintaan pertemanan' })
  declineRequest(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.friends.declineRequest(user, id);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Hapus pertemanan' })
  removeFriend(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.friends.removeFriend(user, id);
  }
}
