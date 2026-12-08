"use client";
import { createContext, useCallback, useContext, useRef, useState } from "react";
import { cx } from "@/lib/format";

const Ctx = createContext<(msg: string) => void>(() => {});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [msg, setMsg] = useState<string | null>(null);
  const t = useRef<ReturnType<typeof setTimeout>>();
  const show = useCallback((m: string) => {
    setMsg(m);
    clearTimeout(t.current);
    t.current = setTimeout(() => setMsg(null), 2200);
  }, []);
  return (
    <Ctx.Provider value={show}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className={cx(
          "pointer-events-none fixed bottom-32 left-1/2 z-[100] -translate-x-1/2 rounded-full bg-ink px-4 py-2.5 text-sm font-semibold text-white transition-opacity",
          msg ? "opacity-100" : "opacity-0",
        )}
      >
        {msg}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
