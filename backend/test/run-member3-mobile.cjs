// Jalankan setelah npm run build. Khusus TEST_DATABASE_URL pada PostgreSQL lokal.
const { spawn } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { join } = require('node:path');
const { existsSync } = require('node:fs');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');

const root = process.argv[2];
const database = new URL(process.env.TEST_DATABASE_URL || 'about:blank');
assert(['localhost', '127.0.0.1'].includes(database.hostname) &&
  /(_test|_m3_\d+)$/.test(database.pathname), 'Gunakan database uji lokal.');
assert(root && existsSync(join(root, 'test/live/member3_api.dart')), 'Argumen harus folder Library_Mobile.');
process.env.DATABASE_URL = database.href;
process.env.JWT_SECRET = randomUUID();
process.env.LOGIN_RATE_LIMIT = '1000';
const { NestFactory } = require('@nestjs/core');
const { AppModule } = require('../dist/app.module');
const { configureApp } = require('../dist/app.setup');
const { PrismaService } = require('../dist/prisma/prisma.service');
const { addDays, todayLocal } = require('../dist/common/utils/date.util');

async function run() {
  const app = await NestFactory.create(AppModule, { logger: ['error'] });
  configureApp(app);
  const db = app.get(PrismaService);
  const tag = randomUUID().slice(0, 8);
  const password = randomUUID();
  const users = [];
  let category;
  try {
    await app.listen(0, '127.0.0.1');
    const url = (await app.getUrl()) + '/api';
    const hash = await bcrypt.hash(password, 4);
    for (const who of ['reader', 'other']) {
      const username = who + tag;
      users.push(await db.user.create({ data: {
        name: username, username, email: username + '@example.org',
        memberCode: 'TEST-' + username, passwordHash: hash, role: 'MEMBER',
      }}));
    }
    category = await db.category.create({ data: { name: 'Uji ' + tag } });
    const book = (title, coverKey) => db.book.create({ data: {
      categoryId: category.id, author: 'Pengujian', title: '000 ' + title + ' ' + tag,
      shelf: 'B01', publishYear: 2025, totalCopies: 1, coverKey,
    }});
    const activeBook = await book('Perpanjang', 'ARW');
    const waitBook = await book('Antrean', 'MRI');
    const returnedBook = await book('Riwayat', 'DTL');
    const active = (member, title) => db.loan.create({ data: {
      memberId: member.id, bookId: title.id, borrowedAt: todayLocal(), dueAt: addDays(todayLocal(), 14),
    }});
    const loan = await active(users[0], activeBook);
    await active(users[1], waitBook);
    const fine = await db.loan.create({ data: {
      memberId: users[0].id, bookId: returnedBook.id, borrowedAt: addDays(todayLocal(), -16),
      dueAt: addDays(todayLocal(), -2), returnedAt: new Date(), status: 'RETURNED', fineAmount: 2000,
    }});
    const env = {...process.env, M3_TEST_USER: users[0].username, M3_TEST_PASS: password, M3_TEST_TAG: tag};
    for (const key of ['DATABASE_URL','TEST_DATABASE_URL','DIRECT_URL','JWT_SECRET']) delete env[key];
    await new Promise((resolve, reject) => {
      const windows = process.platform === 'win32';
      const args = windows ? ['/d', '/c', 'flutter.bat'] : [];
      const child = spawn(windows ? 'cmd.exe' : 'flutter', [...args, 'test','--no-pub','-r','expanded','--dart-define=API_BASE_URL=' + url,
        'test/live/member3_api.dart'], {
        cwd: root, env, stdio: 'inherit', windowsHide: true,
      });
      child.once('error', reject);
      child.once('exit', code => code === 0 ? resolve() : reject(new Error('Flutter gagal ' + code)));
    });
    const updated = await db.loan.findUniqueOrThrow({ where: { id: loan.id } });
    assert.equal(updated.renewalCount, 1);
    assert.equal(updated.dueAt.getTime(), addDays(loan.dueAt, 7).getTime());
    const paid = await db.loan.findUniqueOrThrow({ where: { id: fine.id } });
    assert.equal(paid.fineSubmittedMethod, 'QRIS');
    assert(paid.fineSubmittedAt);
    assert.equal(await db.bookReservation.count({ where: { bookId: waitBook.id } }), 0);
    assert.equal(await db.bookReservation.count({ where: { bookId: activeBook.id } }), 0);
    assert.equal(await db.savedBook.count({ where: { memberId: users[0].id } }), 0);
    assert.equal(await db.friendship.count({ where: {
      requesterId: users[1].id, addresseeId: users[0].id, status: 'ACCEPTED',
    }}), 1);
    console.log('PostgreSQL mengonfirmasi perpanjangan, pelunasan, pembatalan, koleksi dan pertemanan.');
  } finally {
    try {
      const memberId = { in: users.map(u => u.id) };
      await db.bookReservation.deleteMany({ where: { memberId } });
      await db.loan.deleteMany({ where: { memberId } });
      if (category) {
        await db.book.deleteMany({ where: { categoryId: category.id } });
        await db.category.delete({ where: { id: category.id } });
      }
      await db.user.deleteMany({ where: { id: memberId } });
    } finally {
      await app.close();
    }
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
