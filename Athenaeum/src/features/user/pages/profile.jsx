import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import styles from "./profile.module.css";
import ui from "../components/ui.module.css";
import PageHero from "../components/PageHero";
import { BookIcon } from "../components/icons";
import { useAuth } from "../../auth/AuthContext";
import { isApiMode } from "../../../api/client";
import { changePassword, getMe, updateMe } from "../../../api/library";

import MF from "../../../assets/profile/MF.jpg";
import imgRuangan from "../../../assets/ruangan/ruangan-pribadi.jpg";

const fmtJoined = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric" });

const MOCK_USER = {
  name: "Kane Fukukitaru",
  email: "kane@email.com",
  memberId: "LIB-2026-0142",
  role: "Anggota",
  badge: "Member Reader",
  joinedAt: "12 Agustus 2026",
  avatar: MF,
};

const MIN_PASSWORD = 8;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function Field({ label, ...input }) {
  return (
    <label className={ui.field}>
      {label}
      <input className={ui.control} {...input} />
    </label>
  );
}

function Notice({ status }) {
  if (!status) return null;
  return (
    <p role="status" className={`${ui.notice} ${status.type === "error" ? ui.noticeError : ""}`}>
      {status.text}
    </p>
  );
}

export default function Profile() {
  const navigate = useNavigate();
  const { user, logout, updateUser } = useAuth();
  const USER = isApiMode
    ? {
        ...MOCK_USER,
        name: user.name,
        email: user.email,
        memberId: user.memberCode ?? "-",
        joinedAt: user.joinedAt ? fmtJoined.format(new Date(user.joinedAt)) : "-",
        avatar: user.avatar,
      }
    : MOCK_USER;

  const [saved, setSaved] = useState({ name: USER.name, email: USER.email });
  const [name, setName] = useState(USER.name);
  const [email, setEmail] = useState(USER.email);

  // Segarkan profil dari server; bila gagal, data sesi tetap dipakai.
  useEffect(() => {
    if (!isApiMode) return;
    const controller = new AbortController();
    getMe(controller.signal)
      .then((me) => {
        setSaved({ name: me.name, email: me.email });
        setName(me.name);
        setEmail(me.email);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  const [profileStatus, setProfileStatus] = useState(null);

  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [repeatPw, setRepeatPw] = useState("");
  const [passwordStatus, setPasswordStatus] = useState(null);

  const handleProfileSubmit = async (e) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanEmail = email.trim();

    if (!cleanName) {
      setProfileStatus({ type: "error", text: "Nama lengkap tidak boleh kosong." });
      return;
    }
    if (!EMAIL_PATTERN.test(cleanEmail)) {
      setProfileStatus({ type: "error", text: "Format email tidak valid." });
      return;
    }

    if (isApiMode) {
      try {
        updateUser(await updateMe({ name: cleanName, email: cleanEmail }));
      } catch (err) {
        setProfileStatus({ type: "error", text: err.message });
        return;
      }
    }

    setSaved({ name: cleanName, email: cleanEmail });
    setName(cleanName);
    setEmail(cleanEmail);
    setProfileStatus({ type: "ok", text: "Perubahan berhasil disimpan." });
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();

    if (!currentPw || !newPw || !repeatPw) {
      setPasswordStatus({ type: "error", text: "Semua kolom kata sandi wajib diisi." });
      return;
    }
    if (newPw.length < MIN_PASSWORD) {
      setPasswordStatus({ type: "error", text: `Kata sandi baru minimal ${MIN_PASSWORD} karakter.` });
      return;
    }
    if (newPw !== repeatPw) {
      setPasswordStatus({ type: "error", text: "Ulangi kata sandi baru tidak sama." });
      return;
    }
    if (newPw === currentPw) {
      setPasswordStatus({ type: "error", text: "Kata sandi baru harus berbeda dari yang lama." });
      return;
    }

    if (isApiMode) {
      try {
        await changePassword({ currentPassword: currentPw, newPassword: newPw });
      } catch (err) {
        setPasswordStatus({ type: "error", text: err.message });
        return;
      }
    }

    setCurrentPw("");
    setNewPw("");
    setRepeatPw("");
    setPasswordStatus({ type: "ok", text: "Kata sandi berhasil diubah." });
  };

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <main className={ui.main}>
      <PageHero
        ambient={<img src={USER.avatar || imgRuangan} alt="" />}
        title="Profil Saya"
        sub="Kelola data akun dan keamanan akun Anda."
        aside={
          <section className={styles.card} aria-label="Kartu anggota">
            <div className={styles.cardTop}>
              <span><BookIcon size={18} /> Athenaeum Digital</span>
              <span>{USER.badge}</span>
            </div>
            <div className={styles.cardOwner}>
              {USER.avatar ? (
                <img className={styles.avatar} src={USER.avatar} alt={`Foto ${saved.name}`} />
              ) : (
                <span className={styles.avatar} aria-hidden="true">{saved.name.slice(0, 2).toUpperCase()}</span>
              )}
              <div>
                <h2>{saved.name}</h2>
                <p>{saved.email}</p>
              </div>
            </div>
            <dl>
              <div>
                <dt>ID anggota</dt>
                <dd>{USER.memberId}</dd>
              </div>
              <div>
                <dt>Bergabung</dt>
                <dd>{USER.joinedAt}</dd>
              </div>
            </dl>
          </section>
        }
      >
        <button type="button" className={`${ui.btn} ${ui.danger} ${styles.logout}`} onClick={handleLogout}>
          Keluar
        </button>
      </PageHero>

      <div className={`${ui.container} ${styles.forms}`}>
        <section className={ui.panel}>
          <h2 className={ui.panelTitle}>Data Diri</h2>
          <p className={ui.panelSub}>Perbarui nama dan email yang terdaftar.</p>

          <form className={styles.form} onSubmit={handleProfileSubmit} noValidate>
            <Field label="Nama lengkap" type="text" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
            <Field label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            <div className={styles.pair}>
              <Field label="ID anggota" type="text" value={USER.memberId} disabled readOnly />
              <Field label="Peran" type="text" value={USER.role} disabled readOnly />
            </div>
            <Notice status={profileStatus} />
            <button type="submit" className={`${ui.btn} ${ui.primary}`}>Simpan Perubahan</button>
          </form>
        </section>

        <section className={ui.panel}>
          <h2 className={ui.panelTitle}>Ubah Kata Sandi</h2>
          <p className={ui.panelSub}>Gunakan minimal {MIN_PASSWORD} karakter.</p>

          <form className={styles.form} onSubmit={handlePasswordSubmit} noValidate>
            <Field label="Kata sandi saat ini" type="password" value={currentPw} onChange={(e) => setCurrentPw(e.target.value)} autoComplete="current-password" />
            <Field label="Kata sandi baru" type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} autoComplete="new-password" />
            <Field label="Ulangi kata sandi baru" type="password" value={repeatPw} onChange={(e) => setRepeatPw(e.target.value)} autoComplete="new-password" />
            <Notice status={passwordStatus} />
            <button type="submit" className={`${ui.btn} ${ui.primary}`}>Ubah Kata Sandi</button>
          </form>
        </section>
      </div>
    </main>
  );
}
