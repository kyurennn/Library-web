//sebagai HTTP client tunggal untuk seluruh web pk Fetch API bawaan browser

// Alamat backend, mis. "http://localhost:3000". Bila kosong, web memakai Mock API (public/data).
const API_URL = (import.meta.env.VITE_API_URL ?? "").trim().replace(/\/+$/, "");
export const isApiMode = API_URL !== "";

const API_BASE = `${import.meta.env.BASE_URL}data`;
const SESSION_KEY = "athenaeum.api";

/** Dikirim saat token ditolak server, supaya AuthContext mengeluarkan pengguna. */
export const UNAUTHORIZED_EVENT = "athenaeum:unauthorized";

/* ---------- sesi (token + profil) untuk mode API ---------- */
export function readSession() {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY) ?? sessionStorage.getItem(SESSION_KEY));
  } catch {
    return null;
  }
}

export function clearSession() {
  try {
    localStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    /* storage tidak tersedia */
  }
}

/** remember: true = localStorage, false = sessionStorage, undefined = tetap di tempat semula */
export function writeSession(session, remember) {
  try {
    const keep = remember ?? localStorage.getItem(SESSION_KEY) !== null;
    clearSession();
    (keep ? localStorage : sessionStorage).setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    /* sesi tetap berlaku selama tab terbuka lewat state */
  }
}

async function send(url, options) {
  try {
    return await fetch(url, options);
  } catch (err) {
    if (err.name === "AbortError") throw err;
    throw new Error("Tidak dapat terhubung ke server. Periksa koneksi Anda.");
  }
}

async function parseJson(response) {
  try {
    return await response.json();
  } catch {
    throw new Error("Format data dari server tidak valid.");
  }
}

const statusError = (response) =>
  new Error(`Gagal memuat data (${response.status} ${response.statusText || ""}).`.trim());

/** Membaca file JSON statis (Mock API). */
export async function fetchJson(path, { signal } = {}) {
  const response = await send(`${API_BASE}/${path}`, { signal, headers: { Accept: "application/json" } });
  if (!response.ok) throw statusError(response);
  return parseJson(response);
}

/** Memanggil backend. Token ditambahkan otomatis; pesan error dari server diteruskan apa adanya. */
export async function apiRequest(path, { method = "GET", body, signal } = {}) {
  const token = readSession()?.token;
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await send(`${API_URL}/api${path}`, {
    method,
    signal,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (!response.ok) {
    if (response.status === 401 && token) {
      clearSession();
      window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
      throw new Error("Sesi Anda berakhir. Silakan masuk kembali.");
    }
    const data = await response.json().catch(() => null);
    const message = Array.isArray(data?.message) ? data.message.join(" ") : data?.message;
    if (response.status === 429) throw new Error("Terlalu banyak permintaan. Coba lagi sebentar.");
    const error = message ? new Error(message) : statusError(response);
    error.status = response.status;
    throw error;
  }
  return response.status === 204 ? null : parseJson(response);
}
