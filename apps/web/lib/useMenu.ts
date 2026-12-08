"use client";
import { useEffect, useState } from "react";
import { api } from "./api";
import type { Dish, MenuSection } from "./types";

/** Menu shared by every customer screen: fetched once, refreshed every 30 s (kitchen availability switches). */
let cache: MenuSection[] | null = null;
let at = 0;
let inflight: Promise<MenuSection[]> | null = null;
const subs = new Set<(m: MenuSection[]) => void>();

function load(force = false): Promise<MenuSection[]> {
  if (cache && !force && Date.now() - at < 30_000) return Promise.resolve(cache);
  inflight ??= api<MenuSection[]>("/menu").then((m) => { cache = m; at = Date.now(); subs.forEach((f) => f(m)); return m; }).finally(() => { inflight = null; });
  return inflight;
}

export function useMenu(initial?: MenuSection[] | null) {
  const [menu, setMenu] = useState<MenuSection[] | null>(cache ?? initial ?? null);
  useEffect(() => {
    if (initial && !cache) { cache = initial; at = Date.now(); }
    subs.add(setMenu);
    load().then(setMenu).catch(() => {});
    const t = setInterval(() => load(true).catch(() => {}), 30_000);
    return () => { subs.delete(setMenu); clearInterval(t); };
  }, [initial]);
  const dishes: Dish[] = menu?.flatMap((c) => c.items) ?? [];
  return { menu, dishes, byId: (id: string) => dishes.find((d) => d.id === id), category: (id: string) => menu?.find((c) => c.id === id) };
}

/** Round category icon: a keyword match on the category name (the owner names categories freely). */
const ICONS: [RegExp, string][] = [
  [/biryani|pulao/i, "🍛"], [/starter|65|fry|tikka|kebab/i, "🍗"], [/meal|thali|rice/i, "🍱"], [/dosa|idli|tiffin|breakfast/i, "🫓"],
  [/parotta|roti|naan|chapat|bread/i, "🥙"], [/noodle|chinese|fried rice/i, "🍜"], [/dessert|sweet|halwa|cake/i, "🍮"],
  [/ice ?cream/i, "🍨"], [/bever|drink|juice|coffee|tea|shake/i, "🥤"], [/pizza/i, "🍕"], [/burger/i, "🍔"], [/sea ?food|fish|prawn/i, "🦐"],
  [/soup/i, "🥣"], [/salad/i, "🥗"], [/curry|gravy|masala/i, "🍲"], [/egg/i, "🍳"], [/mutton|chicken|meat|steak/i, "🥩"], [/combo/i, "🍽️"],
];
export const catIcon = (name: string) => ICONS.find(([re]) => re.test(name))?.[1] ?? "🍽️";
