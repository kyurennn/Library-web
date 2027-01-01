import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import styles from "./UserLayout.module.css";
import ui from "../features/user/components/ui.module.css";
import { BookIcon } from "../features/user/components/icons";
import { useAuth } from "../features/auth/AuthContext";

const NAV_ITEMS = [
  { to: "/", label: "Home", end: true },
  { to: "/catalog", label: "Catalog" },
  { to: "/services", label: "Services & Facilities" },
];

const Brand = ({ onClick }) => (
  <Link to="/" className={styles.brand} onClick={onClick}>
    <span className={styles.brandMark}>
      <BookIcon size={20} />
    </span>
    Athenaeum Digital
  </Link>
);

export default function UserLayout() {
  const [open, setOpen] = useState(false);
  const { user } = useAuth();
  const { pathname } = useLocation();
  const close = () => setOpen(false);
  const initials = user.name
    .split(" ")
    .map((n) => n[0])
    .slice(0, 2)
    .join("");

  // Halaman baru selalu dimulai dari atas
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={`${ui.container} ${styles.bar}`}>
          <Brand onClick={close} />

          <nav className={`${styles.nav} ${open ? styles.navOpen : ""}`} aria-label="Navigasi utama">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={close}
                className={({ isActive }) => `${styles.link} ${isActive ? styles.linkActive : ""}`}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <NavLink
            to="/profile"
            className={({ isActive }) => `${styles.profile} ${isActive ? styles.profileActive : ""}`}
            onClick={close}
          >
            {user.avatar ? (
              <img className={styles.avatar} src={user.avatar} alt="" />
            ) : (
              <span className={styles.avatar} aria-hidden="true">{initials}</span>
            )}
            <span className={styles.profileText}>
              <strong>{user.name}</strong>
              <span>Member Reader</span>
            </span>
          </NavLink>

          <button
            type="button"
            className={styles.burger}
            aria-label="Menu"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            <span />
            <span />
            <span />
          </button>
        </div>
      </header>

      <div className={styles.content}>
        <Outlet />
      </div>

      <footer className={styles.footer}>
        <div className={`${ui.container} ${styles.footerRow}`}>
          <Brand />
          <nav className={styles.footerNav} aria-label="Navigasi bawah">
            {NAV_ITEMS.map((item) => (
              <Link key={item.to} to={item.to}>{item.label}</Link>
            ))}
            <Link to="/profile">Profil Saya</Link>
          </nav>
          <p>© 2026 Athenaeum Digital</p>
        </div>
      </footer>
    </div>
  );
}
