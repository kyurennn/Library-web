import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { API_ROLE, authenticate, findUser, fromApiUser } from "./accounts";
import { UNAUTHORIZED_EVENT, clearSession as clearApiSession, isApiMode, readSession, writeSession } from "../../api/client";
import { loginRequest } from "../../api/library";

const STORAGE_KEY = "athenaeum.session";
const AuthContext = createContext(null);

function loadSession() {
  if (isApiMode) {
    const session = readSession();
    // avatar berupa alamat file hasil build, jadi dihitung ulang dan tidak diambil dari storage
    return session ? { ...session.user, avatar: findUser(session.user.username)?.avatar ?? null } : null;
  }
  try {
    const username = localStorage.getItem(STORAGE_KEY) ?? sessionStorage.getItem(STORAGE_KEY);
    return username ? findUser(username) : null;
  } catch {
    return null;
  }
}

function clearSession() {
  clearApiSession();
  try {
    localStorage.removeItem(STORAGE_KEY);
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* storage tidak tersedia */
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(loadSession);

  useEffect(() => {
    const onExpired = () => setUser(null);
    window.addEventListener(UNAUTHORIZED_EVENT, onExpired);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onExpired);
  }, []);

  const login = useCallback(async (username, password, role, remember = false) => {
    if (isApiMode) {
      clearSession();
      try {
        const res = await loginRequest({ username: username.trim(), password, role: API_ROLE[role] });
        const apiUser = fromApiUser(res.user);
        writeSession({ token: res.accessToken, user: apiUser }, remember);
        setUser(apiUser);
        return { ok: true, user: apiUser };
      } catch (err) {
        return { ok: false, error: err.message };
      }
    }

    const result = authenticate(username, password, role);
    if (!result.ok) return result;

    clearSession();
    try {
      (remember ? localStorage : sessionStorage).setItem(STORAGE_KEY, result.user.username);
    } catch {
      /* sesi tetap berlaku selama tab terbuka lewat state */
    }
    setUser(result.user);
    return result;
  }, []);

  const logout = useCallback(() => {
    clearSession();
    setUser(null);
  }, []);

  /** Perbarui data pengguna di sesi setelah profil diubah (mode API). */
  const updateUser = useCallback((apiUser) => {
    const next = fromApiUser(apiUser);
    writeSession({ ...readSession(), user: next });
    setUser(next);
  }, []);

  const value = useMemo(() => ({ user, login, logout, updateUser }), [user, login, logout, updateUser]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth harus dipakai di dalam <AuthProvider>");
  return ctx;
}
