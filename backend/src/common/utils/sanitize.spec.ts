import { sanitizeText } from './sanitize';

describe('sanitizeText', () => {
  it('membuang tag HTML dan memangkas spasi', () => {
    expect(sanitizeText('  <script>alert(1)</script>Halo <b>dunia</b> ')).toBe('alert(1)Halo dunia');
  });
  it('membuang karakter kontrol tetapi mempertahankan teks biasa', () => {
    expect(sanitizeText('a\u0000b\u0007c')).toBe('abc');
    expect(sanitizeText('Ruang Rapat A-1')).toBe('Ruang Rapat A-1');
  });
  it('membuang tanda < dan > yang tidak berpasangan', () => {
    expect(sanitizeText('a < b')).toBe('a  b');
    expect(sanitizeText('x > y')).toBe('x  y');
  });
});
