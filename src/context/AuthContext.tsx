import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import * as api from "../lib/api";
import { resolveMode } from "../lib/mode";
import type { User } from "../lib/types";

interface AuthState {
  user: User | null;
  booting: boolean;
  privacy: boolean;
  togglePrivacy: () => void;
  login: (username: string, password: string) => Promise<User>;
  loginWithPasskey: () => Promise<User>;
  logout: () => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [booting, setBooting] = useState(true);
  const [privacy, setPrivacy] = useState(() => localStorage.getItem("nabd_privacy") === "1");

  useEffect(() => {
    let alive = true;
    (async () => {
      await resolveMode();
      const u = await api.me().catch(() => null);
      if (!alive) return;
      setUser(u);
      setBooting(false);
    })();
    return () => {
      alive = false;
    };
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const u = await api.login(username, password);
    setUser(u);
    return u;
  }, []);

  const loginWithPasskey = useCallback(async () => {
    const u = await api.passkeyLogin();
    setUser(u);
    return u;
  }, []);

  const logout = useCallback(async () => {
    await api.logout();
    setUser(null);
  }, []);

  const togglePrivacy = useCallback(() => {
    setPrivacy((p) => {
      localStorage.setItem("nabd_privacy", p ? "0" : "1");
      return !p;
    });
  }, []);

  return <Ctx.Provider value={{ user, booting, privacy, togglePrivacy, login, loginWithPasskey, logout }}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth خارج المزود");
  return v;
}
