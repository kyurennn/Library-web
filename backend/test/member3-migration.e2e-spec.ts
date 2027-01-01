import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from 'pg';

// Uji jalur upgrade dari skema Web, tanpa menulis data ke schema aplikasi.
const testUrl = process.env.TEST_DATABASE_URL;
const migration = (name: string) =>
  readFileSync(join(__dirname, '../prisma/migrations', name, 'migration.sql'), 'utf8');

(testUrl ? it : it.skip)('menjaga pinjaman dan reservasi ruang yang sudah ada saat migrasi Member 3', async () => {
  const client = new Client({ connectionString: testUrl });
  const schema = 'm3_' + randomUUID().replaceAll('-', '');
  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query('CREATE SCHEMA ' + schema);
    await client.query('SET LOCAL search_path TO ' + schema);
    await client.query(migration('20261210072114_init'));
    await client.query([
      'INSERT INTO users (username, email, "passwordHash", name, "updatedAt")',
      "VALUES ('a','a@example.org','unused','A',now()), ('b','b@example.org','unused','B',now());",
      "INSERT INTO categories (name) VALUES ('Buku');",
      'INSERT INTO books (title,author,"categoryId","publishYear",shelf,"updatedAt")',
      "VALUES ('Judul','A',1,2026,'A',now());",
      'INSERT INTO loans ("bookId","memberId","borrowedAt","dueAt","returnedAt","renewalCount","fineAmount",status,"updatedAt")',
      "VALUES (1,1,'2026-01-01','2026-01-22','2026-01-24',1,2000,'RETURNED',now());",
      'INSERT INTO rooms (code,name,type,"capacityMin","capacityMax",location)',
      "VALUES ('R1','Ruang belajar','PRIVATE',1,2,'Lt 1');",
      'INSERT INTO time_slots ("startTime","endTime","sortOrder") VALUES (\'10:00\',\'12:00\',1);',
      'INSERT INTO reservations ("roomId","slotId","requesterId",date,people,purpose,"updatedAt")',
      "VALUES (1,1,1,'2026-01-01',1,'Belajar',now());",
    ].join('\n'));
    await client.query(migration('20261228000000_add_member_locations'));
    await client.query(migration('20261228120000_add_friendships_and_notifications'));
    await client.query(migration('20261229000000_add_saved_books'));
    const before = (await client.query('SELECT * FROM loans')).rows;
    const rooms = (await client.query('SELECT * FROM reservations')).rows;
    await client.query(migration('20261229090000_book_reservations'));
    await client.query('INSERT INTO book_reservations ("memberId","bookId") VALUES (2,1)');
    await client.query(migration('20261229090100_loan_fine_payment'));

    expect((await client.query('SELECT * FROM loans')).rows).toEqual([
      { ...before[0], finePaidAt: null, finePaymentMethod: null },
    ]);
    expect((await client.query('SELECT * FROM reservations')).rows).toEqual(rooms);
    expect((await client.query('SELECT * FROM book_reservations')).rows)
      .toMatchObject([{ memberId: 2, bookId: 1 }]);
    await expect(client.query('UPDATE loans SET "finePaidAt" = now()'))
      .rejects.toMatchObject({ code: '23514', constraint: 'loans_fine_payment_check' });
  } finally {
    await client.query('ROLLBACK');
    await client.end();
  }
});
