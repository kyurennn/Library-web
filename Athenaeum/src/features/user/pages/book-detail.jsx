import { useParams, Link } from "react-router-dom";
import styles from "./book-detail.module.css";
import ui from "../components/ui.module.css";

import BookCover from "../components/BookCover";
import BookGrid from "../components/BookGrid";
import hero from "../components/PageHero.module.css";
import { ChevronLeftIcon } from "../components/icons";
import { useFetch } from "../../../hooks/useFetch";
import DataState from "../../../components/DataState";
import { getBooks } from "../../../api/library";

const BackLink = () => (
  <Link to="/catalog" className={`${ui.textLink} ${styles.back}`}>
    <ChevronLeftIcon size={17} /> Kembali ke Katalog
  </Link>
);

export default function BookDetail() {
  const { id } = useParams();

  // Data diambil lewat fetch() dari public/data/books.json
  const { data: books, loading, error, reload } = useFetch(getBooks);

  if (loading || error) {
    return (
      <main className={`${ui.container} ${ui.main}`}>
        <DataState loading={loading} error={error} onRetry={reload} label="Memuat detail buku..." />
      </main>
    );
  }

  // Cari buku berdasarkan ID dari URL
  const book = books.find((b) => String(b.id) === id);

  if (!book) {
    return (
      <main className={`${ui.container} ${ui.main} ${styles.missing}`}>
        <BackLink />
        <DataState title="Buku tidak ditemukan" error={new Error(`Tidak ada buku dengan ID "${id}".`)} />
      </main>
    );
  }

  const related = books.filter((b) => b.id !== book.id && b.category === book.category).slice(0, 5);
  const facts = [
    ["Penulis", book.author],
    ["Terbit", book.publishDate],
    ["Lokasi rak", book.location],
  ];

  return (
    <main className={ui.main}>
      <section className={hero.hero}>
        <div className={hero.ambient} aria-hidden="true">
          <BookCover book={book} />
        </div>

        <div className={`${ui.container} ${styles.top}`}>
          <BackLink />
          <div className={styles.layout}>
            <div className={styles.cover}>
              <BookCover book={book} />
            </div>

            <div className={styles.details}>
              <p className={styles.genre}>{book.genre}, {book.year}</p>
              <h1>{book.title}</h1>

              <dl className={styles.facts}>
                {facts.map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>

              <h2>Sinopsis</h2>
              <p className={styles.synopsis}>{book.synopsis || "Sinopsis belum tersedia."}</p>

              <button type="button" className={`${ui.btn} ${ui.primary}`}>Baca E-book</button>
            </div>
          </div>
        </div>
      </section>

      {related.length > 0 && (
        <section className={`${ui.container} ${styles.related}`}>
          <h2 className={ui.sectionTitle}>Buku lain di {book.category}</h2>
          <BookGrid books={related} />
        </section>
      )}
    </main>
  );
}
