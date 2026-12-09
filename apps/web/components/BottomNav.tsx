"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./Icon";
import { useCart } from "@/lib/cart";
import { useSession } from "@/lib/session";
import { cx } from "@/lib/format";

/** Floating pill tab bar (Home · Cart · Search · Favourites · Profile). */
export function BottomNav() {
  const path = usePathname();
  const { count } = useCart();
  const { user } = useSession();
  const tabs = [
    { href: "/", icon: "home", label: "Home" },
    { href: "/cart", icon: "cart", label: "Cart", badge: count },
    { href: "/search", icon: "search", label: "Search" },
    { href: "/favourites", icon: "heart", label: "Saved" },
    { href: user ? "/account" : "/login?next=/account", icon: "user", label: "Profile" },
  ];
  return (
    <nav className="pointer-events-none fixed inset-x-0 bottom-0 z-[950] mx-auto max-w-md px-4 lg:hidden pb-[max(14px,env(safe-area-inset-bottom))]" aria-label="Main">
      <div className="pointer-events-auto flex items-center justify-between rounded-full bg-white px-2 py-2 shadow-[0_10px_30px_rgba(0,0,0,.14)]">
        {tabs.map((t) => {
          const on = t.href === "/" ? path === "/" : path.startsWith(t.href.split("?")[0]);
          return (
            <Link key={t.label} href={t.href} aria-label={t.label} aria-current={on ? "page" : undefined}
              className={cx("relative flex h-11 items-center justify-center gap-1.5 rounded-full transition-all", on ? "bg-deep/10 px-4 text-deep" : "w-11 text-ink-2")}>
              <Icon name={t.icon} size={21} />
              {on && <span className="text-[14px] font-bold">{t.label}</span>}
              {!!t.badge && !on && <span className="absolute right-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-deep px-1 text-[10px] font-black text-white">{t.badge}</span>}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
