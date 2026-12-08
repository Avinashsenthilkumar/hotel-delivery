/**
 * Your own dish photos from a folder (best for a real hotel):
 *   1. Put photos in apps/api/dish-photos/ named like the dish:  chicken-biryani.jpg, "Masala Dosa.png", filter_coffee.webp …
 *   2. npm run images:folder -w apps/api          (or -- --dir "C:/Users/me/Pictures/menu")
 * Photos are resized to WebP and attached; names are matched ignoring case, spaces, dashes and brackets.
 */
import "dotenv/config";
import { readdir, readFile } from "fs/promises";
import path from "path";
import { PrismaClient } from "@prisma/client";
import { saveImage } from "../src/lib/media";

const db = new PrismaClient();
const args = process.argv.slice(2);
const dirArg = args.indexOf("--dir");
const DIR = path.resolve(dirArg >= 0 ? args[dirArg + 1] : path.join(__dirname, "..", "dish-photos"));
const key = (s: string) => s.toLowerCase().replace(/\.(jpe?g|png|webp)$/i, "").replace(/\(.*?\)/g, "").replace(/[^a-z0-9]+/g, "");

async function main() {
  const files = (await readdir(DIR).catch(() => [] as string[])).filter((f) => /\.(jpe?g|png|webp)$/i.test(f));
  if (!files.length) { console.log(`No photos in ${DIR}. Name files like the dish (chicken-biryani.jpg) and run again.`); return; }
  const items = await db.menuItem.findMany({ where: { isDeleted: false } });
  const byKey = new Map(items.flatMap((i) => [[key(i.name), i], [i.id.toLowerCase(), i]] as const));
  const done: string[] = [], unmatched: string[] = [];
  for (const f of files) {
    const it = byKey.get(key(f));
    if (!it) { unmatched.push(f); continue; }
    try {
      const saved = await saveImage(await readFile(path.join(DIR, f)), "menu");
      await db.menuItem.update({ where: { id: it.id }, data: { imageUrl: saved.url, imageCredit: null } });
      done.push(`${it.name} ← ${f}`);
    } catch (e) { console.log(`  ✗ ${f}: ${(e as Error).message}`); }
  }
  done.forEach((d) => console.log(`  ✓ ${d}`));
  console.log(`\n${done.length} photos added from ${DIR}`);
  if (unmatched.length) console.log(`\nNo dish with these names (rename to match the menu):\n  ${unmatched.join("\n  ")}`);
  const left = items.filter((i) => !i.imageUrl && !done.some((d) => d.startsWith(i.name + " ←")));
  if (left.length) console.log(`\nStill without a photo:\n  ${left.map((i) => i.name).join("\n  ")}`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => db.$disconnect());
