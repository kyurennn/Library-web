/*
 * Penerjemah data backend -> bentuk yang sama dengan file di public/data/,
 * supaya halaman bisa dipakai untuk Mock API maupun API sungguhan.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const fmtDate = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric" });

const durationLabel = (days, standard) => (days < standard ? "Singkat" : days > standard ? "Panjang" : "Standar");

const toLoanRules = (r) => ({
  ...r,
  durations: [...r.durations]
    .sort((a, b) => a - b)
    .map((days) => ({ days, label: durationLabel(days, r.defaultDuration) })),
});

/** "YYYY-MM-DD" -> Date tengah malam lokal */
export function localDate(text) {
  const [y, m, d] = text.split("-").map(Number);
  return new Date(y, m - 1, d);
}

const midnight = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Selisih hari suatu tanggal terhadap hari ini (negatif = masa lalu) */
export const dayOffsetOf = (date) => Math.round((midnight(date) - midnight(new Date())) / DAY_MS);

export function toBook(b) {
  const style = b.cover.style ?? {};
  // URL dari admin didahulukan daripada gambar bawaan
  const cover = b.cover.type === "IMAGE" ? b.cover.url || b.cover.key : null;
  const hasImage = Boolean(cover);
  return {
    id: b.id,
    title: b.title,
    author: b.author,
    category: b.category.name,
    categoryId: b.category.id,
    tag: b.category.name.toUpperCase(),
    genre: b.genre ?? b.category.name,
    year: String(b.publishYear),
    publishDate: b.publishedAt ? fmtDate.format(localDate(b.publishedAt)) : String(b.publishYear),
    shelf: b.shelf,
    location: [b.shelf, b.locationDetail].filter(Boolean).join(", "),
    synopsis: b.synopsis ?? "",
    // Tanpa gambar, sampul digambar dari judul (mis. buku baru dari admin)
    coverType: hasImage ? "image" : "graphic",
    cover,
    coverUrl: b.cover.url ?? "",
    from: style.from ?? "#2563eb",
    to: style.to ?? "#1e3a8a",
    dark: style.dark ?? false,
    graphicTheme: style.graphicTheme ?? "themeAntarmuka",
    graphicTitle: style.graphicTitle ?? [b.title],
    graphicAuthor: style.graphicAuthor ?? b.author,
    featured: b.featured,
    inCatalog: b.inCatalog,
    status: b.status === "AVAILABLE" ? "tersedia" : "tidak-tersedia",
    // Eksemplar yang boleh dipinjam (sebelum dikurangi pinjaman aktif)
    stock: b.status === "AVAILABLE" ? b.totalCopies : 0,
  };
}

export const toEvent = (e) => ({
  id: e.id,
  date: e.dateLabel,
  badge: e.badge,
  tag: e.tag,
  meta: e.meta,
  title: e.title,
  desc: e.description,
  footerText: e.footerText,
  // URL dari admin didahulukan daripada gambar bawaan
  image: e.imageUrl || e.imageKey,
  imageKey: e.imageKey,
  imageUrl: e.imageUrl,
  action: { type: e.actionType, label: e.actionLabel, primary: e.isPrimary },
});

/* ---------- peminjaman ---------- */
export const memberKey = (m) => m.memberCode ?? `#${m.id}`;

export const toLoan = (l) => ({
  id: l.id,
  bookId: l.bookId,
  memberId: memberKey(l.member),
  borrowOffset: dayOffsetOf(localDate(l.borrowedAt)),
  durationDays: l.durationDays,
});

export function toLoanData(loans, members, rules) {
  const late = loans.filter((l) => l.lateDays > 0);
  return {
    rules: toLoanRules(rules),
    summary: {
      activeLoans: loans.length,
      overdue: late.length,
      runningFines: loans.reduce((sum, l) => sum + l.fineEstimate, 0),
    },
    members: members.map((m) => ({ id: memberKey(m), userId: m.id, name: m.name, verified: m.isActive })),
    loans: loans.map(toLoan),
  };
}

/* ---------- reservasi ---------- */
const STATUS_ID = { PENDING: "menunggu", APPROVED: "disetujui", REJECTED: "ditolak" };
const STATUS_EN = { PENDING: "pending", APPROVED: "approved", REJECTED: "rejected" };

const capacityLabel = (r) =>
  r.capacityMin === r.capacityMax ? `${r.capacityMax} orang` : `${r.capacityMin}–${r.capacityMax} orang`;

export function toReservationData(list, { rooms, timeSlots }) {
  return {
    timeSlots: timeSlots.map((t) => t.label),
    rooms: rooms.map((r) => ({ name: r.name, capacity: capacityLabel(r) })),
    reservations: list.map((r) => {
      const submitted = new Date(r.submittedAt);
      const mine = list.filter((o) => o.requesterId === r.requesterId);
      return {
        id: r.id,
        name: r.name,
        memberId: r.memberId,
        room: r.room,
        time: r.time,
        dayOffset: dayOffsetOf(localDate(r.date)),
        people: r.people,
        status: STATUS_ID[r.status],
        purpose: r.purpose,
        note: r.note,
        totalReservations: mine.length,
        noShow: mine.filter((o) => o.noShow).length,
        submittedOffset: dayOffsetOf(submitted),
        submittedTime: submitted.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }),
      };
    }),
  };
}

export function toRoomBoard(list, { rooms, timeSlots }) {
  return {
    timeSlots: timeSlots.map((t) => t.label),
    rooms: rooms.map((r) => ({ id: r.id, name: r.name, capacity: capacityLabel(r) })),
    reservations: list.map((r) => ({
      id: r.id,
      roomId: r.roomId,
      slot: r.time,
      dayOffset: dayOffsetOf(localDate(r.date)),
      status: STATUS_EN[r.status],
      name: r.name,
    })),
  };
}

/* ---------- dashboard admin ---------- */
const TONES = ["red", "pink", "purple", "green", "orange"];
const TOP_TONES = ["gold", "blue", "pink", "green", "purple"];

export const toAdminDashboard = (d) => ({
  ...d,
  dueLoans: d.dueLoans.map((l, i) => ({ ...l, tone: TONES[i % TONES.length] })),
  topBooks: d.topBooks.map((b, i) => ({ ...b, tone: TOP_TONES[i % TOP_TONES.length] })),
});

/* ---------- staf ---------- */
export const toStaff = (s) => ({
  id: s.staffCode ?? String(s.id),
  userId: s.id,
  name: s.name,
  email: s.email,
  role: s.role === "ADMIN" ? "Admin" : "Pegawai",
  shift: s.shift === "SIANG" ? "Shift Siang" : "Shift Pagi",
  shiftTime: s.shiftTime,
  status: s.isActive ? "Aktif" : "Nonaktif",
  avatar: s.username === "Agnes Tachyon" ? "AT" : null,
});

export const fromStaff = (s) => ({
  name: s.name,
  email: s.email,
  staffCode: s.id,
  role: s.role === "Admin" ? "ADMIN" : "STAFF",
  shift: s.shift === "Shift Siang" ? "SIANG" : "PAGI",
  isActive: s.status === "Aktif",
});
