import styles from "./DataTable.module.css";

const nf = new Intl.NumberFormat("id-ID");

/** Nomor halaman yang ditampilkan, mis. [1, "...", 4, 5, 6, "...", 12] */
function pageItems(page, totalPages) {
  const shown = [1, page - 1, page, page + 1, totalPages].filter((n) => n >= 1 && n <= totalPages);
  const unique = [...new Set(shown)].sort((a, b) => a - b);
  return unique.flatMap((n, i) => {
    const gap = i === 0 ? 0 : n - unique[i - 1];
    if (gap === 2) return [n - 1, n];
    return gap > 2 ? [`gap-${n}`, n] : [n];
  });
}

/*
 * Kaki tabel: jumlah baris + tombol pindah halaman.
 *
 * Props:
 *  pagination : hasil usePagination()
 *  unit       : nama data, mis. "buku"
 *  totalAll   : jumlah seluruh data sebelum difilter (opsional)
 */
export default function Pagination({ pagination, unit, totalAll }) {
  const { page, totalPages, total, start, rows, setPage } = pagination;
  if (total === 0) return null;

  const first = nf.format(start + 1);
  const last = nf.format(start + rows.length);

  return (
    <div className={styles.footer}>
      <p className={styles.info} role="status">
        Menampilkan <b>{first === last ? first : `${first}–${last}`}</b> dari <b>{nf.format(total)}</b> {unit}
        {totalAll > total && ` (difilter dari ${nf.format(totalAll)})`}
      </p>

      {totalPages > 1 && (
        <nav className={styles.pages} aria-label={`Halaman tabel ${unit}`}>
          <button
            type="button"
            className={styles.pageBtn}
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
            aria-label="Halaman sebelumnya"
          >
            ‹ <span className={styles.btnText}>Sebelumnya</span>
          </button>
          {pageItems(page, totalPages).map((n) =>
            typeof n === "number" ? (
              <button
                key={n}
                type="button"
                className={`${styles.pageBtn} ${n === page ? styles.pageActive : ""}`}
                aria-label={`Halaman ${n}`}
                aria-current={n === page ? "page" : undefined}
                onClick={() => setPage(n)}
              >
                {n}
              </button>
            ) : (
              <span key={n} className={styles.gap} aria-hidden="true">…</span>
            )
          )}
          <button
            type="button"
            className={styles.pageBtn}
            disabled={page === totalPages}
            onClick={() => setPage(page + 1)}
            aria-label="Halaman berikutnya"
          >
            <span className={styles.btnText}>Berikutnya</span> ›
          </button>
        </nav>
      )}
    </div>
  );
}
