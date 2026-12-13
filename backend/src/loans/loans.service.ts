import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { addDays, diffDays, todayLocal } from '../common/utils/date.util';
import { PrismaService } from '../prisma/prisma.service';
import { CreateLoanDto, LoanQueryDto } from './dto/loan.dto';
import { FINE_PER_DAY, loanInclude, toLoanView } from './loan.view';

const MAX_ACTIVE_LOANS = 3;
const ALLOWED_DURATIONS = [7, 14, 21];

@Injectable()
export class LoansService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: LoanQueryDto) {
    const where: Prisma.LoanWhereInput = {};
    if (query.status) where.status = query.status;

    const rows = await this.prisma.loan.findMany({
      where,
      include: loanInclude,
      orderBy: [{ borrowedAt: 'desc' }, { id: 'desc' }],
    });

    return rows.map((row) => toLoanView(row));
  }

  async findMine(user: AuthUser, query: LoanQueryDto) {
    const where: Prisma.LoanWhereInput = { memberId: user.id };
    if (query.status) where.status = query.status;

    const rows = await this.prisma.loan.findMany({
      where,
      include: loanInclude,
      orderBy: [{ borrowedAt: 'desc' }, { id: 'desc' }],
    });

    return rows.map((row) => toLoanView(row));
  }

  async create(dto: CreateLoanDto, user: AuthUser) {
    const durationDays = dto.durationDays ?? 14;
    if (!ALLOWED_DURATIONS.includes(durationDays)) {
      throw new BadRequestException('Lama peminjaman harus 7, 14, atau 21 hari.');
    }

    let targetMemberId: number;
    if (user.role === 'MEMBER') {
      if (dto.memberId !== undefined && dto.memberId !== user.id) {
        throw new BadRequestException('Anggota hanya dapat meminjam atas nama sendiri.');
      }
      targetMemberId = user.id;
    } else {
      if (!dto.memberId) {
        throw new BadRequestException('memberId wajib diisi.');
      }
      targetMemberId = dto.memberId;
    }

    return this.prisma.$transaction(async (tx) => {
      // 1. Pastikan member ada, ber-role MEMBER, dan aktif
      const member = await tx.user.findUnique({
        where: { id: targetMemberId },
        select: { id: true, role: true, isActive: true },
      });
      if (!member || member.role !== 'MEMBER') {
        throw new NotFoundException('Member tidak ditemukan.');
      }
      if (!member.isActive) {
        throw new BadRequestException('Akun member sedang tidak aktif.');
      }

      // 2. Pastikan buku ada dan statusnya AVAILABLE
      const book = await tx.book.findUnique({
        where: { id: dto.bookId },
        select: { id: true, title: true, totalCopies: true, status: true },
      });
      if (!book) {
        throw new NotFoundException('Buku tidak ditemukan.');
      }
      if (book.status !== 'AVAILABLE') {
        throw new ConflictException('Buku sedang tidak tersedia untuk dipinjam.');
      }

      // 3. Cek batas maksimal 3 peminjaman aktif per member
      const activeMemberLoans = await tx.loan.count({
        where: { memberId: targetMemberId, status: 'ACTIVE' },
      });
      if (activeMemberLoans >= MAX_ACTIVE_LOANS) {
        throw new ConflictException('Member sudah mencapai batas maksimal 3 peminjaman aktif.');
      }

      // 4. Member tidak boleh meminjam buku yang sama saat masih aktif dipinjam
      const existingSameBook = await tx.loan.findFirst({
        where: { memberId: targetMemberId, bookId: dto.bookId, status: 'ACTIVE' },
        select: { id: true },
      });
      if (existingSameBook) {
        throw new ConflictException('Member masih meminjam buku yang sama.');
      }

      // 5. Pastikan stok buku masih tersedia (totalCopies - pinjaman ACTIVE)
      const activeBookLoans = await tx.loan.count({
        where: { bookId: dto.bookId, status: 'ACTIVE' },
      });
      if (book.totalCopies - activeBookLoans <= 0) {
        throw new ConflictException(`Stok buku "${book.title}" sedang habis.`);
      }

      // 6. Hitung tanggal pinjam & jatuh tempo lalu simpan
      const borrowedAt = todayLocal();
      const dueAt = addDays(borrowedAt, durationDays);

      const created = await tx.loan.create({
        data: {
          bookId: dto.bookId,
          memberId: targetMemberId,
          handledById: user.role === 'MEMBER' ? null : user.id,
          borrowedAt,
          durationDays,
          dueAt,
          fineAmount: 0,
          status: 'ACTIVE',
        },
        include: loanInclude,
      });

      return toLoanView(created);
    });
  }

  async returnLoan(id: number) {
    if (id < 1 || id > 2147483647) {
      throw new BadRequestException('ID peminjaman tidak valid.');
    }

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.loan.findUnique({ where: { id } });
      if (!existing) {
        throw new NotFoundException('Data peminjaman tidak ditemukan.');
      }
      if (existing.status !== 'ACTIVE') {
        throw new ConflictException('Buku sudah dikembalikan sebelumnya.');
      }

      const now = new Date();
      const today = todayLocal(now);
      const lateDays = Math.max(0, diffDays(today, existing.dueAt));
      const fineAmount = lateDays * FINE_PER_DAY;

      // Status diubah menjadi RETURNED sehingga stok buku tersedia otomatis bertambah kembali
      const updated = await tx.loan.update({
        where: { id },
        data: {
          status: 'RETURNED',
          returnedAt: now,
          fineAmount,
        },
        include: loanInclude,
      });

      return toLoanView(updated, now);
    });
  }
}

