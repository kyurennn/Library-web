import { useState } from "react";
import styles from "./services.module.css";
import ui from "../components/ui.module.css";
import PageHero from "../components/PageHero";
import { LocationIcon, UserIcon, UsersIcon } from "../components/icons";
import { useFetch } from "../../../hooks/useFetch";
import DataState from "../../../components/DataState";
import { isApiMode } from "../../../api/client";
import { createReservation, getMyReservations, getRooms } from "../../../api/library";
import imgPribadi from "../../../assets/ruangan/ruangan-pribadi.jpg";
import imgMeeting from "../../../assets/ruangan/ruangan-meeting.jpg";

/* ---------- STATIC DATA ---------- */
const TIME_SLOTS = ["08.00–10.00", "10.00–12.00", "13.00–15.00", "15.00–17.00"];

const ROOMS = [
  {
    id: "pribadi",
    bannerImg: imgPribadi,
    category: "Belajar mandiri",
    title: "Ruangan Pribadi",
    location: "Lantai 2, Zona Tenang",
    capacity: "Kapasitas 1 orang",
    facilities: ["AC", "Colokan", "Kedap suara", "Lampu baca"],
    bookedSlot: "15.00–17.00",
  },
  {
    id: "meeting",
    bannerImg: imgMeeting,
    category: "Diskusi kelompok",
    title: "Ruangan Meeting",
    location: "Lantai 3, Sayap Barat",
    capacity: "Kapasitas 5 orang atau lebih",
    isGroup: true,
    facilities: ["Proyektor", "Whiteboard", "AC", "Colokan"],
    bookedSlot: "13.00–15.00",
  },
];

const STATUS_TONE = { "Menunggu persetujuan": "amber", "Disetujui": "green", "Ditolak": "red" };

const MY_RESERVATIONS = [
  { id: 1, room: "Ruangan Meeting", schedule: "Senin, 26 Okt 2026 · 10.00–12.00", status: "Menunggu persetujuan" },
  { id: 2, room: "Ruangan Pribadi", schedule: "Rabu, 28 Okt 2026 · 13.00–15.00", status: "Disetujui" },
  { id: 3, room: "Ruangan Meeting", schedule: "Kamis, 22 Okt 2026 · 08.00–10.00", status: "Ditolak" },
];

const TERMS = [
  { title: "Persetujuan admin", desc: "Reservasi aktif setelah disetujui. Pantau statusnya di Reservasi Saya." },
  { title: "Toleransi 15 menit", desc: "Lewat dari batas ini, reservasi dibatalkan dan sesi dilepas ke anggota lain." },
  { title: "Pembatalan", desc: "Batalkan paling lambat 1 jam sebelum sesi dimulai." },
];

/* ---------- MODE API ---------- */
const ROOM_TYPE = { pribadi: "PRIVATE", meeting: "MEETING" };
const STATUS_TEXT = { PENDING: "Menunggu persetujuan", APPROVED: "Disetujui", REJECTED: "Ditolak" };
const fmtSchedule = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "short", year: "numeric" });

const toInputDate = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const daysFromToday = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return toInputDate(d);
};

const toMyReservation = (r) => ({
  id: r.id,
  room: r.room,
  schedule: `${fmtSchedule.format(new Date(`${r.date}T00:00`))} · ${r.time}`,
  status: STATUS_TEXT[r.status],
});

// Mode mock tidak memanggil apa pun.
const loadServices = isApiMode
  ? (signal) => Promise.all([getRooms(signal), getMyReservations(signal)])
  : () => Promise.resolve(null);

export default function Services() {
  const [selectedSlots, setSelectedSlots] = useState({ pribadi: null, meeting: null });

  const { data: api, error, loading, reload } = useFetch(loadServices);
  const [created, setCreated] = useState([]);
  const [forms, setForms] = useState({});
  const [notices, setNotices] = useState({});
  const [busy, setBusy] = useState(null);

  const formOf = (cardId) => ({ roomId: "", date: daysFromToday(1), people: "", purpose: "", ...forms[cardId] });
  const setField = (cardId, field, value) =>
    setForms((prev) => ({ ...prev, [cardId]: { ...prev[cardId], [field]: value } }));

  const handleSelectSlot = (roomId, time) => {
    setSelectedSlots((prev) => ({
      ...prev,
      [roomId]: prev[roomId] === time ? null : time,
    }));
  };

  if (isApiMode && (loading || error || !api)) {
    return (
      <div className={`${ui.container} ${ui.main}`}>
        <DataState loading={!error} error={error} onRetry={reload} label="Memuat ruangan..." />
      </div>
    );
  }

  const [roomData, myList] = api ?? [null, []];
  const myReservations = isApiMode ? [...created, ...myList].map(toMyReservation) : MY_RESERVATIONS;
  const slots = isApiMode
    ? roomData.timeSlots.map((t) => ({ value: t.id, label: t.label }))
    : TIME_SLOTS.map((t) => ({ value: t, label: t }));
  const roomsOfType = (cardId) => (roomData?.rooms ?? []).filter((r) => r.type === ROOM_TYPE[cardId]);

  const handleSubmit = async (cardId) => {
    const form = formOf(cardId);
    const roomId = Number(form.roomId || roomsOfType(cardId)[0]?.id);
    const slotId = selectedSlots[cardId];
    const people = Number(cardId === "pribadi" ? 1 : form.people);
    const show = (type, text) => setNotices((prev) => ({ ...prev, [cardId]: { type, text } }));

    if (!slotId) return show("error", "Pilih sesi jadwal terlebih dahulu.");
    if (!form.date) return show("error", "Tanggal wajib diisi.");
    if (!Number.isInteger(people) || people < 1) return show("error", "Jumlah peserta wajib diisi.");
    if (!form.purpose.trim()) return show("error", "Keperluan wajib diisi.");

    setBusy(cardId);
    try {
      const reservation = await createReservation({
        roomId,
        slotId,
        date: form.date,
        people,
        purpose: form.purpose.trim(),
      });
      setCreated((prev) => [reservation, ...prev]);
      setSelectedSlots((prev) => ({ ...prev, [cardId]: null }));
      setField(cardId, "purpose", "");
      show("ok", "Reservasi diajukan. Menunggu persetujuan staf.");
    } catch (err) {
      show("error", err.message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <main className={ui.main}>
      <PageHero
        ambient={<img src={imgMeeting} alt="" />}
        title="Services & Facilities"
        sub="Ajukan reservasi ruangan pribadi untuk 1 orang atau ruangan meeting untuk 5 orang atau lebih. Setiap pengajuan ditinjau dan disetujui admin sebelum sesi dimulai."
        stats={[
          { label: "Jenis ruangan", value: ROOMS.length },
          { label: isApiMode ? "Sesi per hari" : "Sesi tersedia hari ini", value: isApiMode ? slots.length : 6 },
        ]}
      />

      <div className={ui.container}>
        <section className={styles.rooms} aria-label="Ruangan yang tersedia">
          {ROOMS.map((room) => {
            const activeSlot = selectedSlots[room.id];
            const form = formOf(room.id);
            const notice = notices[room.id];

            return (
              <article key={room.id} className={styles.room}>
                <div className={styles.photo}>
                  <img src={room.bannerImg} alt="" />
                  <div>
                    <p>{room.category}</p>
                    <h2>{room.title}</h2>
                  </div>
                </div>

                <div className={styles.roomBody}>
                  <ul className={styles.facts}>
                    <li><LocationIcon size={17} /> {room.location}</li>
                    <li>{room.isGroup ? <UsersIcon size={17} /> : <UserIcon size={17} />} {room.capacity}</li>
                  </ul>

                  <div className={styles.tags}>
                    {room.facilities.map((fac) => (
                      <span key={fac} className={ui.tag}>{fac}</span>
                    ))}
                  </div>

                  <div className={styles.booking}>
                    <div className={ui.field} role="group" aria-label={`Sesi jadwal ${room.title}`}>
                      Pilih sesi jadwal
                      <div className={styles.slots}>
                        {slots.map(({ value, label: time }) => {
                          // Mode API: bentrok diperiksa server saat diajukan.
                          const isBooked = !isApiMode && time === room.bookedSlot;
                          return (
                            <button
                              key={value}
                              type="button"
                              disabled={isBooked}
                              aria-pressed={activeSlot === value}
                              onClick={() => handleSelectSlot(room.id, value)}
                              title={isBooked ? "Sesi sudah dipesan" : `Pilih sesi ${time}`}
                            >
                              {time}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {isApiMode && (
                      <div className={styles.fields}>
                        <label className={ui.field}>
                          Ruangan
                          <select className={ui.control} value={form.roomId} onChange={(e) => setField(room.id, "roomId", e.target.value)}>
                            {roomsOfType(room.id).map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.name} ({r.capacityMin === r.capacityMax ? r.capacityMax : `${r.capacityMin}–${r.capacityMax}`} orang)
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className={ui.field}>
                          Tanggal
                          <input
                            type="date"
                            className={ui.control}
                            min={daysFromToday(0)}
                            value={form.date}
                            onChange={(e) => setField(room.id, "date", e.target.value)}
                          />
                        </label>
                        {room.isGroup && (
                          <label className={ui.field}>
                            Jumlah peserta
                            <input
                              type="number"
                              className={ui.control}
                              min="1"
                              value={form.people}
                              onChange={(e) => setField(room.id, "people", e.target.value)}
                            />
                          </label>
                        )}
                        <label className={`${ui.field} ${room.isGroup ? "" : styles.wide}`}>
                          Keperluan
                          <input
                            type="text"
                            className={ui.control}
                            value={form.purpose}
                            onChange={(e) => setField(room.id, "purpose", e.target.value)}
                          />
                        </label>
                      </div>
                    )}

                    {notice && (
                      <p role="status" className={`${ui.notice} ${notice.type === "error" ? ui.noticeError : ""}`}>
                        {notice.text}
                      </p>
                    )}

                    <button
                      type="button"
                      className={`${ui.btn} ${ui.primary}`}
                      disabled={busy === room.id}
                      onClick={isApiMode ? () => handleSubmit(room.id) : undefined}
                    >
                      Ajukan Reservasi
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </section>

        <section className={`${ui.section} ${styles.bottom}`}>
          <div className={ui.panel}>
            <h2 className={ui.panelTitle}>Reservasi Saya</h2>
            {myReservations.length === 0 && <p className={styles.none}>Belum ada reservasi.</p>}
            <ul className={styles.reservations}>
              {myReservations.map((res) => (
                <li key={res.id}>
                  <div>
                    <strong>{res.room}</strong>
                    <span>{res.schedule}</span>
                  </div>
                  <span className={ui.pill} data-tone={STATUS_TONE[res.status]}>{res.status}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className={ui.panel}>
            <h2 className={ui.panelTitle}>Ketentuan Reservasi</h2>
            <dl className={styles.terms}>
              {TERMS.map((term) => (
                <div key={term.title}>
                  <dt>{term.title}</dt>
                  <dd>{term.desc}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      </div>
    </main>
  );
}
