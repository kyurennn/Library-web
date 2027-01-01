/*
 * Seed database dari data JSON Mock API (Athenaeum/public/data).
 *
 *   npm run db:seed                 -> isi database (menghapus data lama!)
 *   npx tsx prisma/seed.ts --dry-run -> hanya memeriksa pemetaan data, tanpa koneksi database
 *
 * Tanggal di JSON berupa selisih hari (mis. borrowOffset: -22), sehingga dihitung
 * dari hari saat seed dijalankan.
 */
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";

const DRY_RUN = process.argv.includes("--dry-run");
const DATA_DIR = path.resolve(__dirname, "../../Athenaeum/public/data");
const read = <T>(file: string): T => JSON.parse(fs.readFileSync(path.join(DATA_DIR, file), "utf8")) as T;

/* ---------- util ---------- */
const MONTHS: Record<string, number> = {
  januari: 0, februari: 1, maret: 2, april: 3, mei: 4, juni: 5,
  juli: 6, agustus: 7, september: 8, oktober: 9, november: 10, desember: 11,
};

/** "1 September 2005" -> Date (UTC, tanpa jam). */
function parseIndoDate(text?: string): Date | null {
  const m = /^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/.exec((text ?? "").trim());
  if (!m || MONTHS[m[2].toLowerCase()] === undefined) return null;
  return new Date(Date.UTC(Number(m[3]), MONTHS[m[2].toLowerCase()], Number(m[1])));
}

const todayUTC = (() => {
  const n = new Date();
  return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()));
})();
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);
const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, ".").replace(/^\.|\.$/g, "");
const normTime = (s: string) => s.replace(/\./g, ":").replace(/\s/g, "");
const parseCapacity = (text: string): [number, number] => {
  const nums = (text.match(/\d+/g) ?? ["1"]).map(Number);
  return [nums[0], nums[1] ?? nums[0]];
};

/* ---------- tipe data JSON ---------- */
type RawBook = {
  id: number; title: string; author: string; isbn?: string; category: string; genre?: string; year: string;
  publishDate?: string; location: string; synopsis?: string; coverType: "image" | "graphic";
  cover?: string; from?: string; to?: string; dark?: boolean; graphicTheme?: string;
  graphicTitle?: string[]; graphicAuthor?: string; inCatalog?: boolean; featured?: boolean;
};

// ISBN-13 referensi untuk seluruh 13 koleksi awal perpustakaan
const BOOK_ISBNS: Record<number, string> = {
  1: "978-979-3062-79-2",
  2: "978-979-9731-23-4",
  3: "978-602-03-2235-3",
  4: "978-623-10-0014-9",
  5: "978-1-250-17994-4",
  6: "978-623-10-0026-2",
  7: "978-0-316-41913-0",
  8: "978-623-10-0038-5",
  9: "978-1-59030-225-5",
  10: "978-979-3062-92-1",
  11: "978-979-22-4861-6",
  12: "978-602-03-6651-7",
  13: "978-0-7352-1129-2",
};
type RawLoans = {
  rules: { finePerDay: number };
  stock: Record<string, number>;
  members: { id: string; name: string }[];
  loans: { id: number; bookId: number; memberId: string; borrowOffset: number; durationDays: number }[];
};
type RawRooms = {
  rooms: { id: string; location: string; facilities: string[] }[];
};
type RawResv = {
  timeSlots: string[];
  rooms: { name: string; capacity: string }[];
  reservations: {
    id: number; name: string; memberId: string; room: string; dayOffset: number; time: string;
    people: number; status: "menunggu" | "disetujui" | "ditolak"; purpose: string; note?: string;
    submittedOffset?: number; submittedTime?: string; noShow?: number;
  }[];
};
type RawStaff = { id: string; name: string; email: string; role: "Admin" | "Pegawai"; shift: string; status: string }[];
type RawEvent = {
  id: number; tag: string; badge?: string; title: string; desc: string; date: string; meta?: string;
  footerText?: string; image?: string; action: { type: string; label: string; primary?: boolean };
};

/* ---------- membangun dataset (murni, tanpa database) ---------- */
export function buildDataset() {
  const rawBooks = read<RawBook[]>("books.json");
  const rawLoans = read<RawLoans>("loans.json");
  const rawRooms = read<RawRooms>("rooms.json");
  const rawResv = read<RawResv>("reservations.json");
  const rawStaff = read<RawStaff>("staff.json");
  const rawEvents = read<RawEvent[]>("events.json");
  const library = read<{ categories: string[] }>("library.json");

  // Kategori: daftar di library.json + kategori yang dipakai buku
  const categoryNames = [...new Set([...library.categories.filter((c) => c !== "Semua Koleksi"), ...rawBooks.map((b) => b.category)])];
  const categories = categoryNames.map((name, i) => ({ id: i + 1, name }));
  const categoryId = (name: string) => categories.find((c) => c.name === name)!.id;

  // Buku (seluruh koleksi awal tampil di katalog dan memiliki ISBN)
  const books = rawBooks.map((b) => {
    const [shelf, ...rest] = b.location.split(",");
    return {
      id: b.id, title: b.title, author: b.author, isbn: b.isbn ?? BOOK_ISBNS[b.id] ?? null,
      categoryId: categoryId(b.category),
      genre: b.genre ?? null, publishYear: Number(b.year), publishedAt: parseIndoDate(b.publishDate),
      shelf: shelf.trim(), locationDetail: rest.join(",").trim() || null, synopsis: b.synopsis ?? null,
      totalCopies: rawLoans.stock[String(b.id)] ?? 2,
      status: "AVAILABLE" as const, inCatalog: true, featured: b.featured ?? false,
      coverType: b.coverType === "image" ? ("IMAGE" as const) : ("GRAPHIC" as const),
      coverKey: b.coverType === "image" ? b.cover ?? null : null,
      coverStyle: {
        from: b.from ?? null, to: b.to ?? null, dark: b.dark ?? null, graphicTheme: b.graphicTheme ?? null,
        graphicTitle: b.graphicTitle ?? null, graphicAuthor: b.graphicAuthor ?? null,
      },
    };
  });

  // Pengguna. Hash dihitung sekali per kata sandi.
  const defaultPw = process.env.SEED_DEFAULT_PASSWORD || "Password123!";
  const hashCache = new Map<string, string>();
  const hash = (pw: string) => {
    if (!hashCache.has(pw)) hashCache.set(pw, bcrypt.hashSync(pw, 10));
    return hashCache.get(pw)!;
  };
  type SeedUser = {
    id: number; username: string; email: string; passwordHash: string; name: string;
    role: "MEMBER" | "STAFF" | "ADMIN"; isActive: boolean; memberCode: string | null;
    staffCode: string | null; shift: "PAGI" | "SIANG" | null;
  };
  const users: SeedUser[] = [];
  const add = (u: Omit<SeedUser, "id">) => {
    const user = { id: users.length + 1, ...u };
    users.push(user);
    return user;
  };

  // Staf & admin dari staff.json (Agnes Tachyon = akun demo admin)
  for (const s of rawStaff) {
    const isDemoAdmin = s.name === "Agnes Tachyon";
    add({
      username: isDemoAdmin ? "Agnes Tachyon" : slug(s.name), email: s.email,
      passwordHash: hash(isDemoAdmin ? "admin123" : defaultPw), name: s.name,
      role: s.role === "Admin" ? "ADMIN" : "STAFF", isActive: s.status === "Aktif",
      memberCode: null, staffCode: s.id, shift: s.shift.includes("Pagi") ? "PAGI" : "SIANG",
    });
  }
  // Akun demo staf (login "wisadel") belum ada di staff.json
  const staffDemo = add({
    username: "wisadel", email: "wisadel@perpus.example", passwordHash: hash("staff123"), name: "Wiś'adel",
    role: "STAFF", isActive: true, memberCode: null, staffCode: `STF-${String(rawStaff.length + 1).padStart(2, "0")}`, shift: "PAGI",
  });
  // Akun demo anggota
  add({
    username: "Kane Fukukitaru", email: "kane@email.com", passwordHash: hash("user123"), name: "Kane Fukukitaru",
    role: "MEMBER", isActive: true, memberCode: "LIB-2026-0142", staffCode: null, shift: null,
  });
  // Anggota dari loans.json
  for (const m of rawLoans.members) {
    add({
      username: slug(m.name), email: `${slug(m.name)}@member.example`, passwordHash: hash(defaultPw), name: m.name,
      role: "MEMBER", isActive: true, memberCode: m.id, staffCode: null, shift: null,
    });
  }
  // Pemohon reservasi yang belum terdaftar sebagai anggota
  const userByName = (name: string) => users.find((u) => u.name === name);
  for (const r of rawResv.reservations) {
    if (userByName(r.name)) continue;
    add({
      username: slug(r.name), email: `${slug(r.name)}@member.example`, passwordHash: hash(defaultPw), name: r.name,
      role: "MEMBER", isActive: true, memberCode: r.memberId, staffCode: null, shift: null,
    });
  }
  const memberByCode = (code: string) => users.find((u) => u.memberCode === code);

  // Pinjaman
  const loans = rawLoans.loans.map((l) => {
    const member = memberByCode(l.memberId);
    if (!member) throw new Error(`Pinjaman #${l.id}: anggota ${l.memberId} tidak ditemukan`);
    const borrowedAt = addDays(todayUTC, l.borrowOffset);
    return {
      id: l.id, bookId: l.bookId, memberId: member.id, handledById: staffDemo.id, borrowedAt,
      durationDays: l.durationDays, dueAt: addDays(borrowedAt, l.durationDays), returnedAt: null,
      renewalCount: 0, fineAmount: 0, status: "ACTIVE" as const,
    };
  });

  // Ruangan (5 ruang konkret; fasilitas & lokasi mengikuti jenisnya dari rooms.json)
  const tpl = (type: "pribadi" | "meeting") => rawRooms.rooms.find((r) => r.id === type)!;
  const rooms = rawResv.rooms.map((r, i) => {
    const type = /^private/i.test(r.name) ? ("PRIVATE" as const) : ("MEETING" as const);
    const t = tpl(type === "PRIVATE" ? "pribadi" : "meeting");
    const [capacityMin, capacityMax] = parseCapacity(r.capacity);
    return {
      id: i + 1, code: slug(r.name).replace(/\./g, "-"), name: r.name, type, capacityMin, capacityMax,
      location: t.location, facilities: t.facilities,
      category: type === "PRIVATE" ? "Belajar mandiri" : "Diskusi kelompok",
    };
  });

  // Sesi waktu
  const timeSlots = rawResv.timeSlots.map((s, i) => {
    const [startTime, endTime] = normTime(s).split("–");
    return { id: i + 1, startTime, endTime, sortOrder: i + 1 };
  });

  // Reservasi (dari reservations.json, sumber yang sama dengan halaman staf).
  // Baris yang identik penuh (ruang, hari, sesi, pemohon, status, keperluan) dianggap salinan ganda
  // di data contoh dan dilewati, karena database menolak dua reservasi disetujui pada sesi yang sama.
  const statusMap = { menunggu: "PENDING", disetujui: "APPROVED", ditolak: "REJECTED" } as const;
  const seenResv = new Set<string>();
  const skippedDuplicates: number[] = [];
  const uniqueResv = rawResv.reservations.filter((r) => {
    const key = [r.room, r.dayOffset, r.time, r.name, r.status, r.purpose].join("|");
    if (seenResv.has(key)) {
      skippedDuplicates.push(r.id);
      return false;
    }
    seenResv.add(key);
    return true;
  });
  const reservations = uniqueResv.map((r) => {
    const room = rooms.find((x) => x.name === r.room);
    const slot = timeSlots.find((s) => `${s.startTime}–${s.endTime}` === normTime(r.time));
    const requester = userByName(r.name);
    if (!room || !slot || !requester) throw new Error(`Reservasi #${r.id}: ruang/sesi/pemohon tidak ditemukan`);
    const status = statusMap[r.status];
    const [hh, mm] = (r.submittedTime ?? "08:00").split(":").map(Number);
    const submittedAt = new Date(addDays(todayUTC, r.submittedOffset ?? -1).getTime() + (hh * 60 + mm) * 60_000);
    return {
      id: r.id, roomId: room.id, slotId: slot.id, requesterId: requester.id, date: addDays(todayUTC, r.dayOffset),
      people: r.people, purpose: r.purpose, note: r.note ?? null, status,
      reviewedById: status === "PENDING" ? null : staffDemo.id, reviewedAt: status === "PENDING" ? null : submittedAt,
      noShow: false, submittedAt,
    };
  });

  // Event & berita
  const events = rawEvents.map((e) => ({
    id: e.id, tag: e.tag, badge: e.badge ?? null, title: e.title, description: e.desc, dateLabel: e.date,
    meta: e.meta ?? null, footerText: e.footerText ?? null, imageKey: e.image ?? null,
    actionLabel: e.action.label, actionType: e.action.type, isPrimary: e.action.primary ?? false,
  }));

  return { categories, books, users, loans, rooms, timeSlots, reservations, events, skippedDuplicates, finePerDay: rawLoans.rules.finePerDay };
}

/* ---------- pemeriksaan integritas (dipakai juga oleh --dry-run) ---------- */
function check(d: ReturnType<typeof buildDataset>) {
  const problems: string[] = [];
  const unique = (label: string, values: (string | null)[]) => {
    const v = values.filter((x): x is string => x !== null);
    const dup = v.filter((x, i) => v.indexOf(x) !== i);
    if (dup.length) problems.push(`${label} duplikat: ${[...new Set(dup)].join(", ")}`);
  };
  unique("users.username", d.users.map((u) => u.username));
  unique("users.email", d.users.map((u) => u.email));
  unique("users.memberCode", d.users.map((u) => u.memberCode));
  unique("users.staffCode", d.users.map((u) => u.staffCode));
  unique("rooms.code", d.rooms.map((r) => r.code));
  unique("books.isbn", d.books.map((b) => b.isbn));
  const ids = (xs: { id: number }[]) => new Set(xs.map((x) => x.id));
  const [uIds, bIds, rIds, sIds] = [ids(d.users), ids(d.books), ids(d.rooms), ids(d.timeSlots)];
  for (const l of d.loans) {
    if (!bIds.has(l.bookId)) problems.push(`loan #${l.id}: bookId ${l.bookId} tidak ada`);
    if (!uIds.has(l.memberId)) problems.push(`loan #${l.id}: memberId ${l.memberId} tidak ada`);
  }
  for (const r of d.reservations) {
    if (!rIds.has(r.roomId) || !sIds.has(r.slotId) || !uIds.has(r.requesterId)) problems.push(`reservasi #${r.id}: relasi tidak valid`);
  }
  // Stok: pinjaman aktif per buku tidak boleh melebihi totalCopies
  for (const b of d.books) {
    const active = d.loans.filter((l) => l.bookId === b.id && l.status === "ACTIVE").length;
    if (active > b.totalCopies) problems.push(`buku #${b.id}: ${active} pinjaman aktif > ${b.totalCopies} eksemplar`);
  }
  // Satu sesi ruangan tidak boleh punya dua reservasi APPROVED pada tanggal yang sama
  const seen = new Set<string>();
  for (const r of d.reservations.filter((x) => x.status === "APPROVED")) {
    const key = `${r.roomId}|${r.date.toISOString()}|${r.slotId}`;
    if (seen.has(key)) problems.push(`reservasi #${r.id}: bentrok dengan reservasi APPROVED lain`);
    seen.add(key);
  }
  return problems;
}

/* ---------- eksekusi ---------- */
async function main() {
  const data = buildDataset();
  const problems = check(data);
  const summary = {
    categories: data.categories.length, books: data.books.length, users: data.users.length,
    loans: data.loans.length, rooms: data.rooms.length, timeSlots: data.timeSlots.length,
    reservations: data.reservations.length, events: data.events.length,
  };
  console.log("Dataset siap:", summary);
  if (data.skippedDuplicates.length) {
    console.log(`Dilewati (salinan ganda di reservations.json): id ${data.skippedDuplicates.join(", ")}`);
  }
  if (problems.length) {
    console.error("Masalah data:\n - " + problems.join("\n - "));
    process.exit(1);
  }
  if (DRY_RUN) {
    console.log("Dry run selesai: tidak ada masalah integritas, database tidak disentuh.");
    return;
  }
  if (process.env.NODE_ENV === "production") throw new Error("Seed menghapus semua data; tidak dijalankan pada NODE_ENV=production.");
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL belum diisi (lihat .env.example).");

  const { PrismaPg } = await import("@prisma/adapter-pg");
  const { PrismaClient } = await import("../src/generated/prisma/client");
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

  try {
    // Hapus data lama dari tabel anak ke tabel induk
    await prisma.$transaction([
      prisma.bookReservation.deleteMany(), prisma.reservation.deleteMany(), prisma.loan.deleteMany(), prisma.book.deleteMany(),
      prisma.category.deleteMany(), prisma.timeSlot.deleteMany(), prisma.room.deleteMany(),
      prisma.event.deleteMany(), prisma.user.deleteMany(),
    ]);
    await prisma.user.createMany({ data: data.users });
    await prisma.category.createMany({ data: data.categories });
    await prisma.book.createMany({ data: data.books });
    await prisma.room.createMany({ data: data.rooms });
    await prisma.timeSlot.createMany({ data: data.timeSlots });
    await prisma.loan.createMany({ data: data.loans });
    await prisma.reservation.createMany({ data: data.reservations });
    await prisma.event.createMany({ data: data.events });

    // id diisi eksplisit, jadi sinkronkan urutan auto-increment agar INSERT berikutnya tidak bentrok
    for (const table of ["users", "categories", "books", "loans", "rooms", "time_slots", "reservations", "events"]) {
      await prisma.$executeRawUnsafe(
        `SELECT setval(pg_get_serial_sequence('"${table}"', 'id'), COALESCE((SELECT MAX(id) FROM "${table}"), 1))`,
      );
    }
    console.log("Seed selesai.");
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
