# Backend Athenaeum Digital: Database

Folder ini berisi database untuk Tugas Besar II: **PostgreSQL (Neon) + Prisma ORM**, sesuai spesifikasi.
Saat ini baru lapisan database (skema, seed). REST API (NestJS/Express), JWT, Swagger, dan integrasi LLM dibuat berikutnya di folder ini.

| File | Fungsi |
| --- | --- |
| `prisma/schema.prisma` | Skema: 8 tabel, 7 enum |
| `prisma/seed.ts` | Mengisi database dari `Athenaeum/public/data/*.json` |
| `prisma/constraints.sql` | Aturan tambahan (unique parsial, CHECK) yang tidak bisa ditulis di schema |
| `prisma.config.ts` | Konfigurasi Prisma CLI (migrasi, seed) |
| `.env.example` | Contoh isi `.env` (connection string Neon) |

## ERD

```mermaid
erDiagram
    USER ||--o{ LOAN : "meminjam"
    USER ||--o{ LOAN : "mencatat (staf)"
    USER ||--o{ RESERVATION : "mengajukan"
    USER ||--o{ RESERVATION : "menyetujui/menolak"
    CATEGORY ||--o{ BOOK : "mengelompokkan"
    BOOK ||--o{ LOAN : "dipinjam"
    ROOM ||--o{ RESERVATION : "dipesan"
    TIME_SLOT ||--o{ RESERVATION : "sesi"

    USER { int id PK
           string username UK
           string email UK
           string passwordHash
           enum role "MEMBER STAFF ADMIN"
           string memberCode UK
           string staffCode UK }
    CATEGORY { int id PK
               string name UK }
    BOOK { int id PK
           string title
           string author
           int categoryId FK
           string shelf
           int totalCopies
           enum status }
    LOAN { int id PK
           int bookId FK
           int memberId FK
           int handledById FK
           date borrowedAt
           date dueAt
           date returnedAt
           int fineAmount
           enum status "ACTIVE RETURNED" }
    ROOM { int id PK
           string code UK
           enum type "PRIVATE MEETING"
           int capacityMax }
    TIME_SLOT { int id PK
                string startTime
                string endTime }
    RESERVATION { int id PK
                  int roomId FK
                  int slotId FK
                  int requesterId FK
                  date date
                  enum status "PENDING APPROVED REJECTED" }
    EVENT { int id PK
            string title
            string dateLabel }
```

## Pemetaan dari data dan halaman yang ada

| Tabel | Sumber data JSON | Dipakai halaman |
| --- | --- | --- |
| `users` | `accounts.js`, `staff.json`, `loans.json` (members), pemohon di `reservations.json` | Login, Profil, Staff Manajemen, peminjam |
| `categories`, `books` | `books.json`, `library.json` | Beranda, Katalog, Detail Buku, Book Manager, Edit Buku |
| `loans` | `loans.json` | Pinjaman Buku, Dashboard Staf |
| `rooms`, `time_slots` | `rooms.json`, `reservations.json` | Layanan & Fasilitas, Reservasi Ruang |
| `reservations` | `reservations.json` | Reservasi Ruang (staf, admin), Dashboard |
| `events` | `events.json` | Beranda (Event & News) |
| `library_info`, `library_zones`, `loan_rules` | Diisi oleh migrasi `data_preparation`, bukan seed | Info perpustakaan, zona Live Map, serta aturan dan denda pinjaman. Ubah isinya langsung di tabel (mis. lewat Prisma Studio) |

Hal yang sengaja **dihitung, bukan disimpan**: jumlah eksemplar tersedia (`totalCopies` dikurangi pinjaman `ACTIVE`), status terlambat (`dueAt` lewat dan masih `ACTIVE`), statistik dashboard, dan jumlah reservasi per anggota.

Catatan: seed membaca `reservations.json` dan **melewati 5 baris salinan ganda** (id 9, 10, 11, 12, 13; identik dengan id 7 dan 8). Sebaiknya baris itu dibersihkan dari JSON.

## Menjalankan

Prasyarat: Node.js 20.19+ atau 22.12+, dan database di [Neon](https://neon.tech).

1. Buat project di Neon, lalu salin dua connection string dari tombol **Connect**: yang pooled (host berisi `-pooler`) dan yang langsung.
2. Dari folder ini:

   ```bash
   cp .env.example .env     # isi DATABASE_URL (pooled) dan DIRECT_URL (langsung)
   npm install              # sekaligus menjalankan prisma generate
   npx prisma migrate dev --name init
   npm run db:seed
   npm run prisma:studio    # opsional: lihat isi tabel di browser
   ```

Periksa pemetaan data tanpa database: `npm run db:seed:dry`.

Akun contoh hasil seed (hanya untuk pengembangan):

| Peran | Username | Kata sandi |
| --- | --- | --- |
| Anggota | `Kane Fukukitaru` | `user123` |
| Staf | `wisadel` | `staff123` |
| Admin | `Agnes Tachyon` | `admin123` |

Akun lain memakai `SEED_DEFAULT_PASSWORD` dari `.env`. Kata sandi disimpan sebagai hash bcrypt.

### Constraint tambahan

Setelah migrasi `init`:

```bash
npx prisma migrate dev --create-only --name constraints
```

Tempel isi `prisma/constraints.sql` ke file `migration.sql` yang baru dibuat di `prisma/migrations/`, lalu jalankan `npx prisma migrate dev`. Isinya: satu sesi ruangan hanya boleh punya satu reservasi disetujui per tanggal, serta CHECK untuk stok, durasi, denda, dan kapasitas.

## Upload foto dan PDF

File disimpan di Cloudinary, bukan di disk server, karena disk Render terhapus setiap deploy. Isi `CLOUDINARY_URL` di `.env` dan di environment Render.

- `POST /api/uploads/image`: JPG, PNG, atau WebP, maksimal 5 MB (admin)
- `POST /api/uploads/pdf`: PDF, maksimal 10 MB (admin)

Keduanya menerima field multipart `file` dan membalas `{ "url": "https://..." }`. Untuk modul lain: `imports: [UploadsModule]`, pasang `@AcceptFile('image')`, lalu panggil `UploadsService.upload(file, 'image')`.

Supaya PDF bisa dibuka, aktifkan pengiriman file PDF di pengaturan **Security** Cloudinary. Siapa pun yang punya URL bisa membuka filenya.

## Status pengujian

Sudah diperiksa: skema lolos validasi Prisma, dan `db:seed:dry` memeriksa relasi, keunikan, stok, serta bentrok reservasi pada data hasil pemetaan.
**Belum dijalankan terhadap database sungguhan**: `migrate`, `generate`, seed ke Neon, dan `constraints.sql`. Jalankan langkah di atas dan laporkan bila ada error.

## Rencana berikutnya

REST API (NestJS) dengan DTO validation, JWT (hash bcrypt, peran MEMBER/STAFF/ADMIN), Swagger, pengujian Jest/Vitest, fitur LLM, lalu deployment (Render, Vercel, Neon). Saat NestJS dibuat di folder ini, gabungkan `package.json`-nya dengan yang ada, jangan ditimpa.
