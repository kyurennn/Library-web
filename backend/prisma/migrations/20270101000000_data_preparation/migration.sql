-- Hanya menambah kolom dan tabel; data lama tidak diubah kecuali rooms.category yang diisi di bawah.

-- Kolom baru
ALTER TABLE "users" ADD COLUMN "lastSeenAt" TIMESTAMP(3);

ALTER TABLE "books" ADD COLUMN "ebookUrl" TEXT;

ALTER TABLE "rooms"
  ADD COLUMN "imageUrl" TEXT,
  ADD COLUMN "category" TEXT;

-- Anggota mengajukan pembayaran denda, petugas yang menandainya lunas (finePaidAt).
ALTER TABLE "loans"
  ADD COLUMN "fineSubmittedAt" TIMESTAMP(3),
  ADD COLUMN "fineSubmittedMethod" "FinePaymentMethod",
  ADD CONSTRAINT "loans_fine_submission_check" CHECK (
    ("fineSubmittedAt" IS NULL AND "fineSubmittedMethod" IS NULL)
    OR ("fineSubmittedAt" IS NOT NULL AND "fineSubmittedMethod" IS NOT NULL
        AND "status" = 'RETURNED' AND "returnedAt" IS NOT NULL AND "fineAmount" > 0)
  );

-- NULL boleh berulang, jadi notifikasi lama tetap valid.
ALTER TABLE "notifications" ADD COLUMN "key" TEXT;
CREATE UNIQUE INDEX "notifications_userId_key_key" ON "notifications"("userId", "key");

-- Tabel baru. library_info dan loan_rules hanya boleh berisi satu baris (id = 1).
CREATE TABLE "library_info" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "name" TEXT NOT NULL,
    "subtitle" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "shortAddress" TEXT NOT NULL,
    "openingHours" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "facilities" TEXT[],
    "about" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "radiusMeters" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "library_info_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "library_info_single_row" CHECK ("id" = 1),
    CONSTRAINT "library_info_radius_positive" CHECK ("radiusMeters" > 0)
);

CREATE TABLE "library_zones" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "floorLabel" TEXT NOT NULL,
    "ambience" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "library_zones_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "library_zones_capacity_positive" CHECK ("capacity" > 0)
);
CREATE UNIQUE INDEX "library_zones_name_key" ON "library_zones"("name");

CREATE TABLE "loan_rules" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "finePerDay" INTEGER NOT NULL,
    "durations" INTEGER[],
    "defaultDuration" INTEGER NOT NULL,
    "maxActiveLoans" INTEGER NOT NULL,
    "maxRenewals" INTEGER NOT NULL,
    "renewalDays" INTEGER NOT NULL,
    "dueSoonDays" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "loan_rules_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "loan_rules_single_row" CHECK ("id" = 1),
    CONSTRAINT "loan_rules_values_valid" CHECK (
      "finePerDay" >= 0 AND "maxActiveLoans" > 0 AND "maxRenewals" >= 0
      AND "renewalDays" > 0 AND "dueSoonDays" >= 0
    ),
    CONSTRAINT "loan_rules_durations_valid" CHECK (
      "durations" IS NOT NULL AND array_position("durations", NULL) IS NULL
      AND 0 < ALL ("durations") AND "defaultDuration" = ANY ("durations")
    )
);

-- Isi awal: sama dengan nilai yang selama ini ditulis di kode.
UPDATE "rooms" SET "category" = CASE "type" WHEN 'PRIVATE' THEN 'Belajar mandiri' ELSE 'Diskusi kelompok' END;

INSERT INTO "library_info" (
  "name", "subtitle", "code", "category", "address", "shortAddress", "openingHours",
  "phone", "email", "facilities", "about", "latitude", "longitude", "radiusMeters"
) VALUES (
  'Open Library Telkom University',
  'Gedung Manterawu Lantai 5',
  '3204122D00000002',
  'Perpustakaan Pusat',
  'Jl. Telekomunikasi No. 1, Terusan Buah Batu, Bandung 40257 Indonesia',
  'Gedung Manterawu Lt. 5, Jl. Telekomunikasi No. 1, Bandung 40257',
  'Senin – Jumat • 08.00 – 19.30 WIB',
  '+62 22 7566 456',
  'library@telkomuniversity.ac.id',
  ARRAY['Ruang Baca', 'Wi-Fi', 'Ruang Diskusi', 'E-Katalog'],
  'Perpustakaan pusat Telkom University di Gedung Manterawu Lantai 5 dengan koleksi cetak, digital, ruang baca, dan ruang diskusi untuk sivitas akademika.',
  -6.97144, 107.63201, 50
);

INSERT INTO "library_zones" ("name", "latitude", "longitude", "floorLabel", "ambience", "capacity", "sortOrder") VALUES
  ('Pusat Layanan Sirkulasi', -6.97156, 107.63192, 'Lantai 5', 'Suasana Ramai · Area Layanan', 3, 1),
  ('Lobi Utama · Lantai 1', -6.97168, 107.63218, 'Lantai 5', 'Suasana Ramah · Diskusi Ringan', 8, 2),
  ('Zona Belajar Mandiri', -6.97144, 107.63172, 'Lantai 5', 'Suasana Sangat Hening · Akustik Redam', 12, 3),
  ('Rak Sastra · Lantai 1', -6.97126, 107.63222, 'Lantai 5', 'Suasana Tenang · Area Koleksi', 10, 4),
  ('Meja B-12 · Lantai 2', -6.97118, 107.63188, 'Lantai 5', 'Suasana Hening · Meja Baca', 4, 5),
  ('Multimedia · Lantai 2', -6.97154, 107.63232, 'Lantai 5', 'Suasana Sedang · Komputer & Audio', 10, 6),
  ('Ruang Diskusi · Lantai 2', -6.97124, 107.63174, 'Lantai 5', 'Diskusi Kelompok', 8, 7);

INSERT INTO "loan_rules" (
  "finePerDay", "durations", "defaultDuration", "maxActiveLoans", "maxRenewals", "renewalDays", "dueSoonDays"
) VALUES (1000, ARRAY[7, 14, 21], 14, 3, 1, 7, 3);
