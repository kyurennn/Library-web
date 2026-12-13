import type { Prisma } from '../generated/prisma/client';
import { toDateOnly } from '../common/utils/date.util';

export const reservationInclude = {
  requester: { select: { name: true, memberCode: true } },
  room: { select: { name: true } },
  slot: { select: { startTime: true, endTime: true } },
} satisfies Prisma.ReservationInclude;

type ReservationWithDetails = Prisma.ReservationGetPayload<{ include: typeof reservationInclude }>;

export function toReservationView(r: ReservationWithDetails) {
  return {
    id: r.id,
    requesterId: r.requesterId,
    name: r.requester.name,
    memberId: r.requester.memberCode,
    roomId: r.roomId,
    room: r.room.name,
    slotId: r.slotId,
    date: toDateOnly(r.date),
    time: `${r.slot.startTime}–${r.slot.endTime}`,
    people: r.people,
    purpose: r.purpose,
    note: r.note,
    status: r.status,
    submittedAt: r.submittedAt,
    reviewedAt: r.reviewedAt,
    reviewedById: r.reviewedById,
    noShow: r.noShow,
  };
}
