import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { getJSON, setJSON } from "./store";

/** Favourite dishes (heart), kept on the phone. */
const KEY = "hotel.favs";
interface FavCtx { favs: string[]; isFav: (id: string) => boolean; toggle: (id: string) => void }
const Ctx = createContext<FavCtx>({ favs: [], isFav: () => false, toggle: () => {} });

export function FavProvider({ children }: { children: ReactNode }) {
  const [favs, setFavs] = useState<string[]>([]);
  useEffect(() => { getJSON<string[]>(KEY, []).then(setFavs); }, []);
  const toggle = useCallback((id: string) => {
    setFavs((f) => {
      const next = f.includes(id) ? f.filter((x) => x !== id) : [...f, id];
      setJSON(KEY, next);
      return next;
    });
  }, []);
  return <Ctx.Provider value={{ favs, isFav: (id) => favs.includes(id), toggle }}>{children}</Ctx.Provider>;
}
export const useFavs = () => useContext(Ctx);
