import { useState, useEffect } from "react";
import styles from "./services.module.css";
import { useFetch } from "../../../hooks/useFetch";
import DataState from "../../../components/DataState";
import { isApiMode } from "../../../api/client";
import { createReservation, getMyReservations, getRooms } from "../../../api/library";
import imgPribadi from "../../../assets/ruangan/ruangan-pribadi.jpg";
import imgMeeting from "../../../assets/ruangan/ruangan-meeting.jpg";

/* ---------- ICONS & DECORATIONS ---------- */
const LocationIcon = () => (
  <svg className={styles.metaIcon} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 21s-8-4.5-8-11.8A8 8 0 0 1 12 2a8 8 0 0 1 8 7.2c0 7.3-8 11.8-8 11.8z" />
    <circle cx="12" cy="10" r="3" />
  </svg>
);

const UserIcon = () => (
  <svg className={styles.metaIcon} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="7" r="4" />
    <path d="M5.5 21a6.5 6.5 0 0 1 13 0" />
  </svg>
);

const UsersIcon = () => (
  <svg className={styles.metaIcon} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
  </svg>
);

const ContourDeco = () => (
  <svg className={styles.bannerDecoSvg} viewBox="0 0 240 240" fill="none">
    <circle cx="210" cy="30" r="75" stroke="rgba(255,255,255,0.22)" strokeWidth="1.5" />
    <circle cx="210" cy="30" r="120" stroke="rgba(255,255,255,0.18)" strokeWidth="1.5" />
    <circle cx="210" cy="30" r="165" stroke="rgba(255,255,255,0.14)" strokeWidth="1.5" />
  </svg>
);

/* ---------- STATIC DATA ---------- */
const TIME_SLOTS = ["08.00–10.00", "10.00–12.00", "13.00–15.00", "15.00–17.00"];

const ROOMS = [
  {
    id: "pribadi",
    bannerImg: imgPribadi,
    bannerTitle: "RUANGAN PRIBADI",
    bannerSub: "LANTAI 2 · ZONA TENANG",
    category: "BELAJAR MANDIRI",
    title: "Ruangan Pribadi",
    location: "Lantai 2, Zona Tenang",
    capacity: "Kapasitas 1 orang",
    facilities: ["AC", "Colokan", "Kedap suara", "Lampu baca"],
    bookedSlot: "15.00–17.00",
  },
  {
    id: "meeting",
    bannerImg: imgMeeting,
    bannerTitle: "RUANGAN MEETING",
    bannerSub: "LANTAI 3 · SAYAP BARAT",
    category: "DISKUSI KELOMPOK",
    title: "Ruangan Meeting",
    location: "Lantai 3, Sayap Barat",
    capacity: "Kapasitas 5 orang atau lebih",
    isGroup: true,
    facilities: ["Proyektor", "Whiteboard", "AC", "Colokan"],
    bookedSlot: "13.00–15.00",
  },
];

const STATUS_BADGE = {
  "Menunggu persetujuan": styles.badgePending,
  "Disetujui": styles.badgeApproved,
  "Ditolak": styles.badgeRejected,
};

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
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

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
      <div className={styles.container}>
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
    <div className={styles.container}>
      {/* Header & Stats */}
      <section className={styles.headerSection}>
        <div className={styles.headerText}>
          <h1 className={styles.title}>Services & Facilities</h1>
          <p className={styles.subtitle}>
            Ajukan reservasi ruangan pribadi untuk 1 orang atau ruangan meeting untuk 5 orang atau lebih.
            Setiap pengajuan ditinjau dan disetujui admin sebelum sesi dimulai.
          </p>
        </div>

        <div className={styles.statsCard}>
          <div className={styles.statCol}>
            <span className={styles.statLabel}>JENIS RUANGAN</span>
            <span className={styles.statValue}>2 Jenis</span>
          </div>
          <div className={styles.statDivider} />
          <div className={styles.statCol}>
            <span className={styles.statLabel}>{isApiMode ? "SESI PER HARI" : "SESI TERSEDIA HARI INI"}</span>
            <span className={styles.statValue}>{isApiMode ? slots.length : 6} Sesi</span>
          </div>
        </div>
      </section>

      {/* Sub-bar */}
      <div className={styles.filterBar}>
        <span className={styles.filterText}>Menampilkan ruangan yang tersedia:</span>
      </div>

      {/* Room Cards Grid */}
      <section className={styles.cardsGrid}>
        {ROOMS.map((room) => {
          const activeSlot = selectedSlots[room.id];

          return (
            <div key={room.id} className={styles.card}>
              <div
                className={styles.banner}
                style={{
                  backgroundImage: `url(${room.bannerImg})`,
                  backgroundSize: "cover",
                  backgroundPosition: "center",
                }}
              >
                <div className={styles.bannerOverlay} />
                <ContourDeco />
                <div className={styles.bannerContent}>
                  <h2 className={styles.bannerTitle}>{room.bannerTitle}</h2>
                  <p className={styles.bannerSub}>{room.bannerSub}</p>
                </div>
              </div>

              <div className={styles.cardBody}>
                <span className={styles.categoryTag}>{room.category}</span>
                <h3 className={styles.roomTitle}>{room.title}</h3>

                <div className={styles.metaList}>
                  <div className={styles.metaRow}>
                    <LocationIcon />
                    <span>{room.location}</span>
                  </div>
                  <div className={styles.metaRow}>
                    {room.isGroup ? <UsersIcon /> : <UserIcon />}
                    <span>{room.capacity}</span>
                  </div>
                </div>

                <div className={styles.chipList}>
                  {room.facilities.map((fac) => (
                    <span key={fac} className={styles.chip}>
                      {fac}
                    </span>
                  ))}
                </div>

                <div className={styles.sessionSection}>
                  <div className={styles.sessionLabel}>PILIH SESI JADWAL:</div>
                  <div className={styles.slotGrid}>
                    {slots.map(({ value, label: time }) => {
                      // Mode API: bentrok diperiksa server saat diajukan.
                      const isBooked = !isApiMode && time === room.bookedSlot;
                      const isSelected = activeSlot === value;

                      return (
                        <button
                          key={value}
                          type="button"
                          disabled={isBooked}
                          onClick={() => handleSelectSlot(room.id, value)}
                          className={`${styles.slotBtn} ${isSelected ? styles.slotBtnSelected : ""} ${isBooked ? styles.slotBtnBooked : ""
                            }`}
                          title={isBooked ? "Sesi sudah dipesan" : `Pilih sesi ${time}`}
                        >
                          {time}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {isApiMode && (
                  <div className={styles.bookingFields}>
                    <label>
                      Ruangan
                      <select value={formOf(room.id).roomId} onChange={(e) => setField(room.id, "roomId", e.target.value)}>
                        {roomsOfType(room.id).map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name} ({r.capacityMin === r.capacityMax ? r.capacityMax : `${r.capacityMin}–${r.capacityMax}`} orang)
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Tanggal
                      <input
                        type="date"
                        min={daysFromToday(0)}
                        value={formOf(room.id).date}
                        onChange={(e) => setField(room.id, "date", e.target.value)}
                      />
                    </label>
                    {room.isGroup && (
                      <label>
                        Jumlah peserta
                        <input
                          type="number"
                          min="1"
                          value={formOf(room.id).people}
                          onChange={(e) => setField(room.id, "people", e.target.value)}
                        />
                      </label>
                    )}
                    <label>
                      Keperluan
                      <input
                        type="text"
                        value={formOf(room.id).purpose}
                        onChange={(e) => setField(room.id, "purpose", e.target.value)}
                      />
                    </label>
                  </div>
                )}

                {notices[room.id] && (
                  <p
                    role="status"
                    className={`${styles.bookingNotice} ${notices[room.id].type === "error" ? styles.bookingError : ""}`}
                  >
                    {notices[room.id].text}
                  </p>
                )}

                <button
                  type="button"
                  className={styles.submitBtn}
                  disabled={busy === room.id}
                  onClick={isApiMode ? () => handleSubmit(room.id) : undefined}
                >
                  Ajukan Reservasi
                </button>
              </div>
            </div>
          );
        })}
      </section>

      {/* Bottom Section */}
      <section className={styles.bottomGrid}>
        <div className={styles.infoCard}>
          <h2 className={styles.infoCardTitle}>Reservasi Saya</h2>
          <div className={styles.reservationList}>
            {myReservations.length === 0 && <p className={styles.resSchedule}>Belum ada reservasi.</p>}
            {myReservations.map((res) => (
              <div key={res.id} className={styles.reservationItem}>
                <div className={styles.resLeft}>
                  <div className={styles.resRoomName}>{res.room}</div>
                  <div className={styles.resSchedule}>{res.schedule}</div>
                </div>
                <span className={`${styles.badge} ${STATUS_BADGE[res.status]}`}>{res.status}</span>
              </div>
            ))}
          </div>
        </div>

        <div className={styles.infoCard}>
          <h2 className={styles.infoCardTitle}>Ketentuan Reservasi</h2>
          <div className={styles.rulesList}>
            {TERMS.map((term) => (
              <div key={term.title} className={styles.ruleItem}>
                <h3 className={styles.ruleHeading}>{term.title}</h3>
                <p className={styles.ruleDesc}>{term.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
