-- Aturan data yang tidak bisa ditulis langsung di schema.prisma.
-- Cara pakai: lihat bagian "Constraint tambahan" di backend/README.md
-- (tempel ke migration.sql hasil `prisma migrate dev --create-only --name constraints`).

-- 1) Satu sesi ruangan hanya boleh punya SATU reservasi APPROVED pada tanggal yang sama.
--    (Reservasi PENDING/REJECTED boleh banyak.)
CREATE UNIQUE INDEX "reservations_approved_slot_key"
  ON "reservations" ("roomId", "date", "slotId")
  WHERE "status" = 'APPROVED';

-- 2) Stok dan durasi tidak boleh negatif / nol.
ALTER TABLE "books" ADD CONSTRAINT "books_total_copies_nonneg" CHECK ("totalCopies" >= 0);
ALTER TABLE "loans" ADD CONSTRAINT "loans_duration_positive" CHECK ("durationDays" > 0);
ALTER TABLE "loans" ADD CONSTRAINT "loans_due_after_borrow" CHECK ("dueAt" >= "borrowedAt");
ALTER TABLE "loans" ADD CONSTRAINT "loans_fine_nonneg" CHECK ("fineAmount" >= 0);

-- 3) Kapasitas ruangan dan jumlah orang masuk akal.
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_capacity_valid" CHECK ("capacityMin" >= 1 AND "capacityMax" >= "capacityMin");
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_people_positive" CHECK ("people" >= 1);
