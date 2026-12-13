import { registerDecorator, ValidationOptions } from 'class-validator';
import { parseDateOnly } from './date.util';

/** Validasi string tanggal "YYYY-MM-DD" yang valid secara kalender (menolak 2026-02-31). */
export function IsDateOnly(options?: ValidationOptions) {
  return (target: object, propertyName: string) =>
    registerDecorator({
      name: 'isDateOnly',
      target: target.constructor,
      propertyName,
      options: { message: `${propertyName} harus berformat YYYY-MM-DD dan tanggalnya valid.`, ...options },
      validator: { validate: (value: unknown) => typeof value === 'string' && parseDateOnly(value) !== null },
    });
}
