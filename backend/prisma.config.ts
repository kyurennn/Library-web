import "dotenv/config";
import { defineConfig } from "prisma/config";

/*
 * Konfigurasi Prisma CLI (migrate, studio, seed).
 * Neon: untuk migrasi pakai koneksi LANGSUNG (DIRECT_URL, tanpa "-pooler"),
 * sedangkan aplikasi memakai koneksi pooled (DATABASE_URL).
 */
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: process.env.DIRECT_URL || process.env.DATABASE_URL || "",
  },
});
