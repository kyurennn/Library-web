import { PrismaService } from '../prisma/prisma.service';
import { FriendLookup } from './friend-lookup';

describe('FriendLookup', () => {
  it('mengambil id teman dari kedua arah, hanya yang sudah diterima', async () => {
    const findMany = jest.fn().mockResolvedValue([
      { requesterId: 1, addresseeId: 2 },
      { requesterId: 3, addresseeId: 1 },
    ]);
    const lookup = new FriendLookup({ friendship: { findMany } } as unknown as PrismaService);

    expect(await lookup.friendIds(1)).toEqual(new Set([2, 3]));
    expect(findMany.mock.calls[0][0].where).toEqual({
      status: 'ACCEPTED',
      OR: [{ requesterId: 1 }, { addresseeId: 1 }],
    });
  });
});
