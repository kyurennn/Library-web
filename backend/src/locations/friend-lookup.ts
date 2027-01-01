import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/** Id teman yang permintaannya sudah diterima, dari kedua arah pertemanan. */
@Injectable()
export class FriendLookup {
  constructor(private readonly prisma: PrismaService) {}

  async friendIds(userId: number): Promise<Set<number>> {
    const rows = await this.prisma.friendship.findMany({
      where: { status: 'ACCEPTED', OR: [{ requesterId: userId }, { addresseeId: userId }] },
      select: { requesterId: true, addresseeId: true },
    });
    return new Set(rows.map((row) => (row.requesterId === userId ? row.addresseeId : row.requesterId)));
  }
}
