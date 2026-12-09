"use client";
/**
 * Customer home (mobile): dark header with delivery location, the best running offer, search,
 * round category icons, popular dishes, then the whole menu as a 2-column grid — plus the
 * floating tab bar. First visit shows the red Welcome screen.
 */
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { DishCard, PopularCard } from "./Dish";
import { DesktopCart } from "./DesktopCart";
import { AddressSheet } from "./AddressSheet";
import { BottomNav } from "./BottomNav";
import { Icon } from "./Icon";
import { Welcome } from "./Welcome";
import { api } from "@/lib/api";
import { useCart } from "@/lib/cart";
import { useHotel } from "@/lib/hotel";
import { useSession } from "@/lib/session";
import { catIcon, useMenu } from "@/lib/useMenu";
import { cx, rupee } from "@/lib/format";
import { mediaSrc } from "@/lib/media";
import type { MenuSection, OrderStatus } from "@/lib/types";

interface Coupon { code: string; description: string | null; type: "FLAT" | "PERCENT"; value: number }
interface MyOrder { id: string; number: string; status: OrderStatus; label: string }
const LIVE: OrderStatus[] = ["PLACED", "PREPARING", "READY", "OUT_FOR_DELIVERY"];
const SEEN = "hotel.welcomed";

export function MenuView({ initialMenu }: { initialMenu: MenuSection[] | null }) {
  const router = useRouter();
  const { hotel } = useHotel();
  const { user } = useSession();
  const { spot, count, estTotal } = useCart();
  const { menu } = useMenu(initialMenu);
  const [vegOnly, setVegOnly] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [live, setLive] = useState<MyOrder | null>(null);
  const [welcome, setWelcome] = useState(false);
  const [q, setQ] = useState("");

  useEffect(() => {
    api<Coupon[]>("/coupons").then(setCoupons).catch(() => {});
    try { setWelcome(!localStorage.getItem(SEEN)); } catch { /* private mode */ }
  }, []);
  useEffect(() => {
    if (!user) { setLive(null); return; }
    api<MyOrder[]>("/orders").then((l) => setLive(l.find((o) => LIVE.includes(o.status)) ?? null)).catch(() => {});
  }, [user]);

  const sections = useMemo(() => (menu ?? []).map((c) => ({ ...c, items: c.items.filter((d) => !vegOnly || d.isVeg) })).filter((c) => c.items.length), [menu, vegOnly]);
  const all = sections.flatMap((c) => c.items);
  const popular = (all.filter((d) => d.isBestseller).length ? all.filter((d) => d.isBestseller) : all).slice(0, 8);
  const heroDish = all.find((d) => d.isBestseller && d.imageUrl) ?? all.find((d) => d.imageUrl);
  // Biggest running offer for the banner (percent offers read best as "27% EXTRA DISCOUNT").
  const offer = coupons.find((c) => c.type === "PERCENT") ?? coupons[0];
  const open = hotel?.open ?? true;
  const cover = mediaSrc(hotel?.coverUrl);
  const heroImg = mediaSrc(heroDish?.imageUrl);

  return (
    <main className="mx-auto min-h-screen max-w-md bg-white pb-32 lg:max-w-7xl lg:px-8 lg:pb-16 lg:pt-6">
      {welcome && <Welcome heroUrl={heroDish?.imageUrl} onStart={() => { try { localStorage.setItem(SEEN, "1"); } catch { /* ignore */ } setWelcome(false); }} />}

      {/* ---- dark header */}
      <header className="relative overflow-hidden rounded-b-[34px] bg-[#141414] px-5 pb-6 pt-[max(16px,env(safe-area-inset-top))] text-white lg:rounded-[34px] lg:px-12 lg:py-12">
        {cover && <Image src={cover} alt="" fill priority sizes="(min-width: 1024px) 1280px, 448px" className="object-cover opacity-35" />}
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_85%_45%,rgba(255,255,255,.08),transparent_40%)]" />
        {heroImg && (
          <div className="absolute -right-10 top-16 h-48 w-48 overflow-hidden rounded-full shadow-[0_20px_50px_rgba(0,0,0,.5)] lg:right-16 lg:top-1/2 lg:h-80 lg:w-80 lg:-translate-y-1/2">
            <Image src={heroImg} alt="" fill sizes="(min-width: 1024px) 320px, 192px" className="object-cover" />
          </div>
        )}
        <div className="relative flex items-center justify-between lg:hidden">
          <Link href={user ? "/account" : "/login?next=/"} className="grid h-11 w-11 place-items-center rounded-full bg-white/15 backdrop-blur" aria-label="Account"><Icon name="menu" /></Link>
          <button onClick={() => setSheet(true)} className="min-w-0 px-3 text-center" aria-label="Change delivery location">
            <span className="block text-[12.5px] text-white/70">Delivery location</span>
            <span className="flex items-center justify-center gap-1 text-[13.5px] font-semibold"><span className="text-deep"><Icon name="pin" size={16} /></span><span className="max-w-[190px] truncate">{spot ? spot.label.split("·").pop()!.trim() : "Set your location"}</span></span>
          </button>
          <Link href="/orders" className="grid h-11 w-11 place-items-center rounded-full bg-white/15 backdrop-blur" aria-label="My orders"><Icon name="bell" /></Link>
        </div>

        <div className="relative mt-7 max-w-[64%] lg:mt-0 lg:max-w-[52%]">
          {offer ? (
            <>
              <p className="flex items-center gap-3">
                <span className="num text-[52px] font-black leading-none text-deep lg:text-[84px]">{offer.type === "PERCENT" ? `${offer.value}%` : rupee(offer.value)}</span>
                <span className="text-[17px] font-semibold uppercase leading-tight lg:text-[24px]">{offer.type === "PERCENT" ? <>Extra<br />discount</> : <>Flat<br />off</>}</span>
              </p>
              <p className="mt-2 text-[14px] leading-snug text-white/90 lg:text-[17px]">{offer.description ?? `Use code ${offer.code}`} <span className="font-bold text-white">· {offer.code}</span></p>
            </>
          ) : (
            <>
              <p className="text-[30px] font-black leading-tight lg:text-[52px]">{hotel?.name ?? ""}</p>
              <p className="mt-1 text-[14px] text-white/85">{hotel?.tagline}</p>
            </>
          )}
        </div>

        <form className="relative mt-6 flex items-center gap-3 lg:mt-8 lg:max-w-xl" onSubmit={(e) => { e.preventDefault(); router.push(`/search?q=${encodeURIComponent(q)}`); }}>
          <label className="flex flex-1 items-center gap-2.5 rounded-full bg-white px-5 py-3.5 text-ink">
            <Icon name="search" className="text-ink-2" />
            <input className="w-full bg-transparent text-[15px] outline-none placeholder:text-mute" placeholder="Search dishes" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search dishes" />
          </label>
          <button type="button" onClick={() => setVegOnly((v) => !v)} className={cx("grid h-[50px] w-[50px] place-items-center rounded-full", vegOnly ? "bg-veg text-white" : "bg-white text-deep")} aria-pressed={vegOnly} aria-label="Veg only">
            {vegOnly ? <span className="text-[11px] font-black">VEG</span> : <Icon name="filter" />}
          </button>
        </form>
      </header>

      <div className="xl:mt-2 xl:grid xl:grid-cols-[minmax(0,1fr)_340px] xl:gap-8">
      <div className="min-w-0">
      {/* ---- hotel status */}
      <div className="mt-4 flex flex-wrap items-center gap-2 px-5 text-[12.5px] font-semibold lg:px-0 lg:pt-2">
        <span className={cx("rounded-full px-3 py-1.5", open ? "bg-ok/10 text-ok" : "bg-deep/10 text-deep")}>{open ? "● Open now" : "● Closed"}</span>
        {open && <span className="flex items-center gap-1 rounded-full bg-[#F6F4F2] px-3 py-1.5"><Icon name="clock" size={14} /> {hotel?.etaMinutes ?? "–"} min</span>}
        {hotel?.distanceKm != null && <span className="rounded-full bg-[#F6F4F2] px-3 py-1.5">{hotel.distanceKm} km</span>}
        {hotel && hotel.freeDeliveryAbove > 0 && <span className="rounded-full bg-[#F6F4F2] px-3 py-1.5">Free delivery above {rupee(hotel.freeDeliveryAbove)}</span>}
      </div>
      {!open && hotel?.reason && <p className="mx-5 mt-3 rounded-2xl bg-deep/10 p-3 text-center text-[14px] font-semibold text-deep lg:mx-0">{hotel.reason}</p>}
      {hotel?.deliverable === false && <p className="mx-5 mt-3 rounded-2xl bg-deep/10 p-3 text-center text-[14px] font-semibold text-deep lg:mx-0">Your location is {hotel.distanceKm} km away. We deliver up to {hotel.maxDeliveryKm} km.</p>}

      {live && (
        <Link href={`/orders/${live.id}`} className="mx-5 mt-4 flex items-center justify-between rounded-3xl bg-black p-4 text-white lg:mx-0">
          <span><span className="block text-[12px] text-white/60">Order #{live.number.slice(-4)}</span><span className="text-[15px] font-bold">{live.label}</span></span>
          <span className="rounded-full bg-white px-4 py-2 text-[13px] font-bold text-black">Track</span>
        </Link>
      )}

      {/* ---- categories */}
      <div className="rail mt-5 px-5 lg:mt-7 lg:gap-6 lg:px-0">
        {sections.map((c) => (
          <Link key={c.id} href={`/category/${c.id}`} className="flex w-[74px] flex-col items-center gap-2">
            {(() => {
              const pic = c.items.find((d) => d.imageUrl);
              return pic ? (
                <span className="relative h-[66px] w-[66px] overflow-hidden rounded-full border-2 border-white shadow-[0_4px_14px_rgba(0,0,0,.12)]">
                  <Image src={mediaSrc(pic.imageUrl!)} alt="" fill sizes="66px" className="object-cover" />
                </span>
              ) : <span className="grid h-[66px] w-[66px] place-items-center rounded-full border border-line bg-white text-[30px] shadow-[0_4px_14px_rgba(0,0,0,.06)]">{catIcon(c.name)}</span>;
            })()}
            <span className="line-clamp-2 text-center text-[12.5px] font-semibold leading-tight">{c.name}</span>
          </Link>
        ))}
      </div>

      {/* ---- popular */}
      {!!popular.length && (
        <section className="mt-6">
          <div className="flex items-center justify-between px-5 lg:px-0"><h2 className="text-[19px] font-extrabold lg:text-[24px]">Popular dishes</h2><Link href="/search" className="text-[13px] font-semibold text-mute">See all</Link></div>
          <div className="rail mt-3 px-5 pb-3 lg:px-0">{popular.map((d) => <PopularCard key={d.id} dish={d} open={open} />)}</div>
        </section>
      )}

      {/* ---- full menu */}
      {!menu && <div className="grid grid-cols-2 gap-3 px-5 pt-4 lg:grid-cols-4 lg:gap-5 lg:px-0">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-52 animate-pulse rounded-3xl bg-line/60" />)}</div>}
      {sections.map((c) => (
        <section key={c.id} className="mt-5 px-5 lg:mt-9 lg:px-0">
          <div className="flex items-center justify-between"><h2 className="text-[19px] font-extrabold lg:text-[24px]">{c.name}</h2><Link href={`/category/${c.id}`} className="text-[13px] font-semibold text-mute">See all</Link></div>
          <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-5">{c.items.slice(0, 4).map((d) => <DishCard key={d.id} dish={d} open={open} sub={c.name} />)}</div>
        </section>
      ))}
      {hotel && (
        <footer className="mt-8 px-6 text-[12px] leading-relaxed text-mute lg:mt-12 lg:px-0">
          <p className="font-semibold text-ink-2">{hotel.name}</p><p>{hotel.address}</p>
          {hotel.fssai && <p>FSSAI Lic. No. {hotel.fssai}</p>}{hotel.gstin && <p>GSTIN {hotel.gstin}</p>}
        </footer>
      )}
      </div>
      <aside className="hidden xl:block"><DesktopCart /></aside>
      </div>

      {count > 0 && (
        <Link href="/cart" className="fixed inset-x-0 bottom-[86px] z-[940] mx-auto flex max-w-[calc(28rem-32px)] animate-rise xl:hidden lg:bottom-8 items-center justify-between rounded-full bg-black px-5 py-3 text-white shadow-[0_10px_26px_rgba(0,0,0,.3)] max-[480px]:mx-4">
          <span className="text-[14px] font-semibold">{count} item{count > 1 ? "s" : ""} · <span className="num font-extrabold">{rupee(estTotal)}</span></span>
          <span className="text-[14px] font-bold">View cart ›</span>
        </Link>
      )}
      <BottomNav />
      <AddressSheet open={sheet} onClose={() => setSheet(false)} />
    </main>
  );
}
