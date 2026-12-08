import { useEffect, useState } from "react";
import { api } from "./api";
import type { Dish, MenuSection } from "./types";

/** Menu shared by every screen: fetched once, refreshed every 30 s (the kitchen switches dishes on and off). */
let cache: MenuSection[] | null = null;
let at = 0;
let inflight: Promise<MenuSection[]> | null = null;
const subs = new Set<(m: MenuSection[]) => void>();

export function loadMenu(force = false): Promise<MenuSection[]> {
  if (cache && !force && Date.now() - at < 30_000) return Promise.resolve(cache);
  inflight ??= api<MenuSection[]>("/menu")
    .then((m) => { cache = m; at = Date.now(); subs.forEach((f) => f(m)); return m; })
    .finally(() => { inflight = null; });
  return inflight;
}

export function useMenu() {
  const [menu, setMenu] = useState<MenuSection[] | null>(cache);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    subs.add(setMenu);
    loadMenu().then((m) => { setMenu(m); setFailed(false); }).catch(() => setFailed(true));
    const t = setInterval(() => loadMenu(true).then(() => setFailed(false)).catch(() => {}), 30_000);
    return () => { subs.delete(setMenu); clearInterval(t); };
  }, []);
  const dishes: Dish[] = menu?.flatMap((c) => c.items) ?? [];
  return {
    menu, dishes, failed,
    byId: (id: string) => dishes.find((d) => d.id === id),
    category: (id: string) => menu?.find((c) => c.id === id),
  };
}

/** Round category icon when no dish in it has a photo yet. */
const ICONS: [RegExp, string][] = [
  [/biryani|pulao/i, "🍛"], [/starter|65|fry|tikka|kebab/i, "🍗"], [/meal|thali|rice/i, "🍱"], [/dosa|idli|tiffin|breakfast/i, "🫓"],
  [/parotta|roti|naan|chapat|bread/i, "🥙"], [/noodle|chinese|fried rice/i, "🍜"], [/dessert|sweet|halwa|cake/i, "🍮"],
  [/ice ?cream/i, "🍨"], [/bever|drink|juice|coffee|tea|shake/i, "🥤"], [/pizza/i, "🍕"], [/burger/i, "🍔"], [/sea ?food|fish|prawn/i, "🦐"],
  [/soup/i, "🥣"], [/salad/i, "🥗"], [/curry|gravy|masala/i, "🍲"], [/egg/i, "🍳"], [/mutton|chicken|meat|steak/i, "🥩"], [/combo/i, "🍽️"],
];
export const catIcon = (name: string) => ICONS.find(([re]) => re.test(name))?.[1] ?? "🍽️";
