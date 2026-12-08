/**
 * The hotel's own photos (apps/api/prisma/photos/) on the matching dishes — these win over the free-library photos.
 *   npm run images:mine -w apps/api        (npm run setup runs it too, after images:food)
 *
 * Also adds the dishes these photos show if the menu doesn't have them yet (burger, pizza, prawn fried rice, smoothie).
 * To use your own photo for another dish: add a rule below, or use apps/api/dish-photos/ + npm run images:folder.
 */
import "dotenv/config";
import { readFile } from "fs/promises";
import path from "path";
import { PrismaClient } from "@prisma/client";
import { saveImage } from "../src/lib/media";

const db = new PrismaClient();
const DIR = path.join(__dirname, "..", "prisma", "photos");
const rs = (r: number) => r * 100;

/** photo file → which dishes get it. Veg dishes never get a meat photo. */
const RULES: { file: string; match: RegExp; veg?: boolean }[] = [
  { file: "biryani.jpg", match: /biryani/i, veg: false },
  { file: "fried-chicken.jpg", match: /chicken 65$|fried chicken|chicken fry|chicken lollipop/i, veg: false },
  { file: "fried-rice.jpg", match: /(prawn|chicken|egg|mixed) fried rice/i, veg: false },
  { file: "juices.jpg", match: /smoothie|juice|milkshake|mojito/i },
  { file: "burger.jpg", match: /burger/i },
  { file: "pizza.jpg", match: /pizza/i },
];

/** Dishes the photos show; created only if missing (by name). */
const DISHES: { category: string; name: string; price: number; isVeg: boolean; description: string }[] = [
  { category: "Burgers & Pizza", name: "Classic Chicken Burger", price: 179, isVeg: false, description: "Grilled chicken patty, cheese, lettuce, tomato" },
  { category: "Burgers & Pizza", name: "Chicken Pepperoni Pizza", price: 299, isVeg: false, description: "Stretchy mozzarella and pepperoni, 8 inch" },
  { category: "Fried Rice & Noodles", name: "Prawn Fried Rice", price: 220, isVeg: false, description: "Prawns, egg, spring onion and dry red chilli" },
  { category: "Beverages", name: "Fresh Fruit Smoothie", price: 90, isVeg: true, description: "Mango, kiwi-spinach or watermelon — blended fresh" },
];

async function ensureDishes() {
  for (const d of DISHES) {
    if (await db.menuItem.findFirst({ where: { name: { equals: d.name, mode: "insensitive" }, isDeleted: false } })) continue;
    let cat = await db.menuCategory.findFirst({ where: { name: d.category } });
    if (!cat) {
      const last = await db.menuCategory.aggregate({ _max: { sortOrder: true } });
      // New categories go at the end of the menu; reorder them in Admin → Menu.
      cat = await db.menuCategory.create({ data: { name: d.category, sortOrder: (last._max.sortOrder ?? 0) + 1 } });
    }
    const n = await db.menuItem.count({ where: { categoryId: cat.id } });
    await db.menuItem.create({ data: { categoryId: cat.id, name: d.name, price: rs(d.price), isVeg: d.isVeg, description: d.description, isBestseller: true, sortOrder: n + 1 } });
    console.log(`  + added "${d.name}" to ${d.category}`);
  }
}

async function main() {
  await ensureDishes();
  const items = await db.menuItem.findMany({ where: { isDeleted: false } });
  const urls = new Map<string, string>();
  let n = 0;
  for (const r of RULES) {
    const targets = items.filter((i) => r.match.test(i.name) && (r.veg === undefined || i.isVeg === r.veg));
    if (!targets.length) continue;
    let url = urls.get(r.file);
    if (!url) {
      try { url = (await saveImage(await readFile(path.join(DIR, r.file)), "menu")).url; urls.set(r.file, url); }
      catch (e) { console.log(`  ✗ ${r.file}: ${(e as Error).message}`); continue; }
    }
    for (const it of targets) {
      await db.menuItem.update({ where: { id: it.id }, data: { imageUrl: url, imageCredit: null } });
      console.log(`  ✓ ${it.name} ← ${r.file}`); n++;
    }
  }
  console.log(`\n${n} dishes now use the hotel's own photos. Other dishes keep their current photo.`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => db.$disconnect());
