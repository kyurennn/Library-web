// Dari backend: npx tsx scripts/fill-media.ts [--apply]
// Tanpa --apply hanya membaca data. Tidak ada reset, migrasi, atau seed.
import 'reflect-metadata';
import { ConfigService } from '@nestjs/config';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { PrismaService } from '../src/prisma/prisma.service';
import { UploadsService } from '../src/uploads/uploads.service';
import { bookImage, eventImage, roomImage } from '../src/books/catalog-media';

const apply = process.argv.includes('--apply');
const db = new PrismaService();
const uploads = new UploadsService(new ConfigService());
const urls = new Map<string, string>();

async function fill(file: string | null, label: string, save: (url: string) => Promise<{ count: number }>) {
  if (!file) return;
  const path = file.startsWith('artwork/')
    ? resolve(__dirname, file)
    : resolve(__dirname, '../../Athenaeum/src/assets', file);
  const buffer = await readFile(path);
  if (!apply) return console.log('Pratinjau', label, file);
  const url = urls.get(file) ?? await uploads.upload({ buffer }, 'image');
  urls.set(file, url);
  console.log(label, (await save(url)).count);
}

async function main() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL belum tersedia');
  const books = { OR: [{ coverUrl: null }, { coverUrl: '' }] };
  const images = { OR: [{ imageUrl: null }, { imageUrl: '' }] };
  for (const book of await db.book.findMany({ where: books })) {
    await fill(bookImage(book), book.title, coverUrl =>
      db.book.updateMany({ where: { id: book.id, ...books }, data: { coverUrl } }));
  }
  for (const event of await db.event.findMany({ where: images })) {
    await fill(eventImage(event.imageKey), event.title, imageUrl =>
      db.event.updateMany({ where: { id: event.id, ...images }, data: { imageUrl } }));
  }
  for (const room of await db.room.findMany({ where: images })) {
    await fill(roomImage(room.code), room.name, imageUrl =>
      db.room.updateMany({ where: { id: room.id, ...images }, data: { imageUrl } }));
  }
}

main().catch(error => {
  console.error('Pengisian media berhenti', error.code ?? error.name);
  process.exitCode = 1;
}).finally(() => db.$disconnect());
