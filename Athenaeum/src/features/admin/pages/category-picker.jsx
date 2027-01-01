import styles from "./category-picker.module.css";

const hints = {
  "Fiksi & Sastra": "Novel, puisi, dan cerpen",
  "Sains & Rekayasa": "Ilmu alam dan teknik",
  "Filosofi & Refleksi": "Etika dan pemikiran",
  "AI & Komputer": "Pemrograman dan AI",
  "Jurnal Ilmiah": "Artikel dan hasil riset",
  "Self Help": "Pengembangan diri",
};

export default function CategoryPicker({ request, selected, onChange, disabled }) {
  const { data, loading, error, reload } = request;
  return (
    <fieldset className={styles.field} disabled={disabled}>
      <legend>Kategori koleksi</legend>
      {loading ? (
        <span role="status">Memuat kategori…</span>
      ) : error || !data?.length ? (
        <div role="alert">
          {error ? "Kategori gagal dimuat." : "Belum ada kategori."}
          <button type="button" onClick={reload}>Coba lagi</button>
        </div>
      ) : (
        <>
          <div className={styles.grid}>
            {data.map(({ id, name }) => (
              <label key={id} className={styles.card}>
                <input
                  type="radio"
                  name="categoryId"
                  value={id}
                  checked={selected?.id === id}
                  onChange={() => onChange(id)}
                />
                <span>
                  {name}
                  {hints[name] && <small>{hints[name]}</small>}
                </span>
              </label>
            ))}
          </div>
          {!selected && <span role="alert">Pilih kategori buku sebelum menyimpan.</span>}
        </>
      )}
    </fieldset>
  );
}
