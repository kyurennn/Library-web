import { BadRequestException, Injectable } from '@nestjs/common';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { MapQueryDto, UpdateLocationDto } from './dto/location.dto';
import { FriendLookup } from './friend-lookup';
import { ACTIVE_WINDOW_MS, distanceMeters, nearestZone } from './library-zones';

@Injectable()
export class LocationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly friends: FriendLookup,
  ) {}

  private library() {
    return this.prisma.libraryInfo.findUniqueOrThrow({
      where: { id: 1 },
      select: { name: true, shortAddress: true, latitude: true, longitude: true, radiusMeters: true },
    });
  }

  private zoneList() {
    return this.prisma.libraryZone.findMany({
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      omit: { id: true, sortOrder: true },
    });
  }

  async zones() {
    const [{ shortAddress, ...library }, zones] = await Promise.all([this.library(), this.zoneList()]);
    const floorLabels = [...new Set(zones.map((zone) => zone.floorLabel))];
    return {
      library: { ...library, address: shortAddress },
      floors: floorLabels.map((label) => ({ label, zones: zones.filter((zone) => zone.floorLabel === label) })),
    };
  }

  /** Simpan posisi bila di dalam radius; bila di luar, hapus posisi yang tersimpan. */
  async updateMine(user: AuthUser, dto: UpdateLocationDto) {
    const [library, zones] = await Promise.all([this.library(), this.zoneList()]);
    const manual = zones.find((zone) => zone.name === dto.zone);
    if (dto.zone && !manual) throw new BadRequestException('Zona tidak dikenal.');

    const distance = distanceMeters(dto, library);
    if (distance > library.radiusMeters) {
      await this.prisma.memberLocation.deleteMany({ where: { userId: user.id } });
      return { sharing: false, insideRadius: false, distanceMeters: Math.round(distance) };
    }

    const zone = manual ?? nearestZone(dto, zones);
    // Check-in manual menampilkan pin di zona yang dipilih, bukan di titik GPS
    const data = {
      latitude: manual?.latitude ?? dto.latitude,
      longitude: manual?.longitude ?? dto.longitude,
      zone: zone?.name ?? library.name,
      isAnonymous: dto.isAnonymous ?? false,
      visibility: dto.visibility ?? ('ALL' as const),
      updatedAt: new Date(),
    };
    await this.prisma.memberLocation.upsert({
      where: { userId: user.id },
      create: { userId: user.id, ...data },
      update: data,
    });
    return {
      sharing: true,
      insideRadius: true,
      distanceMeters: Math.round(distance),
      latitude: data.latitude,
      longitude: data.longitude,
      zone: data.zone,
      isAnonymous: data.isAnonymous,
      visibility: data.visibility,
    };
  }

  async removeMine(user: AuthUser) {
    await this.prisma.memberLocation.deleteMany({ where: { userId: user.id } });
    return { sharing: false };
  }

  /** Anggota lain yang aktif <= 5 menit dan berada di dalam radius. */
  async map(user: AuthUser, query: MapQueryDto) {
    const [library, friendIds] = await Promise.all([this.library(), this.friends.friendIds(user.id)]);
    const rows = await this.prisma.memberLocation.findMany({
      where: {
        userId: { not: user.id },
        updatedAt: { gte: new Date(Date.now() - ACTIVE_WINDOW_MS) },
        user: { isActive: true, role: 'MEMBER' },
      },
      include: { user: { select: { name: true, avatarUrl: true } } },
      orderBy: { updatedAt: 'desc' },
    });

    return rows.flatMap((row) => {
      const isFriend = friendIds.has(row.userId);
      if (!isFriend && (query.filter === 'friends' || row.visibility === 'FRIENDS')) return [];
      if (distanceMeters(row, library) > library.radiusMeters) return [];

      const hidden = !isFriend && row.isAnonymous;
      return [{
        // Identitas anggota anonim tidak boleh ikut terkirim
        userId: hidden ? null : row.userId,
        name: hidden ? 'Anonim' : row.user.name,
        avatarUrl: hidden ? null : row.user.avatarUrl,
        isFriend,
        isAnonymous: hidden,
        latitude: row.latitude,
        longitude: row.longitude,
        zone: row.zone,
        updatedAt: row.updatedAt.toISOString(),
      }];
    });
  }
}
