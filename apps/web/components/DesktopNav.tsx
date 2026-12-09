"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { AddressSheet } from "./AddressSheet";
import { Icon } from "./Icon";
import { useCart } from "@/lib/cart";
import { useHotel } from "@/lib/hotel";
import { useSession } from "@/lib/session";
import { mediaSrc } from "@/lib/media";
import { rupee } from "@/lib/format";

/**
 * Top bar for the customer site on laptops/desktops (≥1024 px). On phones it's hidden and the
 * floating bottom tab bar is used instead, so the phone look stays exactly like the app.
 */
export function DesktopNav() {
  const path = usePathname() ?? "/";
  const router = useRouter();
  const { hotel } = useHotel();
  const { user } = useSession();
  const { count, estTotal, spot } = useCart();
  const [q, setQ] = useState("");
  const [sheet, setSheet] = useState(false);
  if (path.startsWith("/admin") || path.startsWith("/delivery")) return null;
  const logo = mediaSrc(hotel?.logoUrl);
  const link = (href: string, label: string, icon: string) => {
    const on = href === "/" ? path === "/" : path.startsWith(href);
    return (
      <Link href={href} className={`flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[14px] font-semibold transition ${on ? "bg-deep/10 text-deep" : "text-ink-2 hover:bg-[#F6F4F2]"}`}>
        <Icon name={icon} size={18} /> {label}
      </Link>
    );
  };
  return (
    <>
      <header className="fixed inset-x-0 top-0 z-[960] hidden h-[72px] border-b border-line bg-white/90 backdrop-blur lg:block">
        <div className="flex h-full items-center gap-5 px-8 2xl:px-12">
          <Link href="/" className="flex shrink-0 items-center gap-2.5">
            {logo ? <Image src={logo} alt="" width={40} height={40} className="h-10 w-10 rounded-full object-cover" />
              : <span className="grid h-10 w-10 place-items-center rounded-full bg-deep text-[18px] font-black text-white">{(hotel?.name ?? "H").slice(0, 1)}</span>}
            <span className="max-w-[180px] truncate text-[18px] font-extrabold">{hotel?.name ?? ""}</span>
          </Link>
          <button onClick={() => setSheet(true)} className="flex min-w-0 shrink items-center gap-1.5 rounded-full bg-[#F6F4F2] px-4 py-2 text-left" aria-label="Change delivery location">
            <span className="text-deep"><Icon name="pin" size={17} /></span>
            <span className="max-w-[200px] truncate text-[13.5px] font-semibold">{spot ? spot.label.split("·").pop()!.trim() : "Set delivery location"}</span>
            <Icon name="down" size={15} />
          </button>
          <form className="flex max-w-[560px] flex-1 items-center gap-2 rounded-full border border-line bg-white px-4 py-2.5" onSubmit={(e) => { e.preventDefault(); router.push(`/search?q=${encodeURIComponent(q)}`); }}>
            <Icon name="search" size={18} className="text-mute" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search biryani, dosa, parotta…" className="w-full bg-transparent text-[14.5px] outline-none placeholder:text-mute" aria-label="Search dishes" />
          </form>
          <nav className="ml-auto flex items-center gap-1">
            {link("/", "Menu", "home")}
            {link("/orders", "Orders", "receipt")}
            {link("/favourites", "Saved", "heart")}
            {user ? link("/account", "Account", "user") : link("/login", "Log in", "user")}
          </nav>
          <Link href="/cart" className="flex shrink-0 items-center gap-2 rounded-full bg-black px-5 py-2.5 text-white">
            <Icon name="cart" size={18} />
            <span className="text-[14px] font-bold">{count ? <>{count} · <span className="num">{rupee(estTotal)}</span></> : "Cart"}</span>
          </Link>
        </div>
      </header>
      <div className="hidden h-[72px] lg:block" aria-hidden />
      <AddressSheet open={sheet} onClose={() => setSheet(false)} />
    </>
  );
}
