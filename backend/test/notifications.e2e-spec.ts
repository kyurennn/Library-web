process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? '';
process.env.JWT_SECRET = 'rahasia-uji-minimal-16-karakter';

import { randomUUID } from 'node:crypto';
import { AuthUser } from '../src/common/decorators/current-user.decorator';
import { addDays, toDateOnly, todayLocal } from '../src/common/utils/date.util';
import { NotificationsService } from '../src/notifications/notifications.service';
import { PrismaService } from '../src/prisma/prisma.service';

const describeDb = process.env.TEST_DATABASE_URL ? describe : describe.skip;

describeDb('Notifikasi otomatis (PostgreSQL)', () => {
  const tag = randomUUID().slice(0, 8);
  const today = todayLocal();
  let db: PrismaService;
  let service: NotificationsService;
  let me: AuthUser;
  let otherId: number;
  let categoryId: number;
  let roomId: number;
  let slotId: number;

  const inbox = async () => (await service.findAll(me)).map((n) => ({ ...n, key: n.key ?? '' }));
  const keys = async () => (await inbox()).map((n) => n.key).sort();
  const book = (title: string) =>
    db.book.create({ data: { title, author: 'Uji', shelf: 'A1', publishYear: 2025, totalCopies: 1, categoryId } });
  const loan = async (title: string, daysLeft: number, memberId = me.id) =>
    db.loan.create({
      data: { memberId, bookId: (await book(title)).id, borrowedAt: addDays(today, -20), dueAt: addDays(today, daysLeft) },
    });

  beforeAll(async () => {
    db = new PrismaService();
    await db.$connect();
    service = new NotificationsService(db);
    const [mine, other] = await Promise.all(
      ['saya', 'lain'].map((who) =>
        db.user.create({
          data: { username: who + tag, name: who, email: `${who}${tag}@t.id`, memberCode: who + tag, passwordHash: 'x' },
        }),
      ),
    );
    me = { id: mine.id, username: mine.username, name: mine.name, email: mine.email, role: 'MEMBER' };
    otherId = other.id;
    categoryId = (await db.category.create({ data: { name: 'Uji ' + tag } })).id;
    roomId = (await db.room.create({
      data: { code: 'uji-' + tag, name: 'Ruang Uji', type: 'MEETING', capacityMin: 1, capacityMax: 4 },
    })).id;
    slotId = (await db.timeSlot.create({ data: { startTime: '23:57', endTime: '23:58', sortOrder: 99 } })).id;
  });

  afterEach(async () => {
    const memberId = { in: [me.id, otherId] };
    await db.notification.deleteMany({ where: { userId: memberId } });
    await db.bookReservation.deleteMany({ where: { memberId } });
    await db.loan.deleteMany({ where: { memberId } });
    await db.reservation.deleteMany({ where: { roomId } });
  });

  afterAll(async () => {
    await db.timeSlot.delete({ where: { id: slotId } });
    await db.room.delete({ where: { id: roomId } });
    await db.book.deleteMany({ where: { categoryId } });
    await db.category.delete({ where: { id: categoryId } });
    await db.user.deleteMany({ where: { id: { in: [me.id, otherId] } } });
    await db.$disconnect();
  });

  it('jatuh tempo 3 hari dan terlambat; yang masih lama, sudah kembali, atau milik orang lain tidak ikut', async () => {
    const late = await loan('Terlambat', -1);
    const now = await loan('Hari ini', 0);
    const soon = await loan('Tiga hari', 3);
    await loan('Empat hari', 4);
    await loan('Milik lain', 1, otherId);
    const returned = await loan('Sudah kembali', 1);
    await db.loan.update({ where: { id: returned.id }, data: { status: 'RETURNED', returnedAt: new Date() } });

    expect(await keys()).toEqual(
      [
        `loan-overdue:${late.id}:${toDateOnly(late.dueAt)}`,
        `loan-due:${now.id}:${toDateOnly(now.dueAt)}`,
        `loan-due:${soon.id}:${toDateOnly(soon.dueAt)}`,
      ].sort(),
    );
    const overdue = (await inbox()).find((n) => n.title === 'Terlambat');
    expect(overdue).toMatchObject({ type: 'LOAN_DUE', isRead: false });
    expect(overdue?.message).toMatch(/^Terlambat, batas kembali \d{1,2} \S+ \d{4} • Denda Rp1\.000\/hari$/);
  });

  it('tidak dobel walau diminta bersamaan, status dibaca bertahan, dan perpanjangan diingatkan lagi', async () => {
    const item = await loan('Diperpanjang', 2);
    await Promise.all([inbox(), inbox(), inbox()]);
    expect(await keys()).toHaveLength(1);

    await service.markAllAsRead(me);
    expect((await inbox()).map((n) => n.isRead)).toEqual([true]);

    await db.loan.update({ where: { id: item.id }, data: { dueAt: addDays(today, 3) } });
    expect((await inbox()).map((n) => n.isRead).sort()).toEqual([false, true]);
  });

  it('buku antrean hanya dikabarkan saat gilirannya tiba', async () => {
    const wanted = await book('Antrean');
    const active = await db.loan.create({
      data: { memberId: otherId, bookId: wanted.id, borrowedAt: today, dueAt: addDays(today, 14) },
    });
    const first = await db.bookReservation.create({ data: { memberId: otherId, bookId: wanted.id } });
    const mine = await db.bookReservation.create({ data: { memberId: me.id, bookId: wanted.id } });
    expect(await keys()).toEqual([]);

    await db.loan.update({ where: { id: active.id }, data: { status: 'RETURNED', returnedAt: new Date() } });
    expect(await keys()).toEqual([]); // masih giliran orang lain

    await db.bookReservation.delete({ where: { id: first.id } });
    expect(await inbox()).toMatchObject([{ key: `book-ready:${mine.id}`, type: 'RESERVATION', title: 'Antrean' }]);
  });

  it('reservasi ruangan disetujui/ditolak; yang menunggu atau sudah lewat tidak ikut', async () => {
    const reviewedAt = new Date(Date.now() - 3_600_000);
    const reserve = (status: 'PENDING' | 'APPROVED' | 'REJECTED', days: number) =>
      db.reservation.create({
        data: { roomId, slotId, requesterId: me.id, date: addDays(today, days), people: 2, purpose: 'Uji', status, reviewedAt },
      });
    const approved = await reserve('APPROVED', 1);
    const rejected = await reserve('REJECTED', 2);
    await reserve('PENDING', 3);
    await reserve('APPROVED', -1);

    expect(await keys()).toEqual([`room-approved:${approved.id}`, `room-rejected:${rejected.id}`]);
    const row = (await inbox()).find((n) => n.key.startsWith('room-approved'));
    expect(row).toMatchObject({ title: 'Reservasi Ruang Uji disetujui', createdAt: reviewedAt });
    expect(row?.message).toContain('23:57–23:58');
  });
});
