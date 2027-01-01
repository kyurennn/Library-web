CREATE TABLE "book_reservations" (
    "id" SERIAL NOT NULL,
    "bookId" INTEGER NOT NULL,
    "memberId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "book_reservations_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "book_reservations_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "books"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "book_reservations_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "book_reservations_memberId_bookId_key" ON "book_reservations"("memberId", "bookId");
CREATE INDEX "book_reservations_bookId_id_idx" ON "book_reservations"("bookId", "id");
