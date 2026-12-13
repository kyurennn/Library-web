import { Transform } from 'class-transformer';

/** Membuang tag HTML & karakter kontrol lalu memangkas spasi. Mencegah XSS tersimpan di database. */
export function sanitizeText(value: string): string {
  return value
    .replace(/<[^>]*>/g, '')
    .replace(/[<>]/g, '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
}

export const Sanitize = () => Transform(({ value }) => (typeof value === 'string' ? sanitizeText(value) : value));
