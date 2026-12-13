/**
 * Utilitas tanggal. Semua "tanggal saja" (tanggal pinjam, jatuh tempo, tanggal reservasi) disimpan
 * sebagai tengah malam UTC dari tanggal kalender lokal, supaya selisih hari selalu bilangan bulat.
 */
export const MS_PER_DAY = 86_400_000;

/** Selisih jam dari UTC untuk menentukan "hari ini" (WIB = 7). Dibaca saat dipanggil agar .env sudah termuat. */
function utcOffsetHours(): number {
  const n = Number(process.env.APP_UTC_OFFSET_HOURS ?? 7);
  return Number.isFinite(n) ? n : 7;
}

/** Tanggal kalender hari ini (zona waktu lokal aplikasi) sebagai tengah malam UTC. */
export function todayLocal(now: Date = new Date()): Date {
  const shifted = new Date(now.getTime() + utcOffsetHours() * 3_600_000);
  return new Date(Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate()));
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * MS_PER_DAY);
}

/** a - b dalam hari (bilangan bulat). */
export function diffDays(a: Date, b: Date): number {
  return Math.round((a.getTime() - b.getTime()) / MS_PER_DAY);
}

/** "YYYY-MM-DD" yang ketat dan valid secara kalender (menolak 2026-02-31). Mengembalikan null bila tidak valid. */
export function parseDateOnly(text: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return date;
}

export function toDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}
