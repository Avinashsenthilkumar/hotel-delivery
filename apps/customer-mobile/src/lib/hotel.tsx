import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api } from "./api";
import { useCart } from "./cart";
import { DEFAULT_BRAND } from "./theme";
import type { Hotel } from "./types";

/**
 * Hotel settings (name, colour, open/closed, charges) for every screen. Refreshes every minute
 * and whenever the delivery spot changes (distance + ETA). `brand` is the theme colour from Admin → Settings.
 */
interface HotelCtx { hotel: Hotel | null; brand: string; reload: () => Promise<void>; error: boolean }
const Ctx = createContext<HotelCtx>({ hotel: null, brand: DEFAULT_BRAND, reload: async () => {}, error: false });

export function HotelProvider({ children }: { children: ReactNode }) {
  const [hotel, setHotel] = useState<Hotel | null>(null);
  const [error, setError] = useState(false);
  const { spot } = useCart();
  const reload = useCallback(async () => {
    const q = spot ? `?lat=${spot.lat}&lng=${spot.lng}` : "";
    try { setHotel(await api<Hotel>(`/hotel${q}`)); setError(false); } catch { setError(true); }
  }, [spot]);
  useEffect(() => {
    reload();
    const t = setInterval(reload, 60_000);
    return () => clearInterval(t);
  }, [reload]);
  const brand = hotel?.themeColor && /^#[0-9a-f]{6}$/i.test(hotel.themeColor) ? hotel.themeColor : DEFAULT_BRAND;
  return <Ctx.Provider value={{ hotel, brand, reload, error }}>{children}</Ctx.Provider>;
}

export const useHotel = () => useContext(Ctx);
