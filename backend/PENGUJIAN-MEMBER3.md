# Pengujian Member 3

## Aturan peminjaman

Anggota bisa memperpanjang pinjaman aktif satu kali selama tujuh hari dari tanggal jatuh tempo. Perpanjangan masih boleh pada hari jatuh tempo selama tidak ada anggota lain yang mengantre.

Antrean buku terpisah dari reservasi ruangan. Saat buku kembali, setiap eksemplar tersedia untuk anggota sesuai urutan antrean. Reservasi selesai saat anggota meminjam buku atau membatalkannya.

## API anggota

Gunakan token anggota dari `POST /api/auth/login`.

| Permintaan | Hasil |
| --- | --- |
| `GET /api/book-reservations/mine` | Daftar buku dan nomor antrean mulai dari 1 |
| `POST /api/book-reservations` dengan `{"bookId": 3}` | Reservasi saat stok habis |
| `DELETE /api/book-reservations/:id` | Pembatalan milik sendiri, respons 204 |
| `PATCH /api/loans/:id/extend` | Tanggal jatuh tempo baru dan jumlah perpanjangan |
| `PATCH /api/loans/:id/pay-fine` dengan `{"method": "QRIS"}` | Waktu dan metode pembayaran yang diajukan |
| `PATCH /api/loans/:id/confirm-fine` dengan token petugas | Denda lunas dengan metode yang diajukan |
| `GET /api/loans/mine?status=RETURNED` | Riwayat buku yang sudah dikembalikan |

Anggota mengajukan pembayaran dengan metode QRIS, VA, atau LOKET. Denda baru lunas setelah dikonfirmasi petugas. Server mengambil nominal dari denda final setelah buku dikembalikan. Pencatatan ini tidak memproses atau memverifikasi transfer uang.

## Uji lokal

Gunakan PostgreSQL lokal khusus pengujian dengan nama database berakhiran `_test`. Atur `TEST_DATABASE_URL` di sesi PowerShell. Di folder Mobile jalankan `flutter pub get`. Dari folder backend jalankan perintah berikut dan sesuaikan lokasi repo Mobile.

```powershell
if (!$env:TEST_DATABASE_URL -or ([uri]$env:TEST_DATABASE_URL).Host -notin @('localhost', '127.0.0.1') -or ([uri]$env:TEST_DATABASE_URL).AbsolutePath -notmatch '_test$') {
  throw 'Periksa koneksi database uji lokal.'
}
$env:DATABASE_URL = $env:TEST_DATABASE_URL
$env:DIRECT_URL = $env:TEST_DATABASE_URL
npm.cmd ci
npm.cmd run prisma:deploy
npm.cmd run typecheck
npm.cmd run build
npm.cmd test -- --runInBand
npm.cmd run test:e2e -- member3
node test/run-member3-mobile.cjs "D:\Orca\Library_Mobile\sul"
```

Skrip terakhir menjalankan NestJS di loopback, menyiapkan dua akun, menguji layar Flutter melalui HTTP, memeriksa hasil di PostgreSQL, lalu membersihkan data uji.

## Migrasi tim

Dua migrasi baru menambahkan tabel `book_reservations` dan kolom `finePaidAt` serta `finePaymentMethod` pada `loans`. Gunakan Prisma 7.10.1. Uji migrasi di branch Neon dev sebelum menerapkannya ke database utama. Migrasi ini tidak memerlukan reset atau seed ulang.
