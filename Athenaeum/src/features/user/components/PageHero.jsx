import styles from "./PageHero.module.css";
import ui from "./ui.module.css";

/*
 * Kepala halaman user: judul di atas cahaya warna dari gambar terkait.
 *
 * Props:
 *  ambient  : <img> atau <BookCover> yang diburamkan sebagai latar
 *  title, sub
 *  stats    : [{ label, value }]; pindah ke kanan bila tidak ada aside
 *  aside    : isi kolom kanan
 *  children : isi tambahan di bawah judul
 */
export default function PageHero({ ambient, title, sub, stats, aside, children }) {
  const figures = stats && (
    <dl className={styles.stats}>
      {stats.map((s) => (
        <div key={s.label}>
          <dt>{s.label}</dt>
          <dd>{s.value}</dd>
        </div>
      ))}
    </dl>
  );

  return (
    <section className={styles.hero}>
      <div className={styles.ambient} aria-hidden="true">
        {ambient}
      </div>
      <div className={`${ui.container} ${styles.inner}`}>
        <div className={styles.copy}>
          <h1>{title}</h1>
          <p>{sub}</p>
          {aside && figures}
          {children}
        </div>
        {aside ?? figures}
      </div>
    </section>
  );
}
