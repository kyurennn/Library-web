import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Reservation } from '../generated/prisma/client';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { parseDateOnly, todayLocal } from '../common/utils/date.util';
import { PrismaService } from '../prisma/prisma.service';
import { CreateReservationDto, ReservationQueryDto } from './dto/reservation.dto';
import { reservationInclude, toReservationView } from './reservation.view';

const SLOT_CONFLICT = 'Ruangan sudah dipesan pada tanggal dan sesi tersebut.';
type RequestDetails = Pick<Reservation, 'roomId' | 'slotId' | 'date' | 'people'>;

@Injectable()
export class ReservationsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: ReservationQueryDto, user: AuthUser) {
    const where: Prisma.ReservationWhereInput = {};
    if (user.role === 'MEMBER') where.requesterId = user.id;
    if (query.status) where.status = query.status;
    if (query.roomId) where.roomId = query.roomId;
    if (query.date) where.date = this.parseDate(query.date);
    const rows = await this.prisma.reservation.findMany({
      where,
      include: reservationInclude,
      orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
    });
    return rows.map(toReservationView);
  }

  async create(dto: CreateReservationDto, user: AuthUser) {
    const { roomId, slotId, people, purpose, note } = dto;
    const details = { roomId, slotId, people, date: this.parseDate(dto.date) };
    return this.transaction(async (tx) => {
      await this.assertAvailable(tx, details);
      const row = await tx.reservation.create({
        data: { ...details, purpose, note, requesterId: user.id, status: 'PENDING' },
        include: reservationInclude,
      });
      return toReservationView(row);
    });
  }

  async cancel(id: number, user: AuthUser): Promise<void> {
    if (id < 1 || id > 2147483647) throw new BadRequestException('ID reservasi tidak valid.');
    const requesterId = user.id;
    await this.transaction(async tx => {
      const current = await tx.reservation.findUnique({
        where: { id, requesterId },
        select: { date: true, status: true, slot: { select: { startTime: true } } },
      });
      if (!current) throw new NotFoundException('Reservasi tidak ditemukan.');
      if (current.status !== 'PENDING' && current.status !== 'APPROVED') {
        throw new ConflictException('Reservasi ini tidak bisa dibatalkan.');
      }
      this.assertNotStarted(current.date, current.slot.startTime);
      const result = await tx.reservation.deleteMany({ where: { id, requesterId, status: current.status } });
      if (!result.count) throw new ConflictException('Reservasi telah berubah. Muat ulang riwayat.');
    });
  }

  private assertNotStarted(date: Date, startTime: string) {
    const now = new Date();
    if (date < todayLocal(now)) throw new BadRequestException('Tanggal reservasi sudah lewat.');
    const [hours, minutes] = startTime.split(':').map(Number);
    // Geser jam mulai sesi ke tengah malam agar perbandingan tetap memakai zona waktu todayLocal.
    const shifted = new Date(now.getTime() - (hours * 60 + minutes) * 60_000);
    if (todayLocal(shifted) >= date) throw new BadRequestException('Sesi sudah dimulai atau berakhir.');
  }

  approve(id: number, user: AuthUser) {
    return this.review(id, user, 'APPROVED');
  }

  reject(id: number, user: AuthUser) {
    return this.review(id, user, 'REJECTED');
  }

  private async review(id: number, user: AuthUser, status: 'APPROVED' | 'REJECTED') {
    if (id < 1 || id > 2147483647) throw new BadRequestException('ID reservasi tidak valid.');
    return this.transaction(async (tx) => {
      const existing = await tx.reservation.findUnique({ where: { id } });
      if (!existing) throw new NotFoundException('Reservasi tidak ditemukan.');
      if (existing.status !== 'PENDING') throw new ConflictException('Reservasi sudah diproses.');
      if (status === 'APPROVED') await this.assertAvailable(tx, existing);

      const row = await tx.reservation.update({
        where: { id, status: 'PENDING' },
        data: { status, reviewedById: user.id, reviewedAt: new Date() },
        include: reservationInclude,
      });
      return toReservationView(row);
    });
  }

  private parseDate(text: string) {
    const date = parseDateOnly(text);
    if (!date) throw new BadRequestException('Tanggal reservasi tidak valid.');
    return date;
  }

  private async assertAvailable(tx: Prisma.TransactionClient, { roomId, slotId, date, people }: RequestDetails) {
    const room = await tx.room.findUnique({ where: { id: roomId } });
    if (!room) throw new NotFoundException('Ruangan tidak ditemukan.');
    if (!room.isActive) throw new BadRequestException('Ruangan tidak aktif.');
    if (people < room.capacityMin || people > room.capacityMax) {
      throw new BadRequestException(`Jumlah peserta harus antara ${room.capacityMin} dan ${room.capacityMax} orang.`);
    }

    const slot = await tx.timeSlot.findUnique({ where: { id: slotId } });
    if (!slot) throw new NotFoundException('Sesi tidak ditemukan.');
    this.assertNotStarted(date, slot.startTime);

    const conflict = await tx.reservation.findFirst({
      where: { roomId, date, slotId, status: 'APPROVED' },
      select: { id: true },
    });
    if (conflict) throw new ConflictException(SLOT_CONFLICT);
  }

  private async transaction<T>(run: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.prisma.$transaction(run, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      } catch (error) {
        const code = error instanceof Prisma.PrismaClientKnownRequestError ? error.code : undefined;
        if (code === 'P2002') throw new ConflictException(SLOT_CONFLICT);
        // Saat COMMIT, adapter pg bisa meneruskan konflik langsung tanpa kode P2034.
        const cause = error instanceof Error ? error.cause : undefined;
        const writeConflict = cause && typeof cause === 'object' && 'kind' in cause && cause.kind === 'TransactionWriteConflict';
        if (code !== 'P2034' && !writeConflict) throw error;
        // Baca ulang setelah transaksi lain selesai agar bentrok dan perubahan status bisa dibedakan.
        if (attempt >= 3) throw new ConflictException('Reservasi sedang diproses. Silakan coba lagi.');
      }
    }
  }
}
