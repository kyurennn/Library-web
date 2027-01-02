import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { addDays, diffDays, todayLocal } from '../common/utils/date.util';
import { PrismaService } from '../prisma/prisma.service';
import { CreateLoanDto, LoanQueryDto, PayFineDto } from './dto/loan.dto';
import { lockBook } from './book-lock';
import { getLoanRules } from './loan-rules';
import { loanInclude, toLoanView } from './loan.view';

const listFormat = new Intl.ListFormat('id', { type: 'disjunction' });

@Injectable()
export class LoansService {
  constructor(private readonly prisma: PrismaService) {}

  rules() {
    return getLoanRules(this.prisma);
  }

  private async listViews(where: Prisma.LoanWhereInput) {
    const [rules, rows] = await Promise.all([
      this.rules(),
      this.prisma.loan.findMany({ where, include: loanInclude, orderBy: [{ borrowedAt: 'desc' }, { id: 'desc' }] }),
    ]);
    return rows.map((row) => toLoanView(row, rules.finePerDay));
  }

  async findAll(query: LoanQueryDto) {
    const where: Prisma.LoanWhereInput = {};
    if (query.status) where.status = query.status;

    return this.listViews(where);
  }

  async findMine(user: AuthUser, query: LoanQueryDto) {
    const where: Prisma.LoanWhereInput = { memberId: user.id };
    if (query.status) where.status = query.status;

    return this.listViews(where);
  }

  async create(dto: CreateLoanDto, user: AuthUser) {
    const rules = await this.rules();
    const durationDays = dto.durationDays ?? rules.defaultDuration;
    if (!rules.durations.includes(durationDays)) {
      throw new BadRequestException(`Lama peminjaman harus ${listFormat.format(rules.durations.map(String))} hari.`);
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
      // Kunci akun sebelum buku agar dua transaksi tidak melampaui kuota.
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${targetMemberId} FOR NO KEY UPDATE`;
      await lockBook(tx, dto.bookId);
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

      // 3. Cek batas maksimal peminjaman aktif per member
      const activeMemberLoans = await tx.loan.count({
        where: { memberId: targetMemberId, status: 'ACTIVE' },
      });
      if (activeMemberLoans >= rules.maxActiveLoans) {
        throw new ConflictException(`Member sudah mencapai batas maksimal ${rules.maxActiveLoans} peminjaman aktif.`);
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
      const availableCopies = book.totalCopies - activeBookLoans;
      if (availableCopies <= 0) {
        throw new ConflictException(`Stok buku "${book.title}" sedang habis.`);
      }

      // Eksemplar yang baru kembali diprioritaskan sesuai urutan antrean.
      const queue = await tx.bookReservation.findMany({
        where: { bookId: dto.bookId },
        orderBy: { id: 'asc' },
        take: availableCopies,
        select: { id: true, memberId: true },
      });
      const own = queue.find((row) => row.memberId === targetMemberId);
      if (!own && queue.length === availableCopies) {
        throw new ConflictException('Eksemplar yang tersedia sudah direservasi anggota lain.');
      }
      if (own) {
        await tx.bookReservation.delete({ where: { id: own.id } });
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

      return toLoanView(created, rules.finePerDay);
    });
  }

  async extend(id: number, user: AuthUser) {
    if (id < 1 || id > 2147483647) throw new BadRequestException('ID peminjaman tidak valid.');
    return this.prisma.$transaction(async (tx) => {
      const where = { id, memberId: user.id };
      const target = await tx.loan.findFirst({ where, select: { bookId: true } });
      if (!target) throw new NotFoundException('Peminjaman tidak ditemukan.');
      await lockBook(tx, target.bookId);
      const loan = await tx.loan.findFirst({ where });
      if (!loan) throw new NotFoundException('Peminjaman tidak ditemukan.');
      if (loan.status !== 'ACTIVE') throw new ConflictException('Buku sudah dikembalikan.');
      if (diffDays(todayLocal(), loan.dueAt) > 0) {
        throw new ConflictException('Pinjaman sudah terlambat.');
      }
      const rules = await getLoanRules(tx);
      if (loan.renewalCount >= rules.maxRenewals) {
        throw new ConflictException('Batas perpanjangan sudah tercapai.');
      }
      const pending = await tx.bookReservation.findFirst({
        where: { bookId: loan.bookId, memberId: { not: user.id } },
        select: { id: true },
      });
      if (pending) {
        throw new ConflictException('Tidak bisa diperpanjang karena ada reservasi anggota lain.');
      }
      const updated = await tx.loan.update({
        where: { id },
        data: { dueAt: addDays(loan.dueAt, rules.renewalDays), renewalCount: { increment: 1 } },
        include: loanInclude,
      });
      return toLoanView(updated, rules.finePerDay);
    });
  }

  /** Anggota mengajukan pembayaran; lunas setelah petugas memanggil confirmFine. */
  async payFine(id: number, dto: PayFineDto, user: AuthUser) {
    if (id < 1 || id > 2147483647) throw new BadRequestException('ID peminjaman tidak valid.');
    return this.prisma.$transaction(async (tx) => {
      const where = { id, memberId: user.id };
      // Nominal berasal dari pengembalian. Satu UPDATE bersyarat mencegah pengajuan ganda.
      const result = await tx.loan.updateMany({
        where: {
          ...where,
          status: 'RETURNED',
          returnedAt: { not: null },
          fineAmount: { gt: 0 },
          finePaidAt: null,
          fineSubmittedAt: null,
        },
        data: { fineSubmittedAt: new Date(), fineSubmittedMethod: dto.method },
      });
      const loan = await tx.loan.findFirst({ where, include: loanInclude });
      if (!loan) throw new NotFoundException('Peminjaman tidak ditemukan.');
      if (result.count === 0) {
        if (loan.finePaidAt) throw new ConflictException('Denda sudah lunas.');
        if (loan.fineSubmittedAt) throw new ConflictException('Pembayaran sudah diajukan dan menunggu konfirmasi petugas.');
        if (loan.status !== 'RETURNED' || !loan.returnedAt) {
          throw new ConflictException('Kembalikan buku sebelum melunasi denda.');
        }
        throw new ConflictException('Tidak ada denda yang perlu dibayar.');
      }
      return toLoanView(loan, (await getLoanRules(tx)).finePerDay);
    });
  }

  async confirmFine(id: number) {
    if (id < 1 || id > 2147483647) throw new BadRequestException('ID peminjaman tidak valid.');
    return this.prisma.$transaction(async (tx) => {
      const target = await tx.loan.findUnique({
        where: { id },
        select: { finePaidAt: true, fineSubmittedAt: true, fineSubmittedMethod: true },
      });
      if (!target) throw new NotFoundException('Peminjaman tidak ditemukan.');
      if (target.finePaidAt) throw new ConflictException('Denda sudah lunas.');
      if (!target.fineSubmittedAt) throw new ConflictException('Anggota belum mengajukan pembayaran denda ini.');

      // finePaidAt: null mencegah dua petugas mengonfirmasi bersamaan
      const result = await tx.loan.updateMany({
        where: { id, finePaidAt: null },
        data: { finePaidAt: new Date(), finePaymentMethod: target.fineSubmittedMethod },
      });
      if (result.count === 0) throw new ConflictException('Denda sudah lunas.');
      const loan = await tx.loan.findUniqueOrThrow({ where: { id }, include: loanInclude });
      return toLoanView(loan, (await getLoanRules(tx)).finePerDay);
    });
  }

  async returnLoan(id: number, user: AuthUser) {
    if (id < 1 || id > 2147483647) {
      throw new BadRequestException('ID peminjaman tidak valid.');
    }

    return this.prisma.$transaction(async (tx) => {
      const target = await tx.loan.findUnique({ where: { id }, select: { bookId: true } });
      if (!target) throw new NotFoundException('Data peminjaman tidak ditemukan.');
      await lockBook(tx, target.bookId);
      const existing = await tx.loan.findUnique({ where: { id } });
      if (!existing) {
        throw new NotFoundException('Data peminjaman tidak ditemukan.');
      }
      // Anggota hanya boleh mengembalikan pinjamannya sendiri; staf/admin boleh semua.
      if (user.role === 'MEMBER' && existing.memberId !== user.id) {
        throw new ForbiddenException('Anda hanya dapat mengembalikan pinjaman milik sendiri.');
      }
      if (existing.status !== 'ACTIVE') {
        throw new ConflictException('Buku sudah dikembalikan sebelumnya.');
      }

      const now = new Date();
      const today = todayLocal(now);
      const lateDays = Math.max(0, diffDays(today, existing.dueAt));
      const { finePerDay } = await getLoanRules(tx);
      const fineAmount = lateDays * finePerDay;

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

      return toLoanView(updated, finePerDay, now);
    });
  }
}
