import { ConflictException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService, MEMBER_CODE_PREFIX } from './auth.service';
import { RegisterDto } from './dto/register.dto';

const dto: RegisterDto = { name: 'Kane Fukukitaru', username: 'Kane', email: 'Kane@Email.com', password: 'rahasia123' };

function makeService() {
  const prisma = {
    user: {
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockImplementation(({ data }) =>
        Promise.resolve({ id: 7, isActive: true, avatarUrl: null, staffCode: null, shift: null, createdAt: new Date('2027-01-01'), ...data }),
      ),
      update: jest.fn().mockImplementation(({ where, data }) =>
        Promise.resolve({ id: where.id, username: 'kane', name: 'Kane', email: 'kane@email.com', role: 'MEMBER', shift: null, ...data }),
      ),
    },
  };
  const jwt = { signAsync: jest.fn().mockResolvedValue('token-abc') };
  const service = new AuthService(prisma as unknown as PrismaService, jwt as unknown as JwtService);
  return { prisma, jwt, service };
}

/** findFirst dipanggil: username, email, (memberCode terakhir). Atur jawaban per pemanggilan berdasarkan isi where. */
function mockFindFirst(prisma: ReturnType<typeof makeService>['prisma'], opts: { username?: boolean; email?: boolean; lastCode?: string | null }) {
  prisma.user.findFirst.mockImplementation(({ where }: { where: Record<string, unknown> }) => {
    if ('username' in where) return Promise.resolve(opts.username ? { id: 1 } : null);
    if ('email' in where) return Promise.resolve(opts.email ? { id: 2 } : null);
    if ('memberCode' in where) return Promise.resolve(opts.lastCode ? { memberCode: opts.lastCode } : null);
    return Promise.resolve(null);
  });
}

describe('AuthService.register', () => {
  it('membuat anggota MEMBER, hash password, email huruf kecil, dan langsung mengembalikan token', async () => {
    const { prisma, service } = makeService();
    const res = await service.register(dto);

    const data = prisma.user.create.mock.calls[0][0].data;
    expect(data.role).toBe('MEMBER');
    expect(data.email).toBe('kane@email.com');
    expect(data.passwordHash).not.toBe(dto.password);
    expect(await bcrypt.compare(dto.password, data.passwordHash)).toBe(true);
    expect(res.accessToken).toBe('token-abc');
    expect(res.user.role).toBe('MEMBER');
    expect(res.user).not.toHaveProperty('passwordHash');
  });

  it('memberCode pertama: awalan + 00001 (12 digit)', async () => {
    const { prisma, service } = makeService();
    mockFindFirst(prisma, { lastCode: null });
    const res = await service.register(dto);
    expect(res.user.memberCode).toBe(`${MEMBER_CODE_PREFIX}00001`);
    expect(res.user.memberCode).toMatch(/^\d{12}$/);
  });

  it('memberCode berikutnya = terbesar + 1', async () => {
    const { prisma, service } = makeService();
    mockFindFirst(prisma, { lastCode: '103022400147' });
    const res = await service.register(dto);
    expect(res.user.memberCode).toBe('103022400148');
  });

  it('409 jika username sudah dipakai', async () => {
    const { prisma, service } = makeService();
    mockFindFirst(prisma, { username: true });
    await expect(service.register(dto)).rejects.toThrow(new ConflictException('Username sudah dipakai.'));
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('409 jika email sudah terdaftar', async () => {
    const { prisma, service } = makeService();
    mockFindFirst(prisma, { email: true });
    await expect(service.register(dto)).rejects.toThrow(new ConflictException('Email sudah terdaftar.'));
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('mengulang dengan nomor baru bila bentrok unik (balapan nomor anggota)', async () => {
    const { prisma, service } = makeService();
    let codeCalls = 0;
    prisma.user.findFirst.mockImplementation(({ where }: { where: Record<string, unknown> }) => {
      if ('memberCode' in where) {
        codeCalls++;
        return Promise.resolve({ memberCode: codeCalls === 1 ? '103022400010' : '103022400011' });
      }
      return Promise.resolve(null);
    });
    const conflict = new Prisma.PrismaClientKnownRequestError('Unique constraint failed', { code: 'P2002', clientVersion: 'test' });
    prisma.user.create.mockRejectedValueOnce(conflict);

    const res = await service.register(dto);
    expect(prisma.user.create).toHaveBeenCalledTimes(2);
    expect(res.user.memberCode).toBe('103022400012');
  });

  it('melempar ulang galat non-unik', async () => {
    const { prisma, service } = makeService();
    prisma.user.create.mockRejectedValueOnce(new Error('db mati'));
    await expect(service.register(dto)).rejects.toThrow('db mati');
  });
});

describe('AuthService.updateProfile', () => {
  const auth = { id: 7, username: 'kane', name: 'Kane', email: 'kane@email.com', role: 'MEMBER' } as const;

  it('mengganti username setelah memastikan tidak dipakai akun lain (abaikan huruf besar/kecil)', async () => {
    const { prisma, service } = makeService();
    const res = await service.updateProfile(auth, { username: 'Dapa' });
    expect(prisma.user.findFirst).toHaveBeenCalledWith({
      where: { username: { equals: 'Dapa', mode: 'insensitive' }, NOT: { id: 7 } },
    });
    expect(prisma.user.update).toHaveBeenCalledWith({ where: { id: 7 }, data: { username: 'Dapa' } });
    expect(res.username).toBe('Dapa');
  });

  it('409 jika username sudah dipakai, tanpa mengubah apa pun', async () => {
    const { prisma, service } = makeService();
    mockFindFirst(prisma, { username: true });
    await expect(service.updateProfile(auth, { username: 'dapa', name: 'dapa' })).rejects.toThrow(
      new ConflictException('Username sudah dipakai.'),
    );
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('username tidak disentuh bila tidak dikirim', async () => {
    const { prisma, service } = makeService();
    await service.updateProfile(auth, { email: 'Baru@Email.com' });
    expect(prisma.user.update).toHaveBeenCalledWith({ where: { id: 7 }, data: { email: 'baru@email.com' } });
  });
});
