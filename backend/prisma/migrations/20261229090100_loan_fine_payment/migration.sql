-- Pinjaman lama tetap valid. Hanya denda final yang dapat dilunasi.
CREATE TYPE "FinePaymentMethod" AS ENUM ('QRIS', 'VA', 'LOKET');

ALTER TABLE "loans"
  ADD COLUMN "finePaidAt" TIMESTAMP(3),
  ADD COLUMN "finePaymentMethod" "FinePaymentMethod",
  ADD CONSTRAINT "loans_fine_payment_check" CHECK (
    ("finePaidAt" IS NULL AND "finePaymentMethod" IS NULL)
    OR ("finePaidAt" IS NOT NULL AND "finePaymentMethod" IS NOT NULL
        AND "status" = 'RETURNED' AND "returnedAt" IS NOT NULL AND "fineAmount" > 0)
  );
