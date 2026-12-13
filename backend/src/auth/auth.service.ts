import { BadRequestException, ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { toUserView } from '../common/views/user.view';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { ChangePasswordDto, UpdateProfileDto } from './dto/profile.dto';

// Hash tiruan agar waktu respons sama baik username ada maupun tidak (mencegah enumerasi akun).
const DUMMY_HASH = bcrypt.hashSync('tidak-dipakai-sebagai-kata-sandi', 10);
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

  async me(auth: AuthUser) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: auth.id } });
    return toUserView(user);
  }

  async updateProfile(auth: AuthUser, dto: UpdateProfileDto) {
    if (dto.email) {
      const taken = await this.prisma.user.findFirst({ where: { email: { equals: dto.email, mode: 'insensitive' }, NOT: { id: auth.id } } });
      if (taken) throw new ConflictException('Email sudah dipakai akun lain.');
    }
    const user = await this.prisma.user.update({
      where: { id: auth.id },
      data: { ...(dto.name !== undefined ? { name: dto.name } : {}), ...(dto.email !== undefined ? { email: dto.email.toLowerCase() } : {}) },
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
