import styles from "./SearchPanel.module.css";
import ui from "./ui.module.css";
import { SearchIcon, UserIcon } from "./icons";

/** Pencarian judul, penulis, dan kategori (beranda & katalog) */
export default function SearchPanel({ query, onQuery, author, onAuthor, categories, category, onCategory, onSubmit }) {
  return (
    <section className={`${ui.panel} ${styles.panel}`} aria-label="Cari buku">
      <form className={styles.row} role="search" onSubmit={onSubmit}>
        <label className={styles.input}>
          <SearchIcon />
          <input
            type="text"
            className={ui.control}
            aria-label="Judul, topik, atau kata kunci"
            placeholder="Cari judul buku, topik, atau kata kunci..."
            value={query}
            onChange={(e) => onQuery(e.target.value)}
          />
        </label>
        <label className={styles.input}>
          <UserIcon />
          <input
            type="text"
            className={ui.control}
            aria-label="Nama penulis"
            placeholder="Nama penulis..."
            value={author}
            onChange={(e) => onAuthor(e.target.value)}
          />
        </label>
        <button type="submit" className={`${ui.btn} ${ui.primary}`}>
          Cari Buku
        </button>
      </form>

      <div className={styles.chips} role="group" aria-label="Kategori">
        {categories.map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={c === category}
            className={`${ui.chip} ${c === category ? ui.chipActive : ""}`}
            onClick={() => onCategory(c)}
          >
            {c}
          </button>
        ))}
      </div>
    </section>
  );
}
