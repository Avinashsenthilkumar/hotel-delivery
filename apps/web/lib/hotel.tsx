"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "./api";
import { hexToRgbTriplet } from "./format";
import { useCart } from "./cart";
import type { Hotel } from "./types";

/**
 * Hotel settings (name, logo, colour, open/closed, charges) for every screen.
 * Server pages pass the first copy in, so the name and colour are right on first paint;
 * after that it refreshes every minute and whenever the delivery spot changes (for distance + ETA).
 */
const Ctx = createContext<{ hotel: Hotel | null; reload: () => void }>({ hotel: null, reload: () => {} });

export function HotelProvider({ initial, children }: { initial: Hotel | null; children: React.ReactNode }) {
  const [hotel, setHotel] = useState<Hotel | null>(initial);
  const { spot } = useCart();
  const reload = useCallback(() => {
    const q = spot ? `?lat=${spot.lat}&lng=${spot.lng}` : "";
    api<Hotel>(`/hotel${q}`).then(setHotel).catch(() => {});
  }, [spot]);
  useEffect(() => {
    reload();
    const t = setInterval(reload, 60_000);
    return () => clearInterval(t);
  }, [reload]);
  useEffect(() => {
    const rgb = hotel?.themeColor && hexToRgbTriplet(hotel.themeColor);
    if (rgb) document.documentElement.style.setProperty("--brand", rgb);
  }, [hotel?.themeColor]);
  return <Ctx.Provider value={{ hotel, reload }}>{children}</Ctx.Provider>;
}

export const useHotel = () => useContext(Ctx);
