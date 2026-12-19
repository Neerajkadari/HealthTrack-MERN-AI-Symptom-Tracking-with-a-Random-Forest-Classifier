import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, session, setExpiredHandler, type User } from "./api";

interface Ctx {
  user: User | null;
  flash: string | null;
  setFlash: (m: string | null) => void;
  signIn: (email: string, password: string) => Promise<User>;
  signOut: () => Promise<void>;
}
const AuthCtx = createContext<Ctx>(null as unknown as Ctx);
export const useAuth = () => useContext(AuthCtx);

export function homeFor(role: string) { return role === "doctor" ? "/doctor" : role === "admin" ? "/admin" : "/patient"; }

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(session.token() ? session.user() : null);
  const [flash, setFlash] = useState<string | null>(null);

  useEffect(() => {
    setExpiredHandler((msg) => { setUser(null); setFlash(msg.includes("expired") ? "Your session expired. Please sign in again." : msg); });
    if (session.token()) {  // validate stored session on load
      api<User>("/api/auth/me").then(setUser).catch(() => { /* handler clears on 401 */ });
    }
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const r = await api<{ access_token: string; user: User }>("/api/auth/login", { method: "POST", body: { email, password }, auth: false });
    session.save(r.access_token, r.user);
    setUser(r.user);
    setFlash(null);
    return r.user;
  }, []);

  const signOut = useCallback(async () => {
    try { await api("/api/auth/logout", { method: "POST" }); } catch { /* token may already be invalid */ }
    session.clear();
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, flash, setFlash, signIn, signOut }), [user, flash, signIn, signOut]);
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}
