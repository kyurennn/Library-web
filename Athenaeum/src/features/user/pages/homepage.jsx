import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import styles from "./homepage.module.css";
import ui from "../components/ui.module.css";

import BookCover from "../components/BookCover";
import BookGrid, { ViewToggle } from "../components/BookGrid";
import PageHero from "../components/PageHero";
import SearchPanel from "../components/SearchPanel";
import { ChevronRightIcon } from "../components/icons";
import { useFetch } from "../../../hooks/useFetch";
import DataState from "../../../components/DataState";
import { getBooks, getEvents, getLibrary } from "../../../api/library";
import { newsImage } from "../../../assets/images";

const ALL_CATEGORY = "Semua Koleksi";
const nf = new Intl.NumberFormat("id-ID");

/** Tiga sampul di kepala halaman; utamakan buku yang tidak ada di rak "Latest Catalog". */
function pickSpotlight(books) {
  const withImage = books.filter((b) => b.coverType === "image");
  return [...withImage.filter((b) => !b.featured), ...withImage.filter((b) => b.featured), ...books]
    .filter((b, i, all) => all.indexOf(b) === i)
    .slice(0, 3);
}

function EventCard({ event }) {
  const image = newsImage(event.image);
  const [imageFailed, setImageFailed] = useState(false);
  return (
    <article className={styles.event}>
      <div className={styles.eventMedia}>{image && !imageFailed && <img src={image} alt="" onError={() => setImageFailed(true)} />}</div>

      <div className={styles.eventBody}>
        <p className={styles.eventMeta}>
          <b>{event.tag}</b>
          <span>{event.date}</span>
          {event.badge && <span>{event.badge}</span>}
          {event.meta && <span>{event.meta}</span>}
        </p>
        <h3>{event.title}</h3>
        <p className={styles.eventDesc}>{event.desc}</p>

        <div className={styles.eventFooter}>
          {event.action.type === "button" ? (
            <button type="button" className={`${ui.btn} ${ui.small} ${event.action.primary ? ui.primary : ""}`}>
              {event.action.label}
            </button>
          ) : (
            <a href="#" className={ui.textLink}>
              {event.action.label} <ChevronRightIcon size={15} />
            </a>
          )}
          {event.footerText && <span>{event.footerText}</span>}
        </div>
      </div>
    </article>
  );
}

export default function Homepage() {
  const navigate = useNavigate();

  // Data diambil lewat fetch() dari public/data/*.json
  const booksReq = useFetch(getBooks);
  const eventsReq = useFetch(getEvents);
  const libraryReq = useFetch(getLibrary);

  const [query, setQuery] = useState("");
  const [author, setAuthor] = useState("");
  const [category, setCategory] = useState(ALL_CATEGORY);
  const [view, setView] = useState("grid");

  const filteredBooks = useMemo(() => {
    const q = query.trim().toLowerCase();
    const a = author.trim().toLowerCase();
    return (booksReq.data ?? []).filter((b) => {
      if (!b.featured) return false;
      const matchCategory = category === ALL_CATEGORY || b.category === category;
      const matchQuery = !q || b.title.toLowerCase().includes(q);
      const matchAuthor = !a || b.author.toLowerCase().includes(a);
      return matchCategory && matchQuery && matchAuthor;
    });
  }, [booksReq.data, query, author, category]);

  const loading = booksReq.loading || eventsReq.loading || libraryReq.loading;
  const error = booksReq.error || eventsReq.error || libraryReq.error;

  if (loading || error) {
    return (
      <main className={`${ui.container} ${ui.main}`}>
        <DataState
          loading={loading}
          error={error}
          label="Memuat koleksi..."
          onRetry={() => {
            booksReq.reload();
            eventsReq.reload();
            libraryReq.reload();
          }}
        />
      </main>
    );
  }

  const { categories, stats } = libraryReq.data;
  const events = eventsReq.data;
  const spotlight = pickSpotlight(booksReq.data);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (author.trim()) params.set("author", author.trim());
    if (category && category !== ALL_CATEGORY) params.set("category", category);
    navigate(`/catalog${params.toString() ? `?${params.toString()}` : ""}`);
  };

  return (
    <main className={ui.main}>
      <PageHero
        ambient={spotlight.length > 0 && <BookCover book={spotlight.at(-1)} />}
        title="Explore Our Collections"
        sub={`Jelajahi ${nf.format(stats.totalCollection)}+ pustaka fisik, naskah riset langka, dan e-book interaktif.`}
        stats={[
          { label: "Total koleksi buku", value: nf.format(stats.totalCollection) },
          { label: "Total judul", value: nf.format(stats.totalTitles) },
        ]}
        aside={
          <div className={styles.fan}>
            {spotlight.map((book) => (
              <Link key={book.id} to={`/catalog/${book.id}`} aria-label={book.title}>
                <BookCover book={book} />
              </Link>
            ))}
          </div>
        }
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

        <section className={ui.section}>
          <div className={ui.sectionHead}>
            <h2 className={ui.sectionTitle}>Latest Catalog</h2>
            <div className={styles.headActions}>
              <Link to="/catalog" className={ui.textLink}>
                Lihat Semua Katalog <ChevronRightIcon size={15} />
              </Link>
              <ViewToggle view={view} onChange={setView} />
            </div>
          </div>

          {filteredBooks.length === 0 ? (
            <p className={ui.empty}>Tidak ada buku terbaru yang cocok. Tekan Cari Buku untuk mencari di seluruh katalog.</p>
          ) : (
            <BookGrid books={filteredBooks} view={view} />
          )}
        </section>

        {events.length > 0 && (
          <section className={ui.section}>
            <div className={ui.sectionHead}>
              <h2 className={ui.sectionTitle}>Event &amp; News</h2>
            </div>
            <div className={styles.events}>
              {events.map((ev) => (
                <EventCard key={ev.id} event={ev} />
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
