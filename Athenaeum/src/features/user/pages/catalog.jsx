import { useMemo, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import styles from "./catalog.module.css";
import ui from "../components/ui.module.css";

import BookCover from "../components/BookCover";
import BookGrid, { ViewToggle } from "../components/BookGrid";
import PageHero from "../components/PageHero";
import SearchPanel from "../components/SearchPanel";
import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon } from "../components/icons";
import { useFetch } from "../../../hooks/useFetch";
import DataState from "../../../components/DataState";
import { getBooks, getLibrary, recommendBooks } from "../../../api/library";
import { isApiMode } from "../../../api/client";

const ALL_CATEGORY = "Semua Koleksi";
const nf = new Intl.NumberFormat("id-ID");

/* ---------- REKOMENDASI BUKU AI (hanya mode API) ---------- */
function BookRecommendation({ books }) {
  const [preference, setPreference] = useState("");
  const [items, setItems] = useState(null); // null = belum pernah meminta
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setItems(null);
    try {
      setItems(await recommendBooks(preference.trim()));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={`${ui.panel} ${styles.ai}`} aria-labelledby="ai-title">
      <h2 id="ai-title" className={ui.panelTitle}>Rekomendasi Buku AI</h2>
      <p className={ui.panelSub}>Ceritakan minat bacamu, AI akan memilih maksimal 3 buku dari katalog.</p>

      <form className={styles.aiForm} onSubmit={handleSubmit}>
        <input
          type="text"
          className={ui.control}
          aria-label="Minat baca"
          placeholder="Contoh: novel Indonesia tentang mimpi dan persahabatan"
          value={preference}
          onChange={(e) => setPreference(e.target.value)}
          maxLength={300}
        />
        <button type="submit" className={`${ui.btn} ${ui.primary}`} disabled={busy || preference.trim().length < 3}>
          {busy ? "Mencari..." : "Minta Rekomendasi"}
        </button>
      </form>

      {error && <p className={`${ui.notice} ${ui.noticeError}`} role="alert">{error}</p>}
      {items?.length === 0 && (
        <p className={styles.aiEmpty} role="status">Belum ada buku yang cocok. Coba tulis minat yang lain.</p>
      )}
      {items?.length > 0 && (
        <div className={styles.aiResults}>
          {items.map((item) => {
            const book = books.find((b) => b.id === item.bookId);
            return (
              <Link key={item.bookId} to={`/catalog/${item.bookId}`} className={styles.aiCard}>
                {book && <div className={styles.aiCover}><BookCover book={book} /></div>}
                <div>
                  <h3>{item.title}</h3>
                  <p className={styles.aiAuthor}>{item.author}</p>
                  <p className={styles.aiReason}>{item.reason}</p>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}

/* ---------- HALAMAN KATALOG UTAMA ---------- */
export default function Catalog() {
  const [searchParams] = useSearchParams();

  // Data diambil lewat fetch() dari public/data/*.json
  const booksReq = useFetch(getBooks);
  const libraryReq = useFetch(getLibrary);

  // Inisialisasi state pencarian dari query URL jika ada (misal dari navigasi homepage)
  const [query, setQuery] = useState(searchParams.get("q") || "");
  const [author, setAuthor] = useState(searchParams.get("author") || "");
  const [category, setCategory] = useState(searchParams.get("category") || ALL_CATEGORY);
  const [sortBy, setSortBy] = useState("terbaru");
  const [view, setView] = useState("grid");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState("1");

  // Filter buku berdasarkan input pencarian, penulis, dan kategori
  const filteredBooks = useMemo(() => {
    const q = query.trim().toLowerCase();
    const a = author.trim().toLowerCase();

    let list = (booksReq.data ?? []).filter((b) => {
      if (!b.inCatalog) return false;
      const matchCategory = category === ALL_CATEGORY || b.category.toLowerCase() === category.toLowerCase();
      const matchQuery = !q || b.title.toLowerCase().includes(q) || b.tag.toLowerCase().includes(q);
      const matchAuthor = !a || b.author.toLowerCase().includes(a);
      return matchCategory && matchQuery && matchAuthor;
    });

    // Urutkan buku sesuai pilihan sortBy
    if (sortBy === "az") {
      list.sort((x, y) => x.title.localeCompare(y.title));
    } else if (sortBy === "za") {
      list.sort((x, y) => y.title.localeCompare(x.title));
    } else if (sortBy === "author") {
      list.sort((x, y) => x.author.localeCompare(y.author));
    }

    return list;
  }, [booksReq.data, query, author, category, sortBy]);

  const loading = booksReq.loading || libraryReq.loading;
  const error = booksReq.error || libraryReq.error;

  if (loading || error) {
    return (
      <main className={`${ui.container} ${ui.main}`}>
        <DataState
          loading={loading}
          error={error}
          label="Memuat katalog..."
          onRetry={() => {
            booksReq.reload();
            libraryReq.reload();
          }}
        />
      </main>
    );
  }

  const { categories, stats, totalPages } = libraryReq.data;

  const handleSearchSubmit = (e) => {
    e.preventDefault();
  };

  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= totalPages) {
      setCurrentPage(newPage);
      setPageInput(String(newPage));
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handlePageInputBlur = () => {
    const parsed = parseInt(pageInput, 10);
    if (!isNaN(parsed) && parsed >= 1 && parsed <= totalPages) {
      setCurrentPage(parsed);
    } else {
      setPageInput(String(currentPage));
    }
  };

  const heroBook = booksReq.data.find((b) => b.coverType === "image") ?? booksReq.data[0];

  return (
    <main className={ui.main}>
      <PageHero
        ambient={heroBook && <BookCover book={heroBook} />}
        title="Library Catalog"
        sub="Temukan buku lewat judul, penulis, kategori, atau kata kunci."
        stats={[
          { label: "Total koleksi buku", value: nf.format(stats.totalCollection) },
          { label: "Total judul", value: nf.format(stats.totalTitles) },
        ]}
      />

      <div className={ui.container}>
        <SearchPanel
          query={query}
          onQuery={setQuery}
          author={author}
          onAuthor={setAuthor}
          categories={categories}
          category={category}
          onCategory={setCategory}
          onSubmit={handleSearchSubmit}
        />

        {isApiMode && <BookRecommendation books={booksReq.data} />}

        {/* INFO HASIL & KONTROL TAMPILAN */}
        <section className={styles.resultsBar}>
          <p>
            Menampilkan <strong>{filteredBooks.length > 0 ? `1–${filteredBooks.length}` : "0"}</strong> dari{" "}
            <strong>{category === ALL_CATEGORY && !query && !author ? nf.format(stats.totalTitles) : filteredBooks.length}</strong> judul koleksi
          </p>

          <div className={styles.controls}>
            <label className={styles.sort}>
              Urutkan
              <span>
                <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                  <option value="terbaru">Terbaru Ditambahkan</option>
                  <option value="terpopuler">Terpopuler</option>
                  <option value="az">Judul (A-Z)</option>
                  <option value="za">Judul (Z-A)</option>
                  <option value="author">Penulis (A-Z)</option>
                </select>
                <ChevronDownIcon size={15} />
              </span>
            </label>
            <ViewToggle view={view} onChange={setView} />
          </div>
        </section>

        {filteredBooks.length === 0 ? (
          <p className={ui.empty}>Tidak ada buku yang sesuai dengan pencarian Anda.</p>
        ) : (
          <BookGrid books={filteredBooks} view={view} />
        )}

        {/* PAGINASI (mock saja; mode API menampilkan semua hasil) */}
        {!isApiMode && (
          <section className={styles.pagination}>
            <label className={styles.pageIndicator}>
              Halaman
              <input
                type="text"
                inputMode="numeric"
                className={ui.control}
                value={pageInput}
                onChange={(e) => setPageInput(e.target.value)}
                onBlur={handlePageInputBlur}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handlePageInputBlur();
                }}
              />
              dari {nf.format(totalPages)} halaman
            </label>

            <nav className={styles.pages} aria-label="Halaman katalog">
              <button
                type="button"
                onClick={() => handlePageChange(currentPage - 1)}
                disabled={currentPage <= 1}
                aria-label="Halaman sebelumnya"
              >
                <ChevronLeftIcon size={16} />
              </button>
              {[1, 2, 3, totalPages].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-current={currentPage === n ? "page" : undefined}
                  onClick={() => handlePageChange(n)}
                >
                  {nf.format(n)}
                </button>
              ))}
              <button
                type="button"
                onClick={() => handlePageChange(currentPage + 1)}
                disabled={currentPage >= totalPages}
                aria-label="Halaman berikutnya"
              >
                <ChevronRightIcon size={16} />
              </button>
            </nav>
          </section>
        )}
      </div>
    </main>
  );
}
