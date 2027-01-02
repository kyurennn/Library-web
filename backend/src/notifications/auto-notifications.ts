import type { Prisma } from '../generated/prisma/client';
import { bookReservationInclude, toBookReservationView } from '../book-reservations/book-reservation.view';
import { addDays, toDateOnly, todayLocal } from '../common/utils/date.util';
import { getLoanRules } from '../loans/loan-rules';
import type { PrismaService } from '../prisma/prisma.service';

type AutoNotification = Pick<Prisma.NotificationCreateManyInput, 'type' | 'title' | 'message' | 'createdAt'> & { key: string };

const dateLabel = (date: Date) =>
  date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/**
 * Pengingat yang seharusnya sudah diterima anggota saat ini. Pesannya memakai tanggal, bukan "sisa 3 hari",
 * karena tersimpan di database dan tetap harus benar saat dibaca belakangan.
 */
async function currentNotifications(prisma: PrismaService, memberId: number): Promise<AutoNotification[]> {
  const today = todayLocal();
  const rules = await getLoanRules(prisma);
  const [loans, queue, rooms] = await Promise.all([
    prisma.loan.findMany({
      where: { memberId, status: 'ACTIVE', dueAt: { lte: addDays(today, rules.dueSoonDays) } },
      select: { id: true, dueAt: true, book: { select: { title: true } } },
    }),
    prisma.bookReservation.findMany({ where: { memberId, book: { inCatalog: true } }, include: bookReservationInclude }),
    // Keputusan untuk sesi yang tanggalnya sudah lewat tidak perlu dikabarkan lagi
    prisma.reservation.findMany({
      where: { requesterId: memberId, status: { in: ['APPROVED', 'REJECTED'] }, date: { gte: today } },
      select: {
        id: true,
        status: true,
        date: true,
        reviewedAt: true,
        room: { select: { name: true } },
        slot: { select: { startTime: true, endTime: true } },
      },
    }),
  ]);

  return [
    ...loans.map(({ id, dueAt, book }): AutoNotification => {
      const late = dueAt < today;
      return {
        // Tanggalnya ikut di key supaya pinjaman yang diperpanjang diingatkan lagi
        key: `${late ? 'loan-overdue' : 'loan-due'}:${id}:${toDateOnly(dueAt)}`,
        type: 'LOAN_DUE',
        title: book.title,
        message: late
          ? `Terlambat, batas kembali ${dateLabel(dueAt)} • Denda Rp${rules.finePerDay.toLocaleString('id-ID')}/hari`
          : `Batas kembali ${dateLabel(dueAt)}`,
      };
    }),
    ...queue
      .map(toBookReservationView)
      .filter(({ position, book }) => position <= book.availableCopies)
      .map(({ id, book }): AutoNotification => ({
        key: `book-ready:${id}`,
        type: 'RESERVATION',
        title: book.title,
        message: 'Buku antreanmu sudah tersedia untuk dipinjam',
      })),
    ...rooms.map((row): AutoNotification => ({
      key: `room-${row.status.toLowerCase()}:${row.id}`,
      type: 'RESERVATION',
      title: `Reservasi ${row.room.name} ${row.status === 'APPROVED' ? 'disetujui' : 'ditolak'}`,
      message: `${dateLabel(row.date)} • ${row.slot.startTime}–${row.slot.endTime}`,
      createdAt: row.reviewedAt ?? undefined,
    })),
  ];
}

/** Menyimpan pengingat yang belum pernah dibuat. Yang sudah ada (dan status dibacanya) tidak disentuh. */
export async function createAutoNotifications(prisma: PrismaService, memberId: number): Promise<void> {
  const current = await currentNotifications(prisma, memberId);
  if (!current.length) return;
  const existing = await prisma.notification.findMany({
    where: { userId: memberId, key: { in: current.map((item) => item.key) } },
    select: { key: true },
  });
  const keys = new Set(existing.map((row) => row.key));
  const data = current.filter((item) => !keys.has(item.key)).map((item) => ({ ...item, userId: memberId }));
  // skipDuplicates: dua permintaan bersamaan tetap menghasilkan satu notifikasi
  if (data.length) await prisma.notification.createMany({ data, skipDuplicates: true });
}
