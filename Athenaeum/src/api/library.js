import { apiRequest, fetchJson, isApiMode } from "./client";
import {
  fromStaff,
  toAdminDashboard,
  toBook,
  toEvent,
  toLoan,
  toLoanData,
  toReservationData,
  toRoomBoard,
  toStaff,
} from "./mappers";

/*
 * Semua akses data aplikasi.
 * Tanpa VITE_API_URL: Mock API dari file JSON di public/data/.
 * Dengan VITE_API_URL: backend NestJS; hasilnya diterjemahkan ke bentuk yang sama.
 */

const mock = (file) => (signal) => fetchJson(file, { signal });

/** fromApi dipakai pada mode API, file JSON pada mode mock. */
const source = (file, fromApi) => (isApiMode ? fromApi : mock(file));

/* ---------- buku & beranda ---------- */
async function apiBooks(signal) {
  const page = (n) => apiRequest(`/books?sort=newest&limit=100&page=${n}`, { signal });
  const first = await page(1);
  const rest = await Promise.all(Array.from({ length: first.meta.totalPages - 1 }, (_, i) => page(i + 2)));
  return [first, ...rest].flatMap((r) => r.data).map(toBook);
}

export async function getCategories(signal) {
  if (isApiMode) return apiRequest("/categories", { signal });
  const { categories } = await fetchJson("library.json", { signal });
  // Buku lokal hanya menyimpan nama kategori.
  return categories.filter((name) => name !== "Semua Koleksi").map((name) => ({ id: name, name }));
}

async function apiLibrary(signal) {
  const [categories, stats] = await Promise.all([getCategories(signal), apiRequest("/library/stats", { signal })]);
  return {
    categories: ["Semua Koleksi", ...categories.map((c) => c.name)],
    stats: { totalCollection: stats.copies, totalTitles: stats.titles },
    totalPages: 1,
  };
}

export const getBooks = source("books.json", apiBooks);
export const getLibrary = source("library.json", apiLibrary);
export const getEvents = source("events.json", async (signal) =>
  (await apiRequest("/events", { signal })).map(toEvent),
);
export const getRooms = source("rooms.json", (signal) => apiRequest("/rooms", { signal }));
export const getLibraryStats = async (signal) => isApiMode ? apiRequest("/library/stats", { signal }) : null;

/* ---------- peminjaman, reservasi, dashboard ---------- */
export const getLoans = source("loans.json", async (signal) => {
  const [loans, members, rules] = await Promise.all([
    apiRequest("/loans?status=ACTIVE", { signal }),
    apiRequest("/members", { signal }),
    apiRequest("/library/loan-rules", { signal }),
  ]);
  return toLoanData(loans, members, rules);
});

const apiReservationsWithRooms = (signal) =>
  Promise.all([apiRequest("/reservations", { signal }), getRooms(signal)]);

export const getReservations = source("reservations.json", async (signal) =>
  toReservationData(...(await apiReservationsWithRooms(signal))),
);
export const getRoomReservations = source("room-reservations.json", async (signal) =>
  toRoomBoard(...(await apiReservationsWithRooms(signal))),
);

const apiDashboard = (signal) => apiRequest("/dashboard?refresh=true", { signal });
export const getStaffDashboard = source("staff-dashboard.json", apiDashboard);
export const getAdminDashboard = source("admin-dashboard.json", async (signal) =>
  toAdminDashboard(await apiDashboard(signal)),
);

/* ---------- staf ---------- */
async function mockStaff(signal) {
  try {
    return await fetchJson("staff.json", { signal });
  } catch (err) {
    const adminData = await fetchJson("admin-dashboard.json", { signal });
    if (adminData && adminData.staff) return adminData.staff;
    throw err;
  }
}

export const getStaff = isApiMode
  ? async (signal) => (await apiRequest("/staff?limit=100", { signal })).data.map(toStaff)
  : mockStaff;

/* ================= Perubahan data (hanya dipakai pada mode API) ================= */

export const createBook = async (body) => toBook(await apiRequest("/books", { method: "POST", body }));
export const updateBook = async (id, body) => toBook(await apiRequest(`/books/${id}`, { method: "PATCH", body }));
export const deleteBook = (id) => apiRequest(`/books/${id}`, { method: "DELETE" });

// Event & berita. Mode mock: hasilnya hanya disusun di memori halaman.
export const createEvent = async (body) =>
  toEvent(isApiMode ? await apiRequest("/events", { method: "POST", body }) : { id: Date.now(), ...body });
export const updateEvent = async (event, body) =>
  toEvent(
    isApiMode
      ? await apiRequest(`/events/${event.id}`, { method: "PATCH", body })
      : { id: event.id, imageKey: event.imageKey ?? event.image, ...body },
  );
export const deleteEvent = async (id) => (isApiMode ? apiRequest(`/events/${id}`, { method: "DELETE" }) : null);

export const createLoan = async (body) => toLoan(await apiRequest("/loans", { method: "POST", body }));
export const returnLoan = (id) => apiRequest(`/loans/${id}/return`, { method: "PATCH" });

/** decision: "disetujui" | "ditolak" */
export const decideReservation = (id, decision) =>
  apiRequest(`/reservations/${id}/${decision === "disetujui" ? "approve" : "reject"}`, { method: "PATCH" });
export const getMyReservations = (signal) => apiRequest("/reservations", { signal });
export const createReservation = (body) => apiRequest("/reservations", { method: "POST", body });

export const createStaff = async (staff) =>
  toStaff(await apiRequest("/staff", { method: "POST", body: fromStaff(staff) }));
export const updateStaff = async (userId, staff) =>
  toStaff(await apiRequest(`/staff/${userId}`, { method: "PATCH", body: fromStaff(staff) }));
export const setStaffActive = async (userId, isActive) =>
  toStaff(await apiRequest(`/staff/${userId}/status`, { method: "PATCH", body: { isActive } }));
export const deleteStaff = (userId) => apiRequest(`/staff/${userId}`, { method: "DELETE" });

/* ---------- AI ---------- */
/** Maksimal 3 buku: [{ bookId, title, author, reason }] */
export const recommendBooks = async (preference) =>
  (await apiRequest("/ai/recommend-books", { method: "POST", body: { preference } })).recommendations;

/* ---------- akun ---------- */
export const loginRequest = (body) => apiRequest("/auth/login", { method: "POST", body });
export const getMe = (signal) => apiRequest("/auth/me", { signal });
export const updateMe = (body) => apiRequest("/auth/me", { method: "PATCH", body });
export const changePassword = (body) => apiRequest("/auth/password", { method: "PATCH", body });
