"use client";
import { useEffect, useState } from "react";

/** Favourite dishes (heart), kept in this browser. */
const KEY = "hotel.favs";
const read = (): string[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? "[]"); } catch { return []; } };

export function useFavs() {
  const [favs, setFavs] = useState<string[]>([]);
  useEffect(() => {
    setFavs(read());
    const f = () => setFavs(read());
    window.addEventListener("hotel:favs", f);
    return () => window.removeEventListener("hotel:favs", f);
  }, []);
  const toggle = (id: string) => {
    const next = read().includes(id) ? read().filter((x) => x !== id) : [...read(), id];
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* ignore */ }
    window.dispatchEvent(new Event("hotel:favs"));
  };
  return { favs, isFav: (id: string) => favs.includes(id), toggle };
}
