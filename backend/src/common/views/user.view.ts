import type { Shift, User } from '../../generated/prisma/client';

export const SHIFT_TIME: Record<Shift, string> = {
  PAGI: '08:00 - 13:00',
  SIANG: '12:00 - 17:00',
};

/** Representasi pengguna yang aman dikirim ke klien (tanpa hash kata sandi). */
export function toUserView(user: User) {
  return {
    id: user.id,
    username: user.username,
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    memberCode: user.memberCode,
    staffCode: user.staffCode,
    shift: user.shift,
    shiftTime: user.shift ? SHIFT_TIME[user.shift] : null,
    avatarUrl: user.avatarUrl,
    joinedAt: user.createdAt,
  };
}
