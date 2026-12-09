"use client";
/** Dish details: big photo on the brand colour, rating-style facts, price + quantity, description, "Add more food", Add To Cart. */
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { DishImage, VegMark } from "@/components/Dish";
import { DesktopDish } from "@/components/DesktopDish";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/Toast";
import { useCart } from "@/lib/cart";
import { useHotel } from "@/lib/hotel";
import { useFavs } from "@/lib/favs";
import { useMenu } from "@/lib/useMenu";
import { cx, rupee } from "@/lib/format";

export default function DishPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const { menu, byId } = useMenu();
  const { hotel } = useHotel();
  const { qty, setQty, add } = useCart();
  const { isFav, toggle } = useFavs();
  const d = byId(id);
  const inCart = qty(id);
  const [n, setN] = useState(1);
  useEffect(() => { if (inCart) setN(inCart); }, [inCart]);
  const cat = menu?.find((c) => c.items.some((x) => x.id === id));
  const more = (cat?.items ?? []).filter((x) => x.id !== id && x.isAvailable).slice(0, 8);
  const open = hotel?.open ?? true;

  if (menu && !d) return <main className="mx-auto grid min-h-screen max-w-md place-items-center p-6 text-center"><div><p className="text-5xl">🍽️</p><p className="mt-2 font-bold">This dish isn&apos;t on the menu any more</p><Link href="/" className="btn-black mt-5">Back to menu</Link></div></main>;
  if (!d) return <main className="mx-auto min-h-screen max-w-md"><div className="h-[340px] animate-pulse rounded-b-[40px] bg-deep/60" /></main>;

  function addToCart() {
    if (!d) return;
    if (inCart) setQty(d.id, n);
    else for (let i = 0; i < n; i++) add(d);
    toast(`${d.name} added`);
    router.push("/cart");
  }

  return (
    <>
    <DesktopDish id={id} />
    <main className="mx-auto min-h-screen max-w-md bg-white pb-32 lg:hidden">
      <section className="relative h-[300px] rounded-b-[44px] bg-deep lg:sticky lg:top-[100px] lg:row-span-2 lg:h-[540px] lg:self-start lg:rounded-[44px]">
        <div className="absolute inset-0 rounded-b-[44px] lg:rounded-[44px] bg-[radial-gradient(circle_at_70%_30%,rgba(255,255,255,.22),transparent_50%)]" />
        <div className="relative grid grid-cols-[48px_1fr_48px] items-center px-4 pt-[max(14px,env(safe-area-inset-top))] text-white">
          <button onClick={() => (history.length > 1 ? router.back() : router.push("/"))} className="grid h-11 w-11 place-items-center rounded-full bg-white/20" aria-label="Back"><Icon name="back" /></button>
          <h1 className="text-center text-[19px] font-extrabold">Details</h1>
          <button onClick={() => toggle(d.id)} className="grid h-11 w-11 place-items-center justify-self-end rounded-full bg-white/20" aria-label="Save"><Icon name="heart" fill={isFav(d.id) ? "currentColor" : "none"} /></button>
        </div>
        <DishImage dish={d} sizes="(min-width: 1024px) 400px, 320px" priority className="absolute left-1/2 top-[86px] h-[260px] w-[260px] -translate-x-1/2 lg:top-[calc(50%+28px)] lg:h-[380px] lg:w-[380px] lg:-translate-y-1/2 rounded-full border-[6px] border-white shadow-[0_24px_50px_rgba(0,0,0,.3)]" />
      </section>

      <div className="px-5 pt-[64px] lg:px-0 lg:pt-4">
        <h2 className="text-center text-[26px] font-black leading-tight lg:text-left lg:text-[40px]">{d.name}</h2>
        <p className="mt-2 flex flex-wrap items-center justify-center gap-x-4 lg:justify-start gap-y-1 text-[14px] text-ink-2">
          {d.rating ? <span className="flex items-center gap-1 font-semibold text-ink"><span className="text-[#F59E0B]">★</span> {d.rating.toFixed(1)} <span className="font-normal text-mute">({d.ratingCount}+ reviews)</span></span> : null}
          <span className="flex items-center gap-1.5"><VegMark veg={d.isVeg} /> {d.isVeg ? "Veg" : "Non-veg"}</span>
          {d.isBestseller && <span className="font-semibold text-gold">★ Bestseller</span>}
          {open && <span className="flex items-center gap-1"><span className="text-ok"><Icon name="clock" size={16} /></span> Delivery in {hotel?.etaMinutes ?? 30} min</span>}
        </p>
        <div className="mt-5 flex items-center justify-between border-t border-line pt-4">
          <span className="num text-[30px] font-black">{rupee(d.price)}</span>
          <div className="flex items-center gap-4 rounded-full border border-line px-3 py-2">
            <button onClick={() => setN((x) => Math.max(1, x - 1))} aria-label="Less"><Icon name="minus" size={18} /></button>
            <span className="num w-6 text-center text-[17px] font-bold">{String(n).padStart(2, "0")}</span>
            <button onClick={() => setN((x) => Math.min(20, x + 1))} aria-label="More"><Icon name="plus" size={18} /></button>
          </div>
        </div>
        {d.imageCredit && <p className="mt-2 text-center text-[11px] text-mute">{d.imageCredit}</p>}
        {d.description && (<><h3 className="mt-5 text-[18px] font-extrabold">About this dish</h3><p className="mt-1.5 text-[14.5px] leading-relaxed text-mute">{d.description}</p></>)}
        {!!more.length && (
          <>
            <h3 className="mt-6 text-[18px] font-extrabold">Add more food</h3>
            <div className="rail mt-3 pb-2">
              {more.map((m) => (
                <Link key={m.id} href={`/dish/${m.id}`} replace className="w-[130px]">
                  <DishImage dish={m} sizes="130px" className="h-[100px] rounded-2xl" />
                  <p className="mt-1.5 truncate text-[13px] font-semibold">{m.name}</p>
                  <p className="num text-[13px] font-bold">{rupee(m.price)}</p>
                </Link>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-[900] mx-auto max-w-md bg-gradient-to-t from-white via-white to-white/0 px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-6 lg:static lg:col-start-2 lg:mx-0 lg:mt-6 lg:max-w-none lg:bg-none lg:p-0">
        <button className={cx("btn-black")} disabled={!open || !d.isAvailable} onClick={addToCart}>
          {!d.isAvailable ? "Not available now" : !open ? "Closed now" : inCart ? `Update cart · ${rupee(d.price * n)}` : `Add To Cart · ${rupee(d.price * n)}`}
        </button>
      </div>
    </main>
    </>
  );
}
