"use client";
/** Desktop dish page ("Spotlight"): info · dish on a plate with related dishes orbiting · order card. Mobile keeps its own layout. */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { DishImage, VegMark } from "@/components/Dish";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/Toast";
import { useCart } from "@/lib/cart";
import { useFavs } from "@/lib/favs";
import { useHotel } from "@/lib/hotel";
import { useMenu } from "@/lib/useMenu";
import { cx, rupee } from "@/lib/format";
import type { Dish } from "@/lib/types";

function useDish(id: string) {
  const router = useRouter();
  const toast = useToast();
  const { menu, byId } = useMenu();
  const { hotel } = useHotel();
  const cart = useCart();
  const favs = useFavs();
  const d = byId(id);
  const inCart = cart.qty(id);
  const [n, setN] = useState(1);
  useEffect(() => { setN(inCart || 1); }, [inCart, id]);
  const cat = menu?.find((c) => c.items.some((x) => x.id === id));
  const pairs = (cat?.items ?? []).filter((x) => x.id !== id && x.isAvailable);
  const others = (menu ?? []).flatMap((c) => c.items).filter((x) => x.isAvailable && x.id !== id && x.categoryId !== d?.categoryId);
  const open = hotel?.open ?? true;
  const add = () => { if (!d) return; if (inCart) cart.setQty(d.id, n); else for (let i = 0; i < n; i++) cart.add(d); toast(inCart ? `${d.name} updated` : `${n} × ${d.name} added`); };
  return { router, d, cat, pairs, others, hotel, open, n, setN, inCart, add, cart, favs };
}

function Qty({ n, setN, dark }: { n: number; setN: (f: (x: number) => number) => void; dark?: boolean }) {
  return (
    <div className={cx("flex items-center gap-4 rounded-full p-1.5", dark ? "bg-white/10" : "bg-[#F6F4F2]")}>
      <button onClick={() => setN((x) => Math.max(1, x - 1))} aria-label="Less" className={cx("grid h-10 w-10 place-items-center rounded-full", dark ? "bg-white/15 text-white" : "bg-white shadow")}><Icon name="minus" size={17} /></button>
      <span className={cx("num w-6 text-center text-[19px] font-black", dark && "text-white")}>{n}</span>
      <button onClick={() => setN((x) => Math.min(20, x + 1))} aria-label="More" className={cx("grid h-10 w-10 place-items-center rounded-full", dark ? "bg-white text-ink" : "bg-black text-white")}><Icon name="plus" size={17} /></button>
    </div>
  );
}

function MiniPair({ dish }: { dish: Dish }) {
  const { qty, add } = useCart();
  const q = qty(dish.id);
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-white p-2.5 pr-3 ring-1 ring-line transition hover:shadow-[0_10px_30px_rgba(0,0,0,.08)]">
      <Link href={`/dish/${dish.id}`}><DishImage dish={dish} sizes="72px" className="h-[72px] w-[72px] rounded-xl" /></Link>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5"><VegMark veg={dish.isVeg} /><Link href={`/dish/${dish.id}`} className="truncate text-[15px] font-bold hover:text-deep">{dish.name}</Link></p>
        <p className="num mt-0.5 text-[15px] font-black text-deep">{rupee(dish.price)}{dish.rating ? <span className="ml-2 text-[12px] font-semibold text-mute">★ {dish.rating.toFixed(1)}</span> : null}</p>
      </div>
      <button onClick={() => add(dish)} className="grid h-9 min-w-9 place-items-center rounded-full bg-deep px-2 text-[18px] font-bold text-white">{q ? <span className="text-[13px]">{q}</span> : "+"}</button>
    </div>
  );
}


export function DesktopDish({ id }: { id: string }) {
  const { router, d, cat, pairs, others, hotel, open, n, setN, inCart, add, cart, favs } = useDish(id);
  if (!d) return null;
  const orbit = pairs.filter((x) => x.imageUrl).slice(0, 4);
  const pos = ["left-[2%] top-[14%]", "right-[2%] top-[10%]", "left-[0%] bottom-[12%]", "right-[0%] bottom-[16%]"];
  return (
    <div className="hidden lg:block">
      <section className="relative overflow-hidden bg-[radial-gradient(ellipse_at_50%_30%,#FFF1E0_0%,#FFF9F3_45%,#FFFFFF_75%)] px-8 pb-12 pt-6 2xl:px-12">
        <nav className="flex items-center gap-2 text-[13.5px] font-semibold text-mute"><Link href="/">Menu</Link>›{cat && <Link href={`/category/${cat.id}`}>{cat.name}</Link>}›<span className="text-ink">{d.name}</span></nav>
        <div className="mt-4 grid grid-cols-[minmax(0,0.9fr)_minmax(0,1.15fr)_minmax(0,0.85fr)] items-center gap-8">
          <div>
            <div className="flex flex-wrap gap-2">
              {cat && <span className="rounded-full bg-deep/10 px-3.5 py-1.5 text-[13px] font-bold text-deep">{cat.name}</span>}
              {d.isBestseller && <span className="rounded-full bg-[#FFE8B8] px-3.5 py-1.5 text-[13px] font-bold text-[#8A5A00]">🔥 Bestseller</span>}
              <span className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[13px] font-bold ring-1 ring-line"><VegMark veg={d.isVeg} />{d.isVeg ? "Veg" : "Non-veg"}</span>
            </div>
            <h1 className="mt-5 text-[56px] font-black leading-[1] tracking-[-0.02em]">{d.name}</h1>
            {d.rating ? <p className="mt-4 flex items-center gap-2 text-[15px] font-semibold"><span className="rounded-lg bg-ok px-2 py-1 text-[13px] font-bold text-white">★ {d.rating.toFixed(1)}</span><span className="text-mute">{d.ratingCount}+ ratings from our customers</span></p> : null}
            {d.description && <p className="mt-5 text-[17px] leading-relaxed text-ink-2">{d.description}</p>}
            <div className="mt-6 space-y-2.5 text-[14.5px] font-semibold text-ink-2">
              <p className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-full bg-white shadow">👨‍🍳</span>Cooked fresh after you order</p>
              <p className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-full bg-white shadow">🛵</span>At your door in ~{hotel?.etaMinutes ?? 30} minutes</p>
              <p className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-full bg-white shadow">📍</span>Track your rider live on the map</p>
            </div>
          </div>

          {/* plate + orbit */}
          <div className="relative mx-auto aspect-square w-full max-w-[600px]">
            <div className="absolute inset-[6%] animate-[spin_60s_linear_infinite] rounded-full border-2 border-dashed border-deep/25 motion-reduce:animate-none" />
            <div className="absolute inset-[16%] rounded-full bg-deep/10 blur-2xl" />
            <div className="absolute inset-[15%] overflow-hidden rounded-full border-[12px] border-white shadow-[0_50px_100px_rgba(120,70,10,.30)]">
              <DishImage dish={d} priority sizes="460px" className="h-full w-full" />
            </div>
            <button onClick={() => favs.toggle(d.id)} aria-label="Save" className={cx("absolute bottom-[9%] left-1/2 grid h-12 w-12 -translate-x-1/2 place-items-center rounded-full shadow-lg", favs.isFav(d.id) ? "bg-deep text-white" : "bg-white text-deep")}><Icon name="heart" size={20} fill={favs.isFav(d.id) ? "currentColor" : "none"} /></button>
            {orbit.map((o, i) => (
              <Link key={o.id} href={`/dish/${o.id}`} className={cx("absolute flex items-center gap-2 rounded-full bg-white p-1.5 pr-4 shadow-[0_12px_30px_rgba(0,0,0,.14)] transition hover:scale-105", pos[i])}>
                <DishImage dish={o} sizes="48px" className="h-12 w-12 rounded-full" />
                <span><span className="block max-w-[120px] truncate text-[13px] font-bold">{o.name}</span><span className="num text-[12.5px] font-black text-deep">{rupee(o.price)}</span></span>
              </Link>
            ))}
          </div>

          {/* order card */}
          <div className="rounded-[30px] bg-white p-6 shadow-[0_24px_60px_rgba(30,27,24,.12)] ring-1 ring-line">
            <p className="text-[13px] font-bold uppercase tracking-wider text-mute">Your order</p>
            <p className="num mt-1 text-[46px] font-black leading-none">{rupee(d.price * n)}</p>
            <p className="mt-1 text-[13px] text-mute">{n > 1 ? `${n} × ${rupee(d.price)} · ` : ""}GST & delivery at checkout</p>
            <div className="mt-5 flex items-center justify-between"><span className="text-[15px] font-bold">Quantity</span><Qty n={n} setN={setN} /></div>
            <button disabled={!open || !d.isAvailable} onClick={add} className="mt-6 w-full rounded-2xl bg-deep py-4 text-[17px] font-bold text-white shadow-[0_14px_30px_rgb(var(--brand)/.35)] transition hover:brightness-110 disabled:bg-[#BDB7B1]">{!d.isAvailable ? "Not available now" : !open ? "Closed now" : inCart ? "Update cart" : "Add to cart"}</button>
            <button onClick={() => router.push("/cart")} className="mt-3 w-full rounded-2xl border-2 border-line py-3.5 text-[15px] font-bold transition hover:border-ink">Go to cart{cart.count ? ` · ${cart.count} items` : ""}</button>
          </div>
        </div>
      </section>
      <section className="grid grid-cols-2 gap-10 px-8 pb-20 pt-10 2xl:px-12">
        <div><h2 className="text-[24px] font-black">Pair it with</h2><div className="mt-4 grid grid-cols-2 gap-3">{pairs.slice(0, 4).map((x) => <MiniPair key={x.id} dish={x} />)}</div></div>
        <div><h2 className="text-[24px] font-black">Customers also order</h2><div className="mt-4 grid grid-cols-2 gap-3">{others.filter((x) => x.isBestseller).slice(0, 4).map((x) => <MiniPair key={x.id} dish={x} />)}</div></div>
      </section>
    </div>
  );
}
