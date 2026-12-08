/**
 * Real food photos for EVERY dish, from Wikipedia / Wikimedia Commons (free licences: CC0 / CC BY / CC BY-SA / public domain).
 * Runs on YOUR computer (needs internet). For each dish it tries, in order:
 *   1. the lead photo of the matching Wikipedia article (e.g. "Masala dosa") — usually the best food shot,
 *   2. a Commons search with dish-specific words,
 *   3. a broader search for the dish type / category ("prawn curry", "south indian thali"),
 *   4. as a last resort, the photo of a similar dish in the same category — so no dish is left without a photo. Each photo is resized to WebP and stored like an uploaded one;
 * the photographer + licence is saved and shown under the photo on the dish page (required by CC BY / BY-SA).
 *
 *   npm run images:food -w apps/api                 # dishes without a photo + cover photo if missing
 *   npm run images:food -w apps/api -- --force      # replace all (not photos you uploaded yourself)
 *   npm run images:food -w apps/api -- --dry-run    # show what would be picked
 *   npm run images:food -w apps/api -- --limit 5
 *
 * Best quality is still your own photos of your own food: Admin → Menu → tap the photo box, or
 * put files in apps/api/dish-photos/ and run `npm run images:folder -w apps/api`.
 */
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { saveImage } from "../src/lib/media";

const db = new PrismaClient();
const args = process.argv.slice(2);
const FORCE = args.includes("--force");
const DRY = args.includes("--dry-run");
const LIMIT = Number(args[args.indexOf("--limit") + 1]) || Infinity;
// Wikimedia asks API clients to identify themselves with a contact (set CONTACT_EMAIL in apps/api/.env).
const UA = `HotelMenuPhotos/1.0 (${process.env.CONTACT_EMAIL || "set CONTACT_EMAIL in apps/api/.env"})`;
const OK_LICENSES = /^(cc0|public domain|pd|cc by(-sa)? \d(\.\d)?|cc-by(-sa)?-\d(\.\d)?)/i;

/** Better search words for common South Indian / Indo-Chinese dishes. First match wins; the dish name is always tried too. */
const HINTS: [RegExp, string[]][] = [
  [/non-?veg meals/i, ["thali", "south indian meals"]], [/thokku/i, ["prawn masala", "prawn curry"]],
  [/mutton biryani/i, ["mutton biryani", "biryani"]], [/chicken 65 biryani/i, ["chicken biryani"]], [/chicken biryani/i, ["chicken biryani", "biryani"]],
  [/egg biryani/i, ["egg biryani", "biryani"]], [/veg biryani/i, ["vegetable biryani", "biryani"]], [/prawn biryani/i, ["prawn biryani", "biryani"]],
  [/chicken 65/i, ["chicken 65"]], [/gobi manchurian/i, ["gobi manchurian", "cauliflower manchurian"]], [/paneer 65/i, ["paneer 65", "paneer fry"]],
  [/fish fry/i, ["fish fry", "fried fish india"]], [/mushroom/i, ["mushroom pepper fry", "mushroom fry"]], [/prawn/i, ["prawn masala", "prawn fry"]],
  [/veg meals|south indian.*meals|meals/i, ["south indian meals", "banana leaf meal", "thali"]], [/curd rice/i, ["curd rice"]], [/lemon rice/i, ["lemon rice"]],
  [/sambar rice/i, ["sambar rice", "sambar"]], [/masala dosa/i, ["masala dosa"]], [/ghee roast/i, ["ghee roast dosa", "dosa"]], [/uthappam|uttapam/i, ["uttapam"]],
  [/egg dosa/i, ["egg dosa", "dosa"]], [/ghee idli|idli/i, ["idli sambar", "idli"]], [/pongal/i, ["ven pongal", "pongal dish"]], [/poori|puri/i, ["poori masala", "puri bhaji"]],
  [/kothu/i, ["kothu parotta", "kothu roti"]], [/parotta|porotta/i, ["parotta", "kerala porotta"]], [/chapat/i, ["chapati"]],
  [/chettinad/i, ["chicken chettinad"]], [/mutton chukka|chukka/i, ["mutton chukka", "mutton fry"]], [/paneer butter/i, ["paneer butter masala"]], [/egg curry/i, ["egg curry"]],
  [/fried rice/i, ["fried rice"]], [/noodles/i, ["hakka noodles", "noodles"]], [/gulab jamun/i, ["gulab jamun"]], [/carrot halwa|gajar/i, ["gajar ka halwa", "carrot halwa"]],
  [/bread halwa/i, ["bread halwa", "halwa"]], [/ice cream/i, ["vanilla ice cream"]], [/filter coffee|coffee/i, ["south indian filter coffee", "filter coffee"]],
  [/masala tea|chai|tea/i, ["masala chai"]], [/lime soda|lemon soda/i, ["lime soda", "lemonade"]], [/rose milk/i, ["rose milk"]], [/badam milk/i, ["badam milk", "almond milk drink"]],
  [/water/i, ["bottled water", "drinking water bottle"]], [/thokku/i, ["prawn masala", "prawn curry"]], [/non-?veg meals/i, ["thali", "south indian meals"]],
  [/schezwan/i, ["schezwan noodles", "hakka noodles"]], [/egg noodles/i, ["egg noodles", "hakka noodles"]], [/salna|kurma/i, ["salna", "kurma"]], [/burger/i, ["burger"]], [/pizza/i, ["pizza"]], [/shawarma/i, ["shawarma"]], [/tandoori/i, ["tandoori chicken"]],
];
const STOP = new Set(["the", "and", "with", "pcs", "pc", "mini", "special", "style", "plate", "full", "half", "veg", "non", "spl"]);
const words = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w));
/** Share of the query's words that appear in the file name (stops "Chicken 65" picking a random chicken photo). */
const overlap = (q: string, title: string) => { const A = words(q), B = new Set(words(title)); return A.length ? A.filter((w) => B.has(w)).length / A.length : 0; };
const strip = (s: string) => s.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const clean = (name: string) => name.replace(/\(.*?\)/g, "").replace(/\b\d+\s*(pcs?|l|ml|g)\b/gi, "").trim();

/** Broad searches per category, used when the dish-specific ones find nothing. */
const CATEGORY_FALLBACK: [RegExp, string[]][] = [
  [/biryani/i, ["biryani", "hyderabadi biryani"]], [/starter|fry|65/i, ["chicken 65", "indian fried snack"]], [/meal|rice|thali/i, ["thali", "south indian meals", "rice dish india"]],
  [/dosa|tiffin|idli|breakfast/i, ["dosa", "idli", "south indian breakfast"]], [/parotta|curr|roti|bread/i, ["parotta", "indian curry"]],
  [/noodle|fried rice|chinese/i, ["fried rice", "hakka noodles"]], [/dessert|sweet|halwa/i, ["indian sweets", "halwa"]],
  [/bever|drink|juice|coffee|tea|shake|milk/i, ["filter coffee", "masala chai", "lassi"]],
];

interface WmPage { title: string; imageinfo?: { thumburl?: string; url: string; width: number; height: number; mime: string; extmetadata?: Record<string, { value: string }> }[] }
interface Found { url: string; credit: string; title: string }
const used = new Set<string>();

async function getJson<T>(url: string): Promise<T | null> {
  for (let attempt = 0; attempt < 3; attempt++) {
    await sleep(1100); // be polite: about one request a second
    try {
      const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(20_000) });
      if (r.status === 429 || r.status === 503) { await sleep(20_000); continue; }
      if (!r.ok) return null;
      return (await r.json()) as T;
    } catch { await sleep(3000); }
  }
  return null;
}

/** Licence + photographer for one Commons file, or null if it isn't a free licence / too small. */
async function fileInfo(fileTitle: string, minW = 500): Promise<Found | null> {
  const j = await getJson<{ query?: { pages?: Record<string, WmPage> } }>("https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=1000"
    + `&titles=${encodeURIComponent(fileTitle)}`);
  const p = Object.values(j?.query?.pages ?? {})[0];
  const ii = p?.imageinfo?.[0];
  if (!p || !ii || !/jpe?g|png|webp/.test(ii.mime) || ii.width < minW) return null;
  if (!OK_LICENSES.test(ii.extmetadata?.LicenseShortName?.value ?? "")) return null;
  if (used.has(p.title)) return null;
  const meta = ii.extmetadata ?? {};
  return { url: ii.thumburl ?? ii.url, title: p.title, credit: `Photo: ${strip(meta.Artist?.value ?? "Unknown").slice(0, 70)} · ${meta.LicenseShortName?.value ?? "CC"} · Wikimedia Commons` };
}

/** Lead photo of the Wikipedia article that best matches the query (only if the article title matches the dish). */
async function wikipedia(query: string): Promise<Found | null> {
  const s = await getJson<{ query?: { search?: { title: string }[] } }>(`https://en.wikipedia.org/w/api.php?action=query&format=json&list=search&srlimit=3&srsearch=${encodeURIComponent(query)}`);
  for (const hit of s?.query?.search ?? []) {
    if (overlap(query, hit.title) < 0.5 || /list of|cuisine of|restaurant/i.test(hit.title)) continue;
    const pi = await getJson<{ query?: { pages?: Record<string, { pageimage?: string }> } }>(`https://en.wikipedia.org/w/api.php?action=query&format=json&prop=pageimages&piprop=name&titles=${encodeURIComponent(hit.title)}`);
    const name = Object.values(pi?.query?.pages ?? {})[0]?.pageimage;
    if (!name || /\.svg$/i.test(name) || /logo|map|flag/i.test(name)) continue;
    const f = await fileInfo(`File:${name}`);
    if (f) return f;
  }
  return null;
}

async function commons(query: string, minOverlap = 0.5): Promise<Found | null> {
  const j = await getJson<{ query?: { pages?: Record<string, WmPage> } }>("https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=20"
    + `&gsrsearch=${encodeURIComponent(`${query} filetype:bitmap`)}&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=1000`);
  const best = Object.values(j?.query?.pages ?? {})
    .map((p) => ({ p, ii: p.imageinfo?.[0] }))
    .filter(({ ii }) => ii && /jpe?g|png|webp/.test(ii.mime) && ii.width >= 600 && ii.height >= 450)
    .filter(({ ii }) => OK_LICENSES.test(ii!.extmetadata?.LicenseShortName?.value ?? ""))
    .filter(({ p }) => overlap(query, p.title) >= minOverlap && !used.has(p.title))
    .filter(({ p }) => !/logo|map|diagram|recipe card|menu card|restaurant front|street|shop|packet|label/i.test(p.title))
    // landscape-ish food shots crop best into cards; prefer bigger photos
    .sort((a, b) => Math.abs(a.ii!.width / a.ii!.height - 1.33) - Math.abs(b.ii!.width / b.ii!.height - 1.33) || b.ii!.width - a.ii!.width)[0];
  if (!best) return null;
  const meta = best.ii!.extmetadata ?? {};
  return {
    url: best.ii!.thumburl ?? best.ii!.url, title: best.p.title,
    credit: `Photo: ${strip(meta.Artist?.value ?? "Unknown").slice(0, 70)} · ${meta.LicenseShortName?.value ?? "CC"} · Wikimedia Commons`,
  };
}

async function find(name: string, category: string): Promise<Found | null> {
  const base = clean(name);
  const hint = HINTS.find(([re]) => re.test(name))?.[1] ?? [];
  const queries = [...new Set([...hint, base])];
  for (const q of queries) { const f = await wikipedia(q); if (f) return f; }
  for (const q of [...queries, `${base} food`]) { const f = await commons(q); if (f) return f; }
  const broad = CATEGORY_FALLBACK.find(([re]) => re.test(category) || re.test(name))?.[1] ?? [];
  for (const q of broad) { const f = (await wikipedia(q)) ?? (await commons(q, 0.34)); if (f) return f; }
  return null;
}

async function store(found: Found): Promise<string> {
  const r = await fetch(found.url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(30_000) });
  if (!r.ok) throw new Error(`download ${r.status}`);
  const saved = await saveImage(Buffer.from(await r.arrayBuffer()), "menu");
  used.add(found.title);
  return saved.url;
}

async function main() {
  const items = await db.menuItem.findMany({
    where: { isDeleted: false, ...(FORCE ? { OR: [{ imageUrl: null }, { imageCredit: { not: null } }] } : { imageUrl: null }) },
    orderBy: [{ isBestseller: "desc" }, { name: "asc" }], include: { category: { select: { name: true } } },
  });
  console.log(`${items.length} dishes to find photos for${DRY ? " (dry run)" : ""}\n`);
  let ok = 0, miss = 0, borrowed = 0, n = 0;
  for (const it of items) {
    if (n++ >= LIMIT) break;
    const f = await find(it.name, it.category.name);
    if (!f) {
      // Last resort: borrow the photo of a dish from the same category, so the menu never shows an empty tile.
      const twin = DRY ? null : await db.menuItem.findFirst({ where: { categoryId: it.categoryId, isDeleted: false, imageUrl: { not: null }, id: { not: it.id } }, orderBy: { isBestseller: "desc" } });
      if (twin?.imageUrl) {
        await db.menuItem.update({ where: { id: it.id }, data: { imageUrl: twin.imageUrl, imageCredit: twin.imageCredit ?? "Photo of a similar dish" } });
        borrowed++; console.log(`  ~ ${it.name} — no exact photo, using ${twin.name}'s photo for now`); continue;
      }
      miss++; console.log(`  ✗ ${it.name} — no good free photo; upload your own in Admin → Menu`); continue;
    }
    if (DRY) { ok++; used.add(f.title); console.log(`  ✓ ${it.name} → ${f.title}`); continue; }
    try {
      const url = await store(f);
      await db.menuItem.update({ where: { id: it.id }, data: { imageUrl: url, imageCredit: f.credit } });
      ok++; console.log(`  ✓ ${it.name} → ${f.title}`);
    } catch (e) { miss++; console.log(`  ✗ ${it.name}: ${(e as Error).message}`); }
  }

  // Cover photo for the welcome screen and the home header
  const s = await db.settings.findUnique({ where: { id: 1 } });
  if (s && (!s.coverUrl || (FORCE && s.coverCredit))) {
    for (const q of ["south indian meals banana leaf", "biryani", "thali"]) {
      const f = (await commons(q)) ?? (await wikipedia(q));
      if (!f) continue;
      if (DRY) { console.log(`\n  ✓ cover → ${f.title}`); break; }
      try {
        const url = await store(f);
        await db.settings.update({ where: { id: 1 }, data: { coverUrl: url, coverCredit: f.credit } });
        console.log(`\n  ✓ cover photo → ${f.title}`);
        break;
      } catch { /* try next */ }
    }
  }
  // A second pass fills dishes that were first in their category and found nothing (their twins came later).
  if (!DRY && miss) {
    const left = await db.menuItem.findMany({ where: { isDeleted: false, imageUrl: null } });
    for (const it of left) {
      const twin = await db.menuItem.findFirst({ where: { categoryId: it.categoryId, isDeleted: false, imageUrl: { not: null } }, orderBy: { isBestseller: "desc" } });
      if (twin?.imageUrl) { await db.menuItem.update({ where: { id: it.id }, data: { imageUrl: twin.imageUrl, imageCredit: twin.imageCredit } }); miss--; borrowed++; console.log(`  ~ ${it.name} — using ${twin.name}'s photo for now`); }
    }
  }
  console.log(`\n${ok} photos added${borrowed ? `, ${borrowed} using a similar dish's photo` : ""}, ${miss} without a photo.`);
  if (borrowed || miss) console.log("Replace the borrowed / missing ones with your own photos: Admin → Menu → tap the photo box, or apps/api/dish-photos/ + npm run images:folder -w apps/api.");
  console.log("Check every photo in Admin → Menu before going live — free photos may not look exactly like your dish.");
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => db.$disconnect());
