/** Validasi variabel lingkungan saat start; aplikasi menolak jalan bila konfigurasi penting salah. */
export function validateEnv(config: Record<string, unknown>): Record<string, unknown> {
  const errors: string[] = [];
  if (!config.DATABASE_URL || typeof config.DATABASE_URL !== 'string') errors.push('DATABASE_URL wajib diisi.');
  if (typeof config.JWT_SECRET !== 'string' || config.JWT_SECRET.length < 16) errors.push('JWT_SECRET wajib diisi (minimal 16 karakter).');
  for (const key of ['PORT', 'APP_UTC_OFFSET_HOURS']) {
    const v = config[key];
    if (v !== undefined && v !== '' && !Number.isFinite(Number(v))) errors.push(`${key} harus berupa angka.`);
  }
  if (errors.length) throw new Error(`Konfigurasi .env tidak valid:\n- ${errors.join('\n- ')}`);
  return config;
}
