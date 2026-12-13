# Backend Athenaeum – Tahap 1 & 2 (Fondasi NestJS + Login JWT)

Zip ini berisi file BARU untuk folder `backend/` Anda. Isi zip digabung ke `backend/`
(folder `prisma/`, `.env`, dan `package.json` Anda TIDAK ditimpa).

## 1. Salin file
Salin ke `backend/`:
- folder `src/`  (JANGAN hapus `src/generated/` milik Anda, itu hasil `prisma generate`)
- folder `test/`
- `tsconfig.json`, `tsconfig.build.json`, `nest-cli.json`
- `.env.example` (hanya sebagai contoh, lihat langkah 3)

## 2. Pasang dependensi (di dalam folder backend)
```
npm install @nestjs/common@11 @nestjs/core@11 @nestjs/platform-express@11 @nestjs/config@4 @nestjs/jwt@11 @nestjs/passport@11 @nestjs/swagger@11 @nestjs/throttler@6 passport passport-jwt class-validator class-transformer helmet bcryptjs reflect-metadata rxjs
npm install -D @nestjs/cli@11 @nestjs/testing@11 @types/node @types/express @types/passport-jwt @types/jest@29 @types/supertest jest@29 ts-jest@29 supertest typescript@5.9.3
```
Jangan jalankan `npm i prisma@latest` (harus tetap 7.10.1).

Lalu di `package.json`, bagian `"scripts"`, TAMBAHKAN (jangan hapus script yang sudah ada):
```
"build": "nest build",
"start": "nest start",
"start:dev": "nest start --watch",
"start:prod": "node dist/main",
"test": "jest",
"test:e2e": "jest --config test/jest-e2e.json --runInBand",
"typecheck": "tsc --noEmit -p tsconfig.json"
```
dan tambahkan bagian `"jest"` (sejajar dengan `"scripts"`):
```
"jest": {
  "rootDir": "src",
  "moduleFileExtensions": ["js", "json", "ts"],
  "testRegex": ".*\\.spec\\.ts$",
  "transform": { "^.+\\.ts$": ["ts-jest", { "diagnostics": { "ignoreCodes": [151002] } }] },
  "testEnvironment": "node"
}
```

## 3. Tambahkan ke `.env` Anda (jangan kirim isi .env ke siapa pun)
```
PORT=3000
JWT_SECRET="isi-teks-acak-panjang-minimal-16-karakter"
JWT_EXPIRES_IN="8h"
CORS_ORIGINS="http://localhost:5173"
APP_UTC_OFFSET_HOURS=7
```
`DATABASE_URL` pakai URL Neon yang ber-`-pooler` (yang sudah Anda punya).

## 4. Jalankan
```
npm run start:dev
```
- Cek:  http://localhost:3000/api/health  -> {"status":"ok","database":"up",...}
- Dokumentasi & coba API: http://localhost:3000/docs
- Login (di /docs -> Auth -> POST /api/auth/login):
  `{"username":"wisadel","password":"staff123"}` lalu salin `accessToken`,
  klik tombol **Authorize** di /docs dan tempel tokennya.

## 5. Tes
- `npm test` : tes unit (tanpa database)
- `npm run test:e2e` : tes login lengkap, butuh database KOSONG/uji lewat
  `TEST_DATABASE_URL`. JANGAN diarahkan ke Neon yang berisi data Anda
  (tes ini membuat & menghapus 3 akun uji).

## Endpoint tahap ini
| Method | Path | Akses |
|---|---|---|
| GET | /api/health | publik |
| POST | /api/auth/login | publik (maks 10x/menit) |
| GET | /api/auth/me | login |
| PATCH | /api/auth/me | login |
| PATCH | /api/auth/password | login |
