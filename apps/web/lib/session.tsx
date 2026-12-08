"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, readTokens, SessionUser, Tokens, writeTokens } from "./api";
import { closeSocket } from "./socket";

interface SessionCtx {
  user: SessionUser | null;
  ready: boolean;
  signIn: (t: Tokens) => void;
  signOut: () => Promise<void>;
}

const Ctx = createContext<SessionCtx>({ user: null, ready: false, signIn: () => {}, signOut: async () => {} });

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const sync = () => setUser(readTokens()?.user ?? null);
    sync();
    setReady(true);
    window.addEventListener("hotel:auth", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("hotel:auth", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const signIn = useCallback((t: Tokens) => {
    closeSocket();
    writeTokens(t);
  }, []);

  const signOut = useCallback(async () => {
    const t = readTokens();
    if (t) await api("/auth/logout", { body: { refreshToken: t.refreshToken } }).catch(() => {});
    closeSocket();
    writeTokens(null);
  }, []);

  return <Ctx.Provider value={{ user, ready, signIn, signOut }}>{children}</Ctx.Provider>;
}

export const useSession = () => useContext(Ctx);
