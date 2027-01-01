import { useState } from "react";
import styles from "./BookCover.module.css";
import { coverImage } from "../../../assets/images";

/* Posisi lingkaran pada sampul grafis */
const RINGS = {
  themePemimpi: [180, 220],
  themeUX: [175, 55],
  themeBumiManusia: [165, 70],
};

function Pattern({ theme }) {
  const [cx, cy] = RINGS[theme] ?? [170, 60];
  return (
    <svg viewBox="0 0 200 300" className={styles.pattern} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {theme === "themeOtomasi"
        ? [60, 80, 100, 120].map((x, i) => (
            <path key={x} d={`M ${x} 0 C ${x + 30} ${60 + i * 20}, ${x + 75} ${70 + i * 20}, 200 ${60 + i * 20}`} strokeOpacity={0.45 - i * 0.09} />
          ))
        : [40, 75, 115, 160].map((r, i) => <circle key={r} cx={cx} cy={cy} r={r} strokeOpacity={0.5 - i * 0.11} />)}
    </svg>
  );
}

/** Sampul buku: gambar bila ada, selain itu digambar dari judul. Mengisi lebar wadahnya. */
export default function BookCover({ book }) {
  const src = book.coverType === "graphic" ? null : coverImage(book.cover);
  const [failedSrc, setFailedSrc] = useState(null);

  if (src && failedSrc !== src) {
    return (
      <div className={styles.cover}>
        <img src={src} alt={`Sampul ${book.title}`} onError={() => setFailedSrc(src)} />
      </div>
    );
  }

  const theme = styles[book.graphicTheme] ? book.graphicTheme : "themeAntarmuka";
  return (
    <div className={styles.cover}>
      <div className={`${styles.graphic} ${styles[theme]}`}>
        <Pattern theme={theme} />
        <strong>{(book.graphicTitle ?? [book.title]).join(" ")}</strong>
        <span>{book.graphicAuthor ?? book.author}</span>
      </div>
    </div>
  );
}
