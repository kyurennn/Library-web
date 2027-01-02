import { BadRequestException, ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { Prisma } from '../generated/prisma/client';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { toUserView } from '../common/views/user.view';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { ChangePasswordDto, UpdateProfileDto } from './dto/profile.dto';
import { RegisterDto } from './dto/register.dto';

// Hash tiruan agar waktu respons sama baik username ada maupun tidak (mencegah enumerasi akun).
const DUMMY_HASH = bcrypt.hashSync('tidak-dipakai-sebagai-kata-sandi', 10);
// Nomor anggota 12 digit, mis. 103022400147 = awalan 1030224 + urutan 5 digit.
export const MEMBER_CODE_PREFIX = '1030224';
const MEMBER_CODE_SEQ_LENGTH = 5;
const REGISTER_MAX_ATTEMPTS = 5;
const INVALID_LOGIN = 'Username, kata sandi, atau peran tidak sesuai.';

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService, private readonly jwt: JwtService) {}

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findFirst({ where: { username: { equals: dto.username, mode: 'insensitive' } } });
    const passwordOk = await bcrypt.compare(dto.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !passwordOk || !user.isActive) throw new UnauthorizedException(INVALID_LOGIN);
    if (dto.role && dto.role !== user.role) throw new UnauthorizedException(INVALID_LOGIN);

    const accessToken = await this.jwt.signAsync({ sub: user.id, role: user.role });
    return { accessToken, tokenType: 'Bearer', user: toUserView(user) };
  }

  /** Mendaftarkan anggota baru (role MEMBER) lalu langsung masuk. */
  async register(dto: RegisterDto) {
    const passwordHash = await bcrypt.hash(dto.password, 10);
    const email = dto.email.toLowerCase();

    for (let attempt = 1; attempt <= REGISTER_MAX_ATTEMPTS; attempt++) {
      await this.assertIdentityAvailable(dto.username, email);
      const memberCode = await this.nextMemberCode();
      try {
        const user = await this.prisma.user.create({
          data: { username: dto.username, email, passwordHash, name: dto.name, role: 'MEMBER', memberCode },
        });
        const accessToken = await this.jwt.signAsync({ sub: user.id, role: user.role });
        return { accessToken, tokenType: 'Bearer', user: toUserView(user) };
      } catch (e) {
        // Bentrok unik: bisa karena balapan nomor anggota (ulangi) atau username/email baru saja dipakai (dicek ulang di atas).
        const unique = e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';
        if (!unique || attempt === REGISTER_MAX_ATTEMPTS) throw e;
      }
    }
    throw new ConflictException('Pendaftaran gagal, coba lagi.');
  }

  private async assertIdentityAvailable(username: string, email: string) {
    const [byUsername, byEmail] = await Promise.all([
      this.prisma.user.findFirst({ where: { username: { equals: username, mode: 'insensitive' } }, select: { id: true } }),
      this.prisma.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' } }, select: { id: true } }),
    ]);
    if (byUsername) throw new ConflictException('Username sudah dipakai.');
    if (byEmail) throw new ConflictException('Email sudah terdaftar.');
  }

  /** Nomor anggota berikutnya = nomor terbesar dengan awalan yang sama + 1. */
  private async nextMemberCode(): Promise<string> {
    const last = await this.prisma.user.findFirst({
      where: { memberCode: { startsWith: MEMBER_CODE_PREFIX } },
      orderBy: { memberCode: 'desc' },
      select: { memberCode: true },
    });
    const lastSeq = last?.memberCode ? parseInt(last.memberCode.slice(MEMBER_CODE_PREFIX.length), 10) : 0;
    const next = (Number.isFinite(lastSeq) ? lastSeq : 0) + 1;
    return MEMBER_CODE_PREFIX + String(next).padStart(MEMBER_CODE_SEQ_LENGTH, '0');
  }

  async me(auth: AuthUser) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: auth.id } });
    return toUserView(user);
  }

  async updateProfile(auth: AuthUser, dto: UpdateProfileDto) {
    if (dto.username) {
      const taken = await this.prisma.user.findFirst({ where: { username: { equals: dto.username, mode: 'insensitive' }, NOT: { id: auth.id } } });
      if (taken) throw new ConflictException('Username sudah dipakai.');
    }
    if (dto.email) {
      const taken = await this.prisma.user.findFirst({ where: { email: { equals: dto.email, mode: 'insensitive' }, NOT: { id: auth.id } } });
      if (taken) throw new ConflictException('Email sudah dipakai akun lain.');
    }
    const user = await this.prisma.user.update({
      where: { id: auth.id },
      data: {
        ...(dto.username ? { username: dto.username } : {}),
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.email !== undefined ? { email: dto.email.toLowerCase() } : {}),
      },
    });
    return toUserView(user);
  }

  async changePassword(auth: AuthUser, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: auth.id } });
    if (!(await bcrypt.compare(dto.currentPassword, user.passwordHash))) {
      throw new BadRequestException('Kata sandi saat ini salah.');
    }
    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException('Kata sandi baru harus berbeda dari yang lama.');
    }
    await this.prisma.user.update({ where: { id: auth.id }, data: { passwordHash: await bcrypt.hash(dto.newPassword, 10) } });
    return { message: 'Kata sandi berhasil diubah.' };
  }
}
