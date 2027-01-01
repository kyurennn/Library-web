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
  it('CLOUDINARY_URL boleh kosong, tetapi formatnya harus benar', () => {
    const withUrl = (CLOUDINARY_URL: string) => () => validateEnv({ ...ok, CLOUDINARY_URL });
    expect(withUrl('')).not.toThrow();
    expect(withUrl('cloudinary://kunci:rahasia@awan')).not.toThrow();
    expect(withUrl('https://awan')).toThrow(/CLOUDINARY_URL/);
  });
  it('menolak PORT yang bukan angka', () => {
    expect(() => validateEnv({ ...ok, PORT: 'abc' })).toThrow(/PORT/);
  });
});
