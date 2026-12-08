"use client";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Icon } from "./Icon";
import { useFavs } from "@/lib/favs";
import { useCart } from "@/lib/cart";
import { cx, rupee, tintFor } from "@/lib/format";
import { mediaSrc } from "@/lib/media";
import type { Dish } from "@/lib/types";

export function VegMark({ veg, className }: { veg: boolean; className?: string }) {
  return <span className={cx("vegmark", !veg && "nv", className)} role="img" aria-label={veg ? "Veg" : "Non-veg"} />;
}

/** ADD → − 1 + stepper. */
export function AddButton({ dish, disabled, size = "md" }: { dish: Pick<Dish, "id" | "name" | "price" | "isVeg">; disabled?: boolean; size?: "md" | "sm" }) {
  const { qty, add, setQty } = useCart();
  const q = qty(dish.id);
  const [pop, setPop] = useState(0);
  const base = size === "sm" ? "h-8 min-w-[76px] text-[13px]" : "h-9 min-w-[96px] text-[14px]";
  if (disabled) return <span className={cx(base, "grid place-items-center rounded-lg border border-line bg-white px-3 font-bold text-mute")}>Not available</span>;
  if (!q)
    return (
      <button onClick={() => { add(dish); setPop((p) => p + 1); }} className={cx(base, "rounded-lg border border-line bg-white px-4 font-extrabold text-deep shadow-card active:scale-95")} aria-label={`Add ${dish.name}`}>
        ADD
      </button>
    );
  return (
    <div className={cx(base, "flex items-center justify-between rounded-lg bg-deep px-1 font-extrabold text-white shadow-card")}>
      <button className="grid h-full w-8 place-items-center text-lg" onClick={() => setQty(dish.id, q - 1)} aria-label={`Remove one ${dish.name}`}>−</button>
      <span key={pop + q} className="num vg-pop" aria-live="polite">{q}</span>
      <button className="grid h-full w-8 place-items-center text-lg" onClick={() => { add(dish); setPop((p) => p + 1); }} aria-label={`Add one more ${dish.name}`}>+</button>
    </div>
  );
}

/** One dish: name, veg mark, price, description on the left; photo with ADD on the right. */
export function DishRow({ dish, open }: { dish: Dish; open: boolean }) {
  const [more, setMore] = useState(false);
  const img = mediaSrc(dish.imageUrl);
  const off = !dish.isAvailable || !open;
  return (
    <article className={cx("flex gap-3 border-b border-dashed border-line py-5 last:border-0", !dish.isAvailable && "opacity-60")}>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <VegMark veg={dish.isVeg} />
          {dish.isBestseller && <span className="rounded-md bg-coral/10 px-1.5 py-0.5 text-[11px] font-bold text-coral-ink">★ Bestseller</span>}
        </div>
        <h3 className="mt-1.5 text-[16px] font-bold leading-snug">{dish.name}</h3>
        <p className="num mt-0.5 text-[15px] font-semibold">{rupee(dish.price)}</p>
        {dish.description && (
          <p className={cx("mt-1.5 text-[13px] leading-relaxed text-mute", !more && "line-clamp-2")} onClick={() => setMore(true)}>
            {dish.description}
          </p>
        )}
      </div>
      <div className="relative w-[118px] shrink-0">
        <div className={cx("relative h-[108px] w-[118px] overflow-hidden rounded-2xl", !img && tintFor(dish.id))}>
          {img ? <Image src={img} alt={dish.name} fill sizes="118px" className="object-cover" loading="lazy" />
            : <span className="grid h-full place-items-center text-4xl" aria-hidden>{dish.isVeg ? "🍛" : "🍗"}</span>}
        </div>
        <div className="absolute -bottom-3 left-1/2 -translate-x-1/2">
          <AddButton dish={dish} disabled={off} />
        </div>
      </div>
    </article>
  );
}

/** Dish photo, or a soft tile with an illustration when the owner hasn't uploaded one. */
export function DishImage({ dish, sizes, className, priority }: { dish: Pick<Dish, "id" | "name" | "imageUrl" | "isVeg">; sizes: string; className?: string; priority?: boolean }) {
  const img = mediaSrc(dish.imageUrl);
  return (
    <div className={cx("relative overflow-hidden", !img && tintFor(dish.id), className)}>
      {img ? <Image src={img} alt={dish.name} fill sizes={sizes} className="object-cover" priority={priority} loading={priority ? undefined : "lazy"} />
        : <span className="grid h-full place-items-center text-5xl" aria-hidden>{dish.isVeg ? "🍛" : "🍗"}</span>}
    </div>
  );
}

/** Round + on the photo; turns into a red count once added. */
export function PlusButton({ dish, disabled }: { dish: Dish; disabled?: boolean }) {
  const { qty, add } = useCart();
  const q = qty(dish.id);
  return (
    <button disabled={disabled} onClick={(e) => { e.preventDefault(); e.stopPropagation(); add(dish); }}
      className={cx("absolute right-2 top-2 grid h-8 min-w-8 place-items-center rounded-full px-1.5 text-[13px] font-black shadow", q ? "bg-deep text-white" : "bg-white/90 text-ink", disabled && "opacity-40")}
      aria-label={`Add ${dish.name}`}>
      {q ? q : <Icon name="plus" size={16} stroke={2.6} />}
    </button>
  );
}

/** Grid card (category pages, home): photo with +, name, veg mark, price. Tap opens the dish page. */
export function DishCard({ dish, open, sub }: { dish: Dish; open: boolean; sub?: string }) {
  const off = !dish.isAvailable || !open;
  return (
    <Link href={`/dish/${dish.id}`} className={cx("block rounded-[22px] bg-white p-2 shadow-[0_4px_18px_rgba(0,0,0,.06)]", !dish.isAvailable && "opacity-55")}>
      <div className="relative">
        <DishImage dish={dish} sizes="(max-width: 448px) 45vw, 200px" className="h-[118px] rounded-2xl" />
        <PlusButton dish={dish} disabled={off} />
        {!dish.isAvailable && <span className="absolute inset-x-2 bottom-2 rounded-full bg-black/70 py-1 text-center text-[11px] font-bold text-white">Not available now</span>}
      </div>
      <div className="px-1.5 pb-1 pt-2">
        <div className="flex items-start justify-between gap-2">
          <p className="line-clamp-2 text-[14px] font-bold leading-snug">{dish.name}</p>
          {dish.rating ? <span className="shrink-0 text-[12px] font-bold"><span className="text-[#F59E0B]">★</span> {dish.rating.toFixed(1)}</span> : dish.isBestseller ? <span className="shrink-0 text-[11px] font-bold text-gold">★ Best</span> : <VegMark veg={dish.isVeg} className="mt-1" />}
        </div>
        <div className="mt-1 flex items-center justify-between gap-2">
          <span className="truncate text-[11.5px] text-mute">{sub ?? (dish.isVeg ? "Veg" : "Non-veg")}</span>
          <span className="num shrink-0 text-[15px] font-extrabold">{rupee(dish.price)}</span>
        </div>
      </div>
    </Link>
  );
}

/** Wide "popular" card for the home rail: big photo, badge, heart. */
export function PopularCard({ dish, open }: { dish: Dish; open: boolean }) {
  const { isFav, toggle } = useFavs();
  return (
    <Link href={`/dish/${dish.id}`} className="block w-[270px] rounded-[26px] bg-white p-2 shadow-[0_4px_18px_rgba(0,0,0,.07)]">
      <div className="relative">
        <DishImage dish={dish} sizes="270px" className="h-[150px] rounded-[20px]" />
        {dish.isBestseller && <span className="absolute left-3 top-3 rounded-full bg-deep px-2.5 py-1 text-[11px] font-bold text-white">Bestseller</span>}
        <button onClick={(e) => { e.preventDefault(); toggle(dish.id); }} className={cx("absolute right-3 top-3", isFav(dish.id) ? "text-deep" : "text-white")} aria-label="Save">
          <Icon name="heart" size={24} fill={isFav(dish.id) ? "currentColor" : "rgba(0,0,0,.15)"} />
        </button>
      </div>
      <div className="flex items-center justify-between gap-2 px-2 pb-1.5 pt-2.5">
        <div className="min-w-0">
          <p className="truncate text-[15px] font-bold">{dish.name}</p>
          <p className="flex items-center gap-1.5 truncate text-[12px] text-mute">
            {dish.rating ? <><span className="font-bold text-ink"><span className="text-[#F59E0B]">★</span> {dish.rating.toFixed(1)}</span><span>({dish.ratingCount}+)</span><span>·</span></> : null}
            <span className="truncate">{dish.isVeg ? "Veg" : "Non-veg"}</span>
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2"><span className="num text-[15px] font-extrabold">{rupee(dish.price)}</span>{open && dish.isAvailable && <span onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}><AddButton dish={dish} size="sm" /></span>}</div>
      </div>
    </Link>
  );
}
