"use client";
/**
 * Customer home on laptops / desktops (≥1024 px) — a proper restaurant website, not a stretched phone screen:
 *   hero (headline, location + search, live stats, food collage) → offers → "What's on your mind?" categories →
 *   three-column menu (sticky category list · dishes · sticky cart) → footer.
 * Phones keep the app layout (MenuView).
 */
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { AddressSheet } from "./AddressSheet";
import { AddButton, DishImage, VegMark } from "./Dish";
import { DesktopCart } from "./DesktopCart";
import { Icon } from "./Icon";
import { useToast } from "./Toast";
import { useCart } from "@/lib/cart";
import { useFavs } from "@/lib/favs";
import { useHotel } from "@/lib/hotel";
import { catIcon } from "@/lib/useMenu";
import { cx, rupee } from "@/lib/format";
import { mediaSrc } from "@/lib/media";
import type { Dish, MenuSection } from "@/lib/types";

interface Coupon { code: string; description: string | null; type: "FLAT" | "PERCENT"; value: number }
interface Live { id: string; number: string; label: string }

export function DesktopHome({ menu, coupons, live }: { menu: MenuSection[] | null; coupons: Coupon[]; live: Live | null }) {
  const router = useRouter();
  const toast = useToast();
  const { hotel } = useHotel();
  const { spot, coupon, setCoupon } = useCart();
  const [sheet, setSheet] = useState(false);
  const [q, setQ] = useState("");
  const [veg, setVeg] = useState(false);
  const [best, setBest] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const refs = useRef<Record<string, HTMLElement | null>>({});
  const rail = useRef<HTMLDivElement>(null);

  const sections = useMemo(
    () => (menu ?? []).map((c) => ({ ...c, items: c.items.filter((d) => (!veg || d.isVeg) && (!best || d.isBestseller)) })).filter((c) => c.items.length),
    [menu, veg, best],
  );
  const all = useMemo(() => (menu ?? []).flatMap((c) => c.items), [menu]);
  const photos = all.filter((d) => d.imageUrl && d.isAvailable);
  const hero = photos.find((d) => d.isBestseller) ?? photos[0];
  const side = photos.filter((d) => d.id !== hero?.id && d.isBestseller).slice(0, 2);
  const rated = all.filter((d) => d.rating);
  const avg = rated.length ? rated.reduce((a, d) => a + (d.rating ?? 0), 0) / rated.length : null;
  const ratings = rated.reduce((a, d) => a + (d.ratingCount ?? 0), 0);
  const open = hotel?.open ?? true;

  // Highlight the category you're reading in the left list.
  useEffect(() => {
    const io = new IntersectionObserver((entries) => {
      const top = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (top) setActive(top.target.id.replace("cat-", ""));
    }, { rootMargin: "-120px 0px -60% 0px" });
    Object.values(refs.current).forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, [sections]);

  const jump = (id: string) => refs.current[id]?.scrollIntoView({ behavior: "smooth", block: "start" });
  const search = () => router.push(`/search?q=${encodeURIComponent(q)}`);

  return (
    <div className="hidden bg-white lg:block">
      {/* ---------------- hero */}
      <section className="relative overflow-hidden bg-[linear-gradient(180deg,#FFF6EE_0%,#FFFFFF_100%)]">
        <div className="pointer-events-none absolute -right-40 -top-40 h-[620px] w-[620px] rounded-full bg-deep/10 blur-3xl" />
        <div className="relative grid grid-cols-[1.05fr_1fr] items-center gap-10 px-8 pb-12 pt-10 2xl:px-12">
          <div>
            <span className={cx("inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[13px] font-bold", open ? "bg-ok/10 text-ok" : "bg-deep/10 text-deep")}>
              <span className={cx("h-2 w-2 rounded-full", open ? "bg-ok" : "bg-deep")} />
              {open ? `Open now · delivering in ${hotel?.etaMinutes ?? 30} min` : hotel?.reason ?? "Closed right now"}
            </span>
            <h1 className="mt-5 text-[58px] font-black leading-[1.04] tracking-[-0.02em]">
              Hot, fresh food<br />from <span className="text-deep">{hotel?.name ?? "our kitchen"}</span><br />to your door.
            </h1>
            <p className="mt-5 max-w-[520px] text-[17px] leading-relaxed text-ink-2">
              {hotel?.tagline ? `${hotel.tagline}. ` : ""}Cooked when you order, delivered by our own riders — and you can watch every turn live on the map.
            </p>

            <form onSubmit={(e) => { e.preventDefault(); search(); }} className="mt-8 flex max-w-[600px] items-center rounded-2xl bg-white p-2 shadow-[0_18px_50px_rgba(30,27,24,.12)] ring-1 ring-line">
              <button type="button" onClick={() => setSheet(true)} className="flex min-w-0 max-w-[210px] items-center gap-2 rounded-xl px-3 py-3 text-left hover:bg-[#F6F4F2]">
                <span className="text-deep"><Icon name="pin" size={20} /></span>
                <span className="min-w-0">
                  <span className="block text-[11px] font-semibold uppercase tracking-wide text-mute">Deliver to</span>
                  <span className="block truncate text-[14px] font-bold">{spot ? spot.label.split("·").pop()!.trim() : "Set location"}</span>
                </span>
              </button>
              <span className="mx-1 h-9 w-px bg-line" />
              <label className="flex flex-1 items-center gap-2 px-3">
                <Icon name="search" size={19} className="text-mute" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search for biryani, dosa, parotta…" className="w-full bg-transparent py-3 text-[15px] outline-none placeholder:text-mute" />
              </label>
              <button className="rounded-xl bg-black px-6 py-3.5 text-[15px] font-bold text-white transition hover:bg-ink">Find food</button>
            </form>

            <dl className="mt-9 flex gap-10">
              {avg && <Stat k={<><span className="text-gold">★</span> {avg.toFixed(1)}</>} v={`${ratings.toLocaleString("en-IN")}+ ratings`} />}
              <Stat k={`${hotel?.etaMinutes ?? 30} min`} v="average delivery" />
              {hotel && hotel.freeDeliveryAbove > 0 ? <Stat k="Free" v={`delivery above ${rupee(hotel.freeDeliveryAbove)}`} /> : <Stat k="Live" v="rider tracking" />}
            </dl>
          </div>

          {/* collage */}
          <div className="relative ml-auto h-[500px] w-full max-w-[640px]">
            <div className="absolute right-6 top-4 h-[440px] w-[440px] rounded-full bg-deep" />
            {hero && (
              <Link href={`/dish/${hero.id}`} className="absolute right-12 top-10 h-[400px] w-[400px] overflow-hidden rounded-full border-[10px] border-white shadow-[0_30px_70px_rgba(0,0,0,.28)] transition duration-500 hover:scale-[1.02]">
                <Image src={mediaSrc(hero.imageUrl!)} alt={hero.name} fill priority sizes="400px" className="object-cover" />
              </Link>
            )}
            {side[0] && <FloatCard dish={side[0]} className="bottom-6 left-0" open={open} />}
            {side[1] && <FloatCard dish={side[1]} className="left-10 top-2" open={open} compact />}
            {hero && (
              <div className="absolute bottom-24 right-0 rounded-2xl bg-white px-4 py-3 shadow-[0_14px_40px_rgba(0,0,0,.14)]">
                <p className="text-[12px] font-semibold text-mute">Today's favourite</p>
                <p className="text-[15px] font-extrabold">{hero.name}</p>
                <p className="num text-[14px] font-bold text-deep">{rupee(hero.price)}</p>
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="px-8 2xl:px-12">
        {live && (
          <Link href={`/orders/${live.id}`} className="mt-6 flex items-center justify-between rounded-3xl bg-black px-7 py-5 text-white transition hover:bg-ink">
            <span className="flex items-center gap-4">
              <span className="grid h-12 w-12 place-items-center rounded-full bg-white/10 text-[24px]">🛵</span>
              <span><span className="block text-[13px] text-white/60">Order #{live.number.slice(-4)}</span><span className="text-[18px] font-bold">{live.label}</span></span>
            </span>
            <span className="rounded-full bg-white px-6 py-2.5 text-[14px] font-bold text-black">Track live →</span>
          </Link>
        )}

        {/* ---------------- offers: one compact row */}
        {!!coupons.length && (
          <section className="mt-2 flex items-center gap-5">
            <div className="w-[150px] shrink-0">
              <p className="text-[20px] font-black leading-tight">Offers for you</p>
              <p className="text-[12.5px] text-mute">Tap to apply</p>
            </div>
            <div className="flex min-w-0 flex-1 gap-4 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {coupons.map((c, i) => {
                const on = coupon === c.code;
                return (
                  <button key={c.code} onClick={() => { setCoupon(c.code); toast(`${c.code} applied`); }}
                    className={cx("group flex min-w-[300px] max-w-[360px] flex-1 items-center gap-3.5 rounded-2xl border p-3 pr-4 text-left transition hover:-translate-y-0.5 hover:shadow-[0_10px_30px_rgba(0,0,0,.08)]", on ? "border-ok bg-ok/5" : "border-line bg-white")}>
                    <span className={cx("grid h-12 w-12 shrink-0 place-items-center rounded-xl text-[13px] font-black text-white", i % 3 === 0 ? "bg-deep" : i % 3 === 1 ? "bg-[#141414]" : "bg-ok")}>
                      {c.type === "PERCENT" ? `${c.value}%` : `₹${Math.round(c.value / 100)}`}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-extrabold">{c.type === "PERCENT" ? `${c.value}% OFF` : `${rupee(c.value)} OFF`} <span className="ml-1 rounded-md border border-dashed border-ink-2/40 px-1.5 py-0.5 text-[11px] font-bold tracking-wider text-ink-2">{c.code}</span></span>
                      <span className="block truncate text-[12.5px] text-mute">{c.description ?? "On your order"}</span>
                    </span>
                    <span className={cx("shrink-0 text-[13px] font-bold", on ? "text-ok" : "text-deep")}>{on ? "✓ Applied" : "Apply"}</span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* ---------------- categories */}
        <section className="mt-10">
          <div className="flex items-end justify-between">
            <Heading title="What's on your mind?" />
            <div className="flex gap-2">
              <button onClick={() => rail.current?.scrollBy({ left: -560, behavior: "smooth" })} className="grid h-10 w-10 place-items-center rounded-full bg-[#F0EEEC] transition hover:bg-line" aria-label="Scroll left"><Icon name="back" size={18} /></button>
              <button onClick={() => rail.current?.scrollBy({ left: 560, behavior: "smooth" })} className="grid h-10 w-10 rotate-180 place-items-center rounded-full bg-[#F0EEEC] transition hover:bg-line" aria-label="Scroll right"><Icon name="back" size={18} /></button>
            </div>
          </div>
          <div ref={rail} className="mt-5 grid auto-cols-[minmax(112px,1fr)] grid-flow-col gap-4 overflow-x-auto scroll-smooth pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {(menu ?? []).map((c) => {
              const pic = c.items.find((d) => d.imageUrl);
              return (
                <button key={c.id} onClick={() => jump(c.id)} className="group flex flex-col items-center gap-2.5">
                  <span className="relative grid h-[112px] w-[112px] place-items-center overflow-hidden rounded-full bg-[radial-gradient(circle_at_30%_25%,#FFF3E6,#F3E7DA)] shadow-[0_8px_22px_rgba(30,27,24,.10)] ring-4 ring-white transition duration-300 group-hover:-translate-y-1 group-hover:shadow-[0_14px_30px_rgba(30,27,24,.16)]">
                    {pic ? <Image src={mediaSrc(pic.imageUrl!)} alt="" fill sizes="112px" className="object-cover transition duration-500 group-hover:scale-110" /> : <span className="text-[46px] drop-shadow-[0_6px_10px_rgba(0,0,0,.15)]">{catIcon(c.name)}</span>}
                  </span>
                  <span className="text-center text-[14px] font-bold leading-tight text-ink-2 group-hover:text-ink">{c.name}</span>
                </button>
              );
            })}
          </div>
        </section>

      </div>

      {/* ---------------- menu: sidebar at the left edge · dishes · cart (like a dashboard) */}
      <section className="mt-10 grid grid-cols-[250px_minmax(0,1fr)_360px] border-t border-line 2xl:grid-cols-[270px_minmax(0,1fr)_380px]">
        <nav className="sticky top-[72px] h-[calc(100vh-72px)] self-start overflow-y-auto border-r border-line bg-white py-8 pl-5 pr-4 2xl:pl-9" aria-label="Menu categories">
          <p className="px-3 text-[12px] font-bold uppercase tracking-wider text-mute">Menu</p>
          <ul className="mt-3 space-y-0.5">
            {sections.map((c) => (
              <li key={c.id}>
                <button onClick={() => jump(c.id)} className={cx("flex w-full items-center justify-between rounded-xl border-l-4 px-3 py-2.5 text-left text-[14.5px] transition", active === c.id ? "border-deep bg-deep/10 font-bold text-deep" : "border-transparent font-semibold text-ink-2 hover:bg-[#F6F4F2]")}>
                  <span className="truncate">{c.name}</span><span className="text-[12px] text-mute">{c.items.length}</span>
                </button>
              </li>
            ))}
          </ul>
          {hotel && (
            <div className="mt-8 rounded-2xl bg-[#F6F4F2] p-4 text-[12.5px] leading-relaxed text-ink-2">
              <p className="font-bold text-ink">{hotel.name}</p>
              <p>Open {hotel.hours}</p>
              {hotel.freeDeliveryAbove > 0 && <p className="mt-1 font-semibold text-ok">Free delivery above {rupee(hotel.freeDeliveryAbove)}</p>}
            </div>
          )}
        </nav>

        <div className="min-w-0 px-8 py-8">
          <div className="flex items-center gap-3">
            <Toggle on={veg} onClick={() => setVeg((v) => !v)} label="Veg only" color="bg-veg" />
            <Toggle on={best} onClick={() => setBest((v) => !v)} label="Bestsellers" color="bg-gold" />
            <span className="ml-auto text-[13px] text-mute">{sections.reduce((a, c) => a + c.items.length, 0)} dishes</span>
          </div>
          {!menu && <div className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-6">{Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-[300px] animate-pulse rounded-2xl bg-line/60" />)}</div>}
          {menu && !sections.length && <p className="mt-16 text-center text-mute">No dishes match these filters.</p>}
          {sections.map((c) => (
            <section key={c.id} id={`cat-${c.id}`} ref={(el) => { refs.current[c.id] = el; }} className="scroll-mt-[90px] pt-8">
              <h2 className="text-[24px] font-black">{c.name} <span className="text-[15px] font-semibold text-mute">· {c.items.length}</span></h2>
              <div className="mt-5 grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-x-6 gap-y-9">{c.items.map((d) => <MenuCard key={d.id} dish={d} open={open} />)}</div>
            </section>
          ))}
        </div>

        <aside className="sticky top-[72px] self-start py-8 pr-8 2xl:pr-12"><DesktopCart /></aside>
      </section>

      {/* ---------------- footer */}
      <footer className="mt-24 bg-[#141414] text-white/80">
        <div className="grid grid-cols-[1.4fr_1fr_1fr_1fr] gap-10 px-8 py-14 2xl:px-12">
          <div>
            <p className="text-[26px] font-black text-white">{hotel?.name}</p>
            <p className="mt-2 max-w-[320px] text-[14px] leading-relaxed">{hotel?.tagline ?? "Fresh food, delivered by our own riders."}</p>
            <p className="mt-5 text-[13px]">Open {hotel?.hours ?? ""}</p>
          </div>
          <FootCol title="Order">
            <Link href="/search">Full menu</Link><Link href="/orders">Track an order</Link><Link href="/favourites">Saved dishes</Link><Link href="/cart">Cart</Link>
          </FootCol>
          <FootCol title="Visit us">
            <span>{hotel?.address}</span>
            {hotel?.phone && <a href={`tel:${hotel.phone}`}>{hotel.phone}</a>}
          </FootCol>
          <FootCol title="On your phone">
            <span>Open this site on your phone and tap <b className="text-white">Install app</b> — it works like an app, no Play Store needed.</span>
          </FootCol>
        </div>
        <div className="border-t border-white/10">
          <div className="flex justify-between px-8 py-5 2xl:px-12 text-[12px] text-white/50">
            <span>© {new Date().getFullYear()} {hotel?.name}</span>
            <span>{[hotel?.fssai && `FSSAI ${hotel.fssai}`, hotel?.gstin && `GSTIN ${hotel.gstin}`].filter(Boolean).join(" · ")}</span>
          </div>
        </div>
      </footer>
      <AddressSheet open={sheet} onClose={() => setSheet(false)} />
    </div>
  );
}

function Stat({ k, v }: { k: React.ReactNode; v: string }) {
  return <div><dt className="num text-[26px] font-black">{k}</dt><dd className="text-[13px] font-medium text-mute">{v}</dd></div>;
}
function Heading({ title, sub }: { title: string; sub?: string }) {
  return <div><h2 className="text-[30px] font-black tracking-tight">{title}</h2>{sub && <p className="mt-1 text-[14px] text-mute">{sub}</p>}</div>;
}
function Toggle({ on, onClick, label, color }: { on: boolean; onClick: () => void; label: string; color: string }) {
  return (
    <button onClick={onClick} aria-pressed={on} className={cx("flex items-center gap-2.5 rounded-full border px-4 py-2 text-[14px] font-bold transition", on ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-ink-2")}>
      <span className={cx("relative h-5 w-9 rounded-full transition", on ? color : "bg-line")}><span className={cx("absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all", on ? "left-[18px]" : "left-0.5")} /></span>
      {label}
    </button>
  );
}
function FootCol({ title, children }: { title: string; children: React.ReactNode }) {
  return <div><p className="text-[13px] font-bold uppercase tracking-wider text-white">{title}</p><div className="mt-4 flex flex-col gap-2.5 text-[14px] [&_a:hover]:text-white">{children}</div></div>;
}

/** Small floating dish card on the hero collage. */
function FloatCard({ dish, className, open, compact }: { dish: Dish; className: string; open: boolean; compact?: boolean }) {
  return (
    <div className={cx("absolute flex items-center gap-3 rounded-2xl bg-white p-2.5 pr-4 shadow-[0_14px_40px_rgba(0,0,0,.14)]", className)}>
      <Link href={`/dish/${dish.id}`}><DishImage dish={dish} sizes="64px" className={cx("rounded-xl", compact ? "h-12 w-12" : "h-16 w-16")} /></Link>
      <div>
        <p className="max-w-[150px] truncate text-[14px] font-extrabold">{dish.name}</p>
        <p className="num text-[13px] font-bold text-mute">{rupee(dish.price)}{dish.rating ? <span className="ml-2 text-gold">★ {dish.rating.toFixed(1)}</span> : null}</p>
      </div>
      {!compact && <AddButton dish={dish} size="sm" disabled={!open || !dish.isAvailable} />}
    </div>
  );
}

/** Desktop dish card, Swiggy style: big photo with price on a dark fade, bold name, green rating badge, one-line description, ADD. */
function MenuCard({ dish, open }: { dish: Dish; open: boolean }) {
  const { isFav, toggle } = useFavs();
  const off = !dish.isAvailable;
  return (
    <article className={cx("group flex flex-col transition duration-300 hover:-translate-y-1", off && "opacity-60")}>
      <div className="relative">
        <Link href={`/dish/${dish.id}`} className="relative block overflow-hidden rounded-2xl shadow-[0_8px_24px_rgba(30,27,24,.10)]">
          <DishImage dish={dish} sizes="(min-width: 1536px) 320px, 280px" className={cx("aspect-[3/2] w-full transition duration-500 group-hover:scale-105", off && "grayscale")} />
          <span className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/80 to-transparent" />
          <span className="num absolute bottom-2.5 left-3.5 text-[20px] font-black tracking-tight text-white">{rupee(dish.price)}</span>
        </Link>
        {dish.isBestseller && <span className="absolute left-3 top-3 rounded-md bg-deep px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white">Bestseller</span>}
        <button onClick={() => toggle(dish.id)} aria-label="Save" className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full bg-white/90 text-deep shadow">
          <Icon name="heart" size={16} fill={isFav(dish.id) ? "currentColor" : "none"} />
        </button>
        <div className="absolute -bottom-4 right-3">{off ? <span className="rounded-lg bg-black/80 px-3 py-1.5 text-[12px] font-bold text-white">Not available</span> : <AddButton dish={dish} size="sm" disabled={!open} />}</div>
      </div>
      <div className="px-1 pt-3">
        <Link href={`/dish/${dish.id}`} className="line-clamp-1 pr-24 text-[17px] font-extrabold leading-snug hover:text-deep">{dish.name}</Link>
        <p className="mt-1 flex items-center gap-1.5 text-[14px] font-bold">
          {dish.rating ? <><span className="grid h-[18px] w-[18px] place-items-center rounded-full bg-ok text-[10px] text-white">★</span>{dish.rating.toFixed(1)}<span className="font-semibold text-mute">({dish.ratingCount}+)</span><span className="text-mute">•</span></> : null}
          <VegMark veg={dish.isVeg} /><span className="font-semibold text-ink-2">{dish.isVeg ? "Veg" : "Non-veg"}</span>
        </p>
        {dish.description && <p className="mt-1 line-clamp-1 text-[14px] text-mute">{dish.description}</p>}
      </div>
    </article>
  );
}
