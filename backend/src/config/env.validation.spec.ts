import { validateEnv } from './env.validation';

describe('validateEnv', () => {
  const ok = { DATABASE_URL: 'postgresql://x', JWT_SECRET: 'x'.repeat(16) };
  it('menerima konfigurasi yang benar', () => {
    expect(validateEnv(ok)).toEqual(ok);
  });
  it('menolak JWT_SECRET pendek atau DATABASE_URL kosong', () => {
    expect(() => validateEnv({ ...ok, JWT_SECRET: 'pendek' })).toThrow(/JWT_SECRET/);
    expect(() => validateEnv({ JWT_SECRET: ok.JWT_SECRET })).toThrow(/DATABASE_URL/);
  });
  it('menolak PORT yang bukan angka', () => {
    expect(() => validateEnv({ ...ok, PORT: 'abc' })).toThrow(/PORT/);
  });
});
