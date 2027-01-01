import { Link } from "react-router-dom";
import styles from "./BookGrid.module.css";
import BookCover from "./BookCover";
import { GridIcon, ListIcon } from "./icons";

const VIEWS = [
  ["grid", "Tampilan grid", GridIcon],
  ["list", "Tampilan list", ListIcon],
];

export function ViewToggle({ view, onChange }) {
  return (
    <div className={styles.toggle}>
      {VIEWS.map(([key, label, ViewIcon]) => (
        <button key={key} type="button" aria-label={label} aria-pressed={view === key} onClick={() => onChange(key)}>
          <ViewIcon size={18} />
        </button>
      ))}
    </div>
  );
}

/** Rak buku; view: "grid" | "list" */
export default function BookGrid({ books, view = "grid" }) {
  return (
    <div className={view === "grid" ? styles.grid : styles.list}>
      {books.map((book) => (
        <Link key={book.id} to={`/catalog/${book.id}`} className={styles.card}>
          <div className={styles.cover}>
            <BookCover book={book} />
          </div>
          <div className={styles.info}>
            <h3>{book.title}</h3>
            <p>{book.author}</p>
            <span>{book.category}</span>
          </div>
        </Link>
      ))}
    </div>
  );
}
