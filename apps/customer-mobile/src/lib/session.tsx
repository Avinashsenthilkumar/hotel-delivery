import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api, onAuthChange, readTokens, writeTokens, type SessionUser, type Tokens } from "./api";
import { closeSocket } from "./socket";

interface SessionCtx {
  user: SessionUser | null;
  signIn: (t: Tokens) => void;
  signOut: () => Promise<void>;
}
const Ctx = createContext<SessionCtx>({ user: null, signIn: () => {}, signOut: async () => {} });

/** Tokens are loaded before this mounts (App waits for loadTokens), so `user` is right on first render. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(readTokens()?.user ?? null);
  useEffect(() => onAuthChange(() => setUser(readTokens()?.user ?? null)), []);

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
  return <Ctx.Provider value={{ user, signIn, signOut }}>{children}</Ctx.Provider>;
}

export const useSession = () => useContext(Ctx);
