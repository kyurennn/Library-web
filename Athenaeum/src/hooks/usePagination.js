import { useState } from "react";

export const PAGE_SIZE = 10;

/**
 * Membagi daftar menjadi halaman berisi PAGE_SIZE baris.
 * resetKey: gabungan filter & pencarian; bila berubah, kembali ke halaman 1.
 */
export function usePagination(items, resetKey = "") {
  const [state, setState] = useState({ key: resetKey, page: 1 });

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  // Dibatasi totalPages: menghapus baris terakhir di suatu halaman mundur ke halaman sebelumnya.
  const page = state.key === resetKey ? Math.min(state.page, totalPages) : 1;
  const start = (page - 1) * PAGE_SIZE;

  return {
    rows: items.slice(start, start + PAGE_SIZE),
    start,
    page,
    totalPages,
    total: items.length,
    setPage: (next) => setState({ key: resetKey, page: next }),
  };
}
