# The Art of War

Sun Tzu, terjemahan bahasa Inggris oleh Lionel Giles (1910). Teks domain publik di Amerika Serikat menurut [Project Gutenberg #132](https://www.gutenberg.org/ebooks/132). PDF ini dicetak dari [edisi HTML](https://www.gutenberg.org/cache/epub/132/pg132-images.html) dengan tata letak untuk layar kecil. Teks sumber dan lisensi Project Gutenberg disertakan.

## Memasang bacaan pada katalog yang ada

1. Login sebagai admin. Cari buku Sun Tzu berjudul “Art of Wars” di katalog dan pastikan ID sesuai.
2. Kirim PDF ke `POST /api/uploads/pdf` sebagai multipart `file`. Pastikan Cloudinary mengizinkan pengiriman PDF.
3. Kirim `PATCH /api/books/{id}` dengan `{"ebookUrl":"<url HTTPS hasil upload>"}`. Kirim `{"ebookUrl":null}` untuk melepas bacaan.
4. Login sebagai anggota dan buka `GET /api/books/{id}/ebook` dengan Bearer token. API mengirim PDF inline, tanpa membuat pinjaman.

Gunakan hanya PDF yang hak distribusinya sudah diperiksa. Pemasangan dilakukan secara terpisah oleh admin.
