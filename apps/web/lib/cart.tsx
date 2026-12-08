"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Dish } from "./types";

/**
 * Cart + delivery spot, saved in this browser.
 * Prices here are only for the cart bar; the server recalculates the bill from the menu every time.
 */
export interface Spot { lat: number; lng: number; label: string; addressId?: string | null }
interface Line { qty: number; dish: Pick<Dish, "id" | "name" | "price" | "isVeg"> }

interface CartCtx {
  spot: Spot | null;
  setSpot: (s: Spot | null) => void;
  lines: Record<string, Line>;
  count: number;
  estTotal: number;
  qty: (id: string) => number;
  add: (d: Line["dish"]) => void;
  setQty: (id: string, q: number) => void;
  clear: () => void;
  items: { itemId: string; qty: number }[];
  /** Checkout choices that survive moving between My Cart and Payment. */
  coupon: string | null; setCoupon: (c: string | null) => void;
  tip: number; setTip: (t: number) => void;
  note: string; setNote: (n: string) => void;
  /** After an order is placed: empty cart, forget coupon/tip/note. */
  reset: () => void;
  ready: boolean;
}

const KEY = "hotel.cart.v1";
const Ctx = createContext<CartCtx | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [spot, setSpot] = useState<Spot | null>(null);
  const [lines, setLines] = useState<Record<string, Line>>({});
  const [coupon, setCoupon] = useState<string | null>(null);
  const [tip, setTip] = useState(0);
  const [note, setNote] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? "{}");
      setSpot(s.spot ?? null);
      setLines(s.lines ?? {});
      setCoupon(s.coupon ?? null);
      setTip(s.tip ?? 0);
      setNote(s.note ?? "");
    } catch { /* ignore */ }
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready) return;
    try { localStorage.setItem(KEY, JSON.stringify({ spot, lines, coupon, tip, note })); } catch { /* ignore */ }
  }, [spot, lines, coupon, tip, note, ready]);

  const setQty = useCallback((id: string, q: number) => {
    setLines((l) => {
      const n = { ...l };
      if (q <= 0) delete n[id];
      else if (n[id]) n[id] = { ...n[id], qty: Math.min(20, q) };
      return n;
    });
  }, []);
  const add = useCallback((d: Line["dish"]) => {
    setLines((l) => ({ ...l, [d.id]: { dish: { id: d.id, name: d.name, price: d.price, isVeg: d.isVeg }, qty: Math.min(20, (l[d.id]?.qty ?? 0) + 1) } }));
  }, []);

  const value = useMemo<CartCtx>(() => {
    const all = Object.values(lines);
    return {
      spot, setSpot, lines, ready, add, setQty, coupon, setCoupon, tip, setTip, note, setNote,
      reset: () => { setLines({}); setCoupon(null); setTip(0); setNote(""); },
      count: all.reduce((a, l) => a + l.qty, 0),
      estTotal: all.reduce((a, l) => a + l.qty * l.dish.price, 0),
      qty: (id) => lines[id]?.qty ?? 0,
      clear: () => setLines({}),
      items: all.map((l) => ({ itemId: l.dish.id, qty: l.qty })),
    };
  }, [spot, lines, ready, add, setQty, coupon, tip, note]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useCart outside CartProvider");
  return c;
}
