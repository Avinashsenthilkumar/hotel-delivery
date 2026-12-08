"use client";
/**
 * Desktop admin shell: sidebar, top bar (hotel name, "Taking orders" switch, sound), login gate,
 * and the new-order ring that works on every admin page — it keeps ringing every few seconds
 * until every new order is accepted or rejected.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { OtpLogin } from "@/components/OtpLogin";
import { useToast } from "@/components/Toast";
import { api, ApiError } from "@/lib/api";
import { getSocket } from "@/lib/socket";
import { useSession } from "@/lib/session";
import { useHotel } from "@/lib/hotel";
import { ring, soundReady, unlockSound } from "@/lib/sound";
import { cx } from "@/lib/format";
import { Icon } from "@/components/Icon";
import { mediaSrc } from "@/lib/media";

// Top pill navigation (main work) and the left icon rail (the rest), like the reference dashboard.
const NAV = [
  { href: "/admin", label: "Dashboard", icon: "grid", staff: true },
  { href: "/admin/live", label: "Live orders", icon: "bell", staff: true },
  { href: "/admin/orders", label: "Orders", icon: "receipt", staff: true },
  { href: "/admin/menu", label: "Menu", icon: "utensils", staff: true },
  { href: "/admin/boys", label: "Delivery", icon: "bike", staff: true },
  { href: "/admin/reports", label: "Reports", icon: "chart", staff: true },
];
const RAIL = [
  { href: "/admin", label: "Dashboard", icon: "home", staff: true },
  { href: "/admin/customers", label: "Customers", icon: "users", staff: true },
  { href: "/admin/offers", label: "Offers", icon: "tag", staff: false },
  { href: "/admin/settings", label: "Settings", icon: "settings", staff: false },
];

const Ctx = createContext<{ pending: number; recount: () => void; isOwner: boolean }>({ pending: 0, recount: () => {}, isOwner: false });
export const useAdmin = () => useContext(Ctx);

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { user, ready, signOut } = useSession();
  const { hotel, reload } = useHotel();
  const path = usePathname();
  const toast = useToast();
  const [pending, setPending] = useState(0);
  const [sound, setSound] = useState(false);
  const [taking, setTaking] = useState<boolean | null>(null);
  const [alert, setAlert] = useState<string | null>(null);
  const pendingRef = useRef(0);
  const staff = user?.role === "ADMIN" || user?.role === "STAFF";
  const isOwner = user?.role === "ADMIN";

  const recount = useCallback(() => {
    api<{ total: number }>("/admin/orders?status=PLACED").then((r) => { setPending(r.total); pendingRef.current = r.total; }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!staff) return;
    recount();
    api<{ acceptingOrders: boolean }>("/admin/settings").then((s) => setTaking(s.acceptingOrders)).catch(() => {});
    const t = setInterval(recount, 20_000);
    return () => clearInterval(t);
  }, [staff, recount]);

  // Ring every 6 s while any order is waiting to be accepted.
  useEffect(() => {
    const t = setInterval(() => { if (pendingRef.current > 0) ring(); }, 6000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!staff) return;
    let off = () => {};
    getSocket().then((s) => {
      if (!s) return;
      const onNew = (o: { number: string; total: number; items: unknown[] }) => {
        pendingRef.current += 1;
        setPending((p) => p + 1);
        ring();
        toast(`🔔 New order #${o.number.slice(-4)}`);
        try {
          if (document.hidden && "Notification" in window && Notification.permission === "granted") new Notification("New order", { body: `#${o.number.slice(-4)} · ${o.items.length} items` });
        } catch { /* ignore */ }
      };
      const onUpdated = () => recount();
      const onAlert = (a: { message: string; ring?: boolean; level: string }) => { setAlert(a.message); if (a.ring || a.level === "critical") ring(); };
      const onSettings = (x: { acceptingOrders: boolean }) => { setTaking(x.acceptingOrders); reload(); };
      s.on("order:new", onNew); s.on("order:updated", onUpdated); s.on("sla:alert", onAlert); s.on("settings:changed", onSettings);
      off = () => { s.off("order:new", onNew); s.off("order:updated", onUpdated); s.off("sla:alert", onAlert); s.off("settings:changed", onSettings); };
    });
    return () => off();
  }, [staff, recount, toast, reload]);

  function enableSound() {
    setSound(unlockSound());
    try { if ("Notification" in window && Notification.permission === "default") Notification.requestPermission(); } catch { /* ignore */ }
    setTimeout(() => { ring(); setSound(soundReady()); }, 100);
  }

  async function toggleTaking() {
    try {
      const s = await api<{ acceptingOrders: boolean }>("/admin/settings", { method: "PATCH", body: { acceptingOrders: !taking } });
      setTaking(s.acceptingOrders);
      toast(s.acceptingOrders ? "Taking orders again" : "Paused — customers see “not taking orders”");
      reload();
    } catch (e) { toast(e instanceof ApiError ? e.message : "Couldn't change"); }
  }

  if (!ready) return null;
  if (!staff)
    return (
      <div className="grid min-h-screen place-items-center bg-paper p-6">
        <div className="w-full max-w-sm">
          <p className="mb-8 text-3xl font-black tracking-tight text-deep">{hotel?.name ?? "Hotel"} <span className="text-ink">admin</span></p>
          {user && <p className="mb-6 rounded-xl bg-coral/10 p-3 text-sm font-semibold text-coral-ink">This number doesn&apos;t have admin access. Log in with the owner or staff number.</p>}
          <OtpLogin title="Admin login" hint="Demo: owner 9000000001 · counter staff 9000000002" />
        </div>
      </div>
    );

  const isOn = (href: string) => (href === "/admin" ? path === "/admin" : path.startsWith(href));
  const initials = (user?.phone ?? "").slice(-2);
  const logo = mediaSrc(hotel?.logoUrl);
  return (
    <Ctx.Provider value={{ pending, recount, isOwner }}>
      {/* Admin uses an orange accent (overrides the hotel's brand colour inside the dashboard only). */}
      <div className="min-h-screen bg-[#ECEBEF] p-0 font-admin md:p-4" style={{ "--brand": "244 81 30" } as React.CSSProperties} onClick={() => { if (!soundReady()) setSound(unlockSound() && soundReady()); }}>
        <div className="flex min-h-screen overflow-hidden bg-[#F7F7F9] md:min-h-[calc(100vh-32px)] md:rounded-[32px] md:shadow-[0_20px_60px_rgba(0,0,0,.08)]">
          {/* icon rail */}
          <aside className="sticky top-0 hidden h-screen w-[76px] shrink-0 flex-col items-center gap-3 bg-white py-5 md:flex md:h-auto">
            <span className="mb-3 grid h-11 w-11 place-items-center overflow-hidden rounded-2xl adm-grad text-[15px] font-black">
              {logo ? <img src={logo} alt="" className="h-full w-full object-cover" /> : (hotel?.name ?? "H").slice(0, 1)}
            </span>
            {RAIL.filter((n) => isOwner || n.staff).map((n) => (
              <Link key={n.href + n.icon} href={n.href} title={n.label} aria-label={n.label}
                className={cx("grid h-11 w-11 place-items-center rounded-full transition", isOn(n.href) ? "adm-grad shadow-[0_8px_18px_rgba(244,81,30,.35)]" : "bg-[#F4F4F6] text-ink-2 hover:bg-[#ECECEF]")}>
                <Icon name={n.icon} size={19} />
              </Link>
            ))}
            <div className="mt-auto grid gap-3">
              <Link href="/" target="_blank" title="Customer site" className="grid h-11 w-11 place-items-center rounded-full bg-[#F4F4F6] text-ink-2"><Icon name="external" size={18} /></Link>
              <Link href="/delivery" target="_blank" title="Delivery app" className="grid h-11 w-11 place-items-center rounded-full bg-[#F4F4F6] text-ink-2"><Icon name="bike" size={18} /></Link>
              <button onClick={() => signOut()} title="Log out" className="grid h-11 w-11 place-items-center rounded-full bg-[#F4F4F6] text-ink-2"><Icon name="logout" size={18} /></button>
            </div>
          </aside>

          <div className="min-w-0 flex-1">
            {/* top bar */}
            <header className="sticky top-0 z-[900] flex items-center gap-3 bg-[#F7F7F9]/95 px-4 py-3 backdrop-blur md:px-6">
              <nav className="flex flex-1 gap-1.5 overflow-x-auto md:justify-center" aria-label="Admin">
                {[...NAV, ...RAIL.slice(1)].filter((n) => isOwner || n.staff).map((n, i) => (
                  <Link key={n.href} href={n.href} className={cx("flex shrink-0 items-center gap-2 rounded-full px-4 py-2.5 text-[13.5px] font-semibold transition", i >= NAV.length && "md:hidden",
                    isOn(n.href) ? "adm-grad shadow-[0_8px_18px_rgba(244,81,30,.3)]" : "text-ink-2 hover:bg-white")}>
                    <Icon name={n.icon} size={17} /> {n.label}
                    {n.href === "/admin/live" && pending > 0 && <span className={cx("rounded-full px-1.5 text-[11px] font-black", isOn(n.href) ? "bg-white text-[#F4511E]" : "bg-[#F4511E] text-white")}>{pending}</span>}
                  </Link>
                ))}
              </nav>
              <div className="flex shrink-0 items-center gap-2">
                {taking != null && (
                  <button onClick={toggleTaking} title={taking ? "Taking orders — click to pause" : "Paused — click to resume"}
                    className={cx("hidden items-center gap-2 rounded-full px-3.5 py-2.5 text-[13px] font-bold sm:flex", taking ? "bg-ok/10 text-ok" : "bg-[#F4511E]/10 text-[#C2410C]")}>
                    <span className={cx("h-2 w-2 rounded-full", taking ? "animate-pulseDot bg-ok" : "bg-[#F4511E]")} /> {taking ? "Taking orders" : "Paused"}
                  </button>
                )}
                <button onClick={enableSound} title={sound && soundReady() ? "Sound on" : "Enable sound"} className={cx("grid h-11 w-11 place-items-center rounded-full bg-white", !(sound && soundReady()) && "text-[#F4511E]")}>
                  <Icon name={sound && soundReady() ? "volume" : "mute"} size={19} />
                </button>
                <Link href="/admin/live" className="relative grid h-11 w-11 place-items-center rounded-full bg-white" aria-label="New orders">
                  <Icon name="bell" size={19} />
                  {pending > 0 && <span className="absolute right-1 top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#F4511E] px-1 text-[10px] font-black text-white">{pending}</span>}
                </Link>
                <span className="grid h-11 w-11 place-items-center rounded-full bg-ink text-[13px] font-bold text-white" title={`${isOwner ? "Owner" : "Staff"} · ${user?.phone}`}>{initials}</span>
              </div>
            </header>
            {alert && (
              <div className="mx-4 mb-2 flex items-center justify-between rounded-2xl adm-grad px-5 py-3 text-[14px] font-bold md:mx-6">
                <span>⚠️ {alert}</span><button onClick={() => setAlert(null)} aria-label="Dismiss">✕</button>
              </div>
            )}
            <div className="px-4 pb-6 md:px-6">{children}</div>
          </div>
        </div>
      </div>
    </Ctx.Provider>
  );
}
