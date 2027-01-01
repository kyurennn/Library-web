import { useMemo, useState } from "react";
import styles from "./book-manager.module.css";
import own from "./news-manager.module.css";
import table from "../../../components/DataTable.module.css";
import DataState from "../../../components/DataState";
import Pagination from "../../../components/Pagination";
import { useFetch } from "../../../hooks/useFetch";
import { usePagination } from "../../../hooks/usePagination";
import { createEvent, deleteEvent, getEvents, updateEvent } from "../../../api/library";
import { newsImage } from "../../../assets/images";

const EMPTY_FORM = {
  title: "",
  description: "",
  tag: "",
  dateLabel: "",
  badge: "",
  meta: "",
  footerText: "",
  imageUrl: "",
  actionLabel: "Baca Selengkapnya",
  actionType: "link",
  isPrimary: false,
};

const REQUIRED = {
  title: "Judul wajib diisi.",
  description: "Deskripsi wajib diisi.",
  tag: "Kategori wajib diisi.",
  dateLabel: "Tanggal wajib diisi.",
  actionLabel: "Teks tombol wajib diisi.",
};

const toForm = (event) => ({
  title: event.title,
  description: event.desc,
  tag: event.tag,
  dateLabel: event.date,
  badge: event.badge ?? "",
  meta: event.meta ?? "",
  footerText: event.footerText ?? "",
  imageUrl: event.imageUrl ?? "",
  actionLabel: event.action.label,
  actionType: event.action.type,
  isPrimary: Boolean(event.action.primary),
});

/** Isian form -> body API; kolom opsional yang kosong dikirim null. */
function toBody(form) {
  const body = Object.fromEntries(
    Object.entries(form).map(([key, value]) => [key, typeof value === "string" ? value.trim() : value]),
  );
  for (const key of ["badge", "meta", "footerText", "imageUrl"]) body[key] ||= null;
  return body;
}

function validate(form) {
  const errors = {};
  for (const [key, message] of Object.entries(REQUIRED)) {
    if (!form[key].trim()) errors[key] = message;
  }
  const url = form.imageUrl.trim();
  if (url && !/^https?:\/\/\S+$/.test(url)) errors.imageUrl = "URL gambar harus diawali http:// atau https://.";
  return errors;
}

// Urutan sama dengan beranda: yang utama di atas, lalu sesuai urutan ditambahkan
const sortEvents = (list) =>
  [...list].sort((a, b) => Number(Boolean(b.action.primary)) - Number(Boolean(a.action.primary)) || a.id - b.id);

function Field({ id, label, error, children }) {
  return (
    <div className={styles.formGroup}>
      <label className={styles.formLabel} htmlFor={id}>{label}</label>
      {children}
      {error && <span id={`${id}-error`} className={styles.formErrorText}>{error}</span>}
    </div>
  );
}

function EventForm({ event, onClose, onSaved }) {
  const [form, setForm] = useState(() => (event ? toForm(event) : EMPTY_FORM));
  const [errors, setErrors] = useState({});
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const inputProps = (key, maxLength) => ({
    id: `news-${key}`,
    className: `${styles.formInput} ${errors[key] ? styles.inputError : ""}`,
    value: form[key],
    maxLength,
    "aria-invalid": Boolean(errors[key]),
    "aria-describedby": errors[key] ? `news-${key}-error` : undefined,
    onChange: (e) => setField(key, e.target.value),
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setActionError("Periksa kembali kolom yang ditandai.");
      return;
    }

    setBusy(true);
    setActionError("");
    try {
      onSaved(event ? await updateEvent(event, toBody(form)) : await createEvent(toBody(form)));
    } catch (err) {
      setActionError(err.message);
      setBusy(false);
    }
  };

  const preview = newsImage(form.imageUrl.trim()) ?? newsImage(event?.imageKey ?? (event?.imageUrl ? null : event?.image));

  return (
    <div className={styles.modalBackdrop}>
      <div className={`${styles.modalBox} ${own.formBox}`} role="dialog" aria-modal="true" aria-labelledby="news-form-title">
        <div className={styles.modalHeader}>
          <h2 id="news-form-title" className={styles.modalTitle}>{event ? "Edit News & Event" : "Tambah News & Event"}</h2>
          <button type="button" className={styles.closeBtn} aria-label="Tutup" onClick={onClose} disabled={busy}>✕</button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className={styles.modalBody}>
            <Field id="news-title" label="Judul" error={errors.title}>
              <input type="text" autoFocus placeholder="Contoh: Bedah Buku Laskar Pelangi" {...inputProps("title", 150)} />
            </Field>

            <Field id="news-description" label="Deskripsi" error={errors.description}>
              <textarea rows={3} placeholder="Ringkasan singkat untuk beranda" {...inputProps("description", 1000)} />
            </Field>

            <div className={styles.grid2Col}>
              <Field id="news-tag" label="Kategori" error={errors.tag}>
                <input type="text" placeholder="Contoh: BEDAH SASTRA" {...inputProps("tag", 40)} />
              </Field>
              <Field id="news-dateLabel" label="Tanggal" error={errors.dateLabel}>
                <input type="text" placeholder="Contoh: 24 OKT • 14:00 WIB" {...inputProps("dateLabel", 60)} />
              </Field>
              <Field id="news-badge" label="Label (opsional)">
                <input type="text" placeholder="Contoh: Hybrid" {...inputProps("badge", 30)} />
              </Field>
              <Field id="news-meta" label="Keterangan (opsional)">
                <input type="text" placeholder="Contoh: 18 Kuota Tersisa" {...inputProps("meta", 60)} />
              </Field>
            </div>

            <Field id="news-imageUrl" label="URL gambar (opsional)" error={errors.imageUrl}>
              <input type="url" placeholder="https://contoh.com/acara.jpg" {...inputProps("imageUrl", 500)} />
              {preview && <img key={preview} className={own.preview} src={preview} alt="Pratinjau gambar" />}
            </Field>

            <div className={styles.grid2Col}>
              <Field id="news-actionLabel" label="Teks tombol" error={errors.actionLabel}>
                <input type="text" {...inputProps("actionLabel", 30)} />
              </Field>
              <Field id="news-actionType" label="Bentuk tombol">
                <select {...inputProps("actionType")}>
                  <option value="link">Tautan teks</option>
                  <option value="button">Tombol</option>
                </select>
              </Field>
            </div>

            <Field id="news-footerText" label="Catatan bawah (opsional)">
              <input type="text" placeholder="Contoh: Warta Riset" {...inputProps("footerText", 60)} />
            </Field>

            <label className={own.check}>
              <input type="checkbox" checked={form.isPrimary} onChange={(e) => setField("isPrimary", e.target.checked)} />
              Jadikan utama (tampil paling atas di beranda)
            </label>

            {actionError && <span className={styles.formErrorText} role="alert">{actionError}</span>}
          </div>

          <div className={styles.modalFooter}>
            <button type="button" className={styles.cancelBtn} onClick={onClose} disabled={busy}>Batal</button>
            <button type="submit" className={styles.saveBtn} disabled={busy}>{busy ? "Menyimpan..." : "Simpan"}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

function DeleteDialog({ event, onClose, onDeleted }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const handleDelete = async () => {
    setBusy(true);
    setError("");
    try {
      await deleteEvent(event.id);
      onDeleted(event.id);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className={styles.modalBackdrop}>
      <div className={styles.modalBox} role="alertdialog" aria-modal="true" aria-labelledby="news-delete-title">
        <div className={styles.modalHeader}>
          <h2 id="news-delete-title" className={styles.modalTitle}>Hapus News &amp; Event</h2>
        </div>
        <div className={styles.modalBody}>
          <p className={own.confirm}>
            Yakin ingin menghapus <strong>"{event.title}"</strong>? Tindakan ini tidak dapat dibatalkan.
          </p>
          {error && <span className={styles.formErrorText} role="alert">{error}</span>}
        </div>
        <div className={styles.modalFooter}>
          <button type="button" autoFocus className={styles.cancelBtn} onClick={onClose} disabled={busy}>Batal</button>
          <button type="button" className={styles.confirmDeleteBtn} onClick={handleDelete} disabled={busy}>
            {busy ? "Menghapus..." : "Hapus"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function NewsManager() {
  const { data, loading, error, reload } = useFetch(getEvents);
  const [changed, setChanged] = useState(null); // daftar setelah ada perubahan di halaman ini
  const [searchTerm, setSearchTerm] = useState("");
  const [modal, setModal] = useState(null); // { type: "form" | "delete", event? }

  const events = useMemo(() => changed ?? sortEvents(data ?? []), [changed, data]);
  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return events;
    return events.filter((e) => [e.title, e.tag, e.date, e.desc].some((text) => text.toLowerCase().includes(q)));
  }, [events, searchTerm]);
  const pagination = usePagination(filtered, searchTerm);

  const handleSaved = (saved) => {
    setChanged(sortEvents([...events.filter((e) => e.id !== saved.id), saved]));
    setModal(null);
  };
  const handleDeleted = (id) => {
    setChanged(events.filter((e) => e.id !== id));
    setModal(null);
  };

  if (loading || error) {
    return <DataState loading={loading} error={error} onRetry={reload} label="Memuat news & events..." />;
  }

  return (
    <div className={styles.container}>
      <section className={styles.contentCard}>
        <div className={styles.headerRow}>
          <div className={styles.titleArea}>
            <h1 className={styles.title}>News &amp; Events</h1>
            <p className={styles.subtitle}>Kelola acara dan berita yang tampil di beranda anggota.</p>
          </div>
          <button type="button" className={styles.addBtn} onClick={() => setModal({ type: "form" })}>
            + Tambah News &amp; Event
          </button>
        </div>

        <div className={styles.searchWrapper}>
          <svg
            className={styles.searchIcon}
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.35-4.35" />
          </svg>
          <input
            type="search"
            className={styles.searchInput}
            aria-label="Cari news & events"
            placeholder="Cari judul, kategori, atau tanggal..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <div className={table.card}>
          <div className={table.scroll}>
            <table className={`${table.table} ${own.table}`}>
              <thead>
                <tr>
                  <th className={table.no}>No</th>
                  <th>Gambar</th>
                  <th>Judul</th>
                  <th>Kategori</th>
                  <th>Tanggal</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={6}>
                      <div className={styles.emptyState}>
                        <p className={styles.emptyTitle}>{searchTerm.trim() ? "Tidak ditemukan" : "Belum ada news & events"}</p>
                        <p className={styles.emptyText}>
                          {searchTerm.trim()
                            ? `Tidak ada data yang sesuai dengan pencarian "${searchTerm}".`
                            : "Tambahkan yang pertama supaya tampil di beranda anggota."}
                        </p>
                      </div>
                    </td>
                  </tr>
                )}
                {pagination.rows.map((event, index) => {
                  const image = newsImage(event.image);
                  return (
                    <tr key={event.id}>
                      <td className={table.no}>{pagination.start + index + 1}</td>
                      <td><div className={own.thumb}>{image && <img src={image} alt="" />}</div></td>
                      <td className={own.titleCell}>
                        <strong>{event.title}</strong>
                        {event.action.primary && <span className={own.primary}>Utama</span>}
                        <p>{event.desc}</p>
                      </td>
                      <td><span className={styles.shelfTag}>{event.tag}</span></td>
                      <td className={own.date}>{event.date}</td>
                      <td className={styles.actionsCell}>
                        <button
                          type="button"
                          className={styles.editBtn}
                          aria-label={`Edit ${event.title}`}
                          onClick={() => setModal({ type: "form", event })}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className={styles.deleteBtn}
                          aria-label={`Hapus ${event.title}`}
                          onClick={() => setModal({ type: "delete", event })}
                        >
                          Hapus
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination pagination={pagination} unit="data" totalAll={events.length} />
        </div>
      </section>

      {modal?.type === "form" && <EventForm event={modal.event} onClose={() => setModal(null)} onSaved={handleSaved} />}
      {modal?.type === "delete" && (
        <DeleteDialog event={modal.event} onClose={() => setModal(null)} onDeleted={handleDeleted} />
      )}
    </div>
  );
}
