"use client";
/**
 * Admin home dashboard: new orders to accept, kitchen / road / delivered counts, a live delivery on the map,
 * order trends, popular dishes, the delivery boys' map and recent orders. Updates live over the socket.
 */
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { LiveMap, MapPoint } from "@/components/LiveMap";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/Toast";
import { ChoiceSheet } from "@/components/Sheets";
import { useAdmin } from "@/components/admin/AdminShell";
import { minsAgo } from "@/components/admin/common";
import { OrderDrawer, REJECT_REASONS } from "@/components/admin/OrderDrawer";
import { api, ApiError } from "@/lib/api";
import { getSocket } from "@/lib/socket";
import { useRoadRoute } from "@/lib/useRoadRoute";
import { clock, cx, rupee, tintFor } from "@/lib/format";
import { mediaSrc } from "@/lib/media";
import { metres, type LL } from "@/lib/geo";
import type { BoyLive, Order, Suggestion } from "@/lib/types";

interface Board {
  orders: Order[]; finished: Order[];
  stats: { placedToday: number; deliveredToday: number; salesToday: number; inKitchen: number; outForDelivery: number; ready: number; deliveredYesterday: number; salesYesterday: number };
  boys: BoyLive[]; suggestions: Suggestion[];
  hotel: { name: string; lat: number; lng: number; prepMinutes: number };
}
interface Trend { range: "week" | "month"; buckets: { key: string; label: string; orders: number; sales: number }[]; change: number | null }
interface MenuItem { id: string; name: string; description: string | null; price: number; imageUrl: string | null; isAvailable: boolean; isVeg: boolean }
interface MenuCat { id: string; name: string; items: MenuItem[] }

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

/** Smooth area sparkline of orders per hour (up to the current hour). */
function Spark({ buckets }: { buckets: { key: string; label: string; orders: number }[] }) {
  const now = new Date().getHours();
  const pts = buckets.slice(0, now + 1);
  const W = 520, H = 150, P = 10;
  if (!pts.length) return <div className="mt-3 h-[150px] animate-pulse rounded-2xl bg-[#F4F4F6]" />;
  const mx = Math.max(1, ...pts.map((p) => p.orders));
  const x = (i: number) => P + (i / 23) * (W - 2 * P), y = (v: number) => H - 22 - (v / mx) * (H - 44);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.orders).toFixed(1)}`).join(" ");
  const last = pts[pts.length - 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 h-[150px] w-full" role="img" aria-label="Orders per hour today">
      <defs><linearGradient id="spk" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#F4511E" stopOpacity=".35" /><stop offset="1" stopColor="#F4511E" stopOpacity="0" /></linearGradient></defs>
      {[0, 6, 12, 18, 23].map((h) => <text key={h} x={x(h)} y={H - 4} fontSize="11" fill="#8E857B" textAnchor="middle">{h % 12 || 12}{h < 12 ? "a" : "p"}</text>)}
      <path d={`${line} L${x(pts.length - 1)},${H - 22} L${x(0)},${H - 22} Z`} fill="url(#spk)" />
      <path d={line} fill="none" stroke="#F4511E" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={x(pts.length - 1)} cy={y(last.orders)} r="6" fill="#fff" stroke="#F4511E" strokeWidth="3" />
      <text x={Math.min(x(pts.length - 1), W - 40)} y={Math.max(14, y(last.orders) - 12)} fontSize="12" fontWeight="700" fill="#1E1B18" textAnchor="middle">{last.orders}</text>
    </svg>
  );
}

const pct = (a: number, b: number) => (b ? Math.round(((a - b) / b) * 1000) / 10 : null);
const initials = (n: string | null | undefined) => (n ?? "?").split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

export default function Dashboard() {
  const router = useRouter();
  const toast = useToast();
  const { recount } = useAdmin();
  const [b, setB] = useState<Board | null>(null);
  const [trend, setTrend] = useState<Trend | null>(null);
  const [range, setRange] = useState<"week" | "month">("month");
  const [top, setTop] = useState<{ name: string; qty: number }[]>([]);
  const [menu, setMenu] = useState<MenuCat[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [reject, setReject] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [today, setToday] = useState<Trend | null>(null);
  const [hours, setHours] = useState<Trend | null>(null);

  const load = useCallback(() => api<Board>("/admin/board").then(setB).catch(() => {}), []);
  useEffect(() => {
    load();
    api<{ topItems: { name: string; qty: number }[] }>("/admin/reports?days=30").then((r) => setTop(r.topItems)).catch(() => {});
    api<MenuCat[]>("/admin/menu").then(setMenu).catch(() => {});
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [load]);
  useEffect(() => { api<Trend>(`/admin/trends?range=${range}`).then(setTrend).catch(() => {}); }, [range]);
  useEffect(() => {
    const f = () => api<Trend>("/admin/trends?range=day").then(setToday).catch(() => {});
    f();
    api<Trend>("/admin/trends?range=hours").then(setHours).catch(() => {});
    const t = setInterval(f, 60_000);
    return () => clearInterval(t);
  }, [b?.stats.placedToday]);
  useEffect(() => {
    let off = () => {};
    getSocket().then((s) => {
      if (!s) return;
      const onAny = () => load();
      const onMoved = (m: { boyId: string; lat: number; lng: number; heading: number | null; at: number }) =>
        setB((p) => p && { ...p, boys: p.boys.map((x) => (x.id === m.boyId ? { ...x, lat: m.lat, lng: m.lng, heading: m.heading, lastPingAt: m.at } : x)) });
      s.on("order:new", onAny); s.on("order:updated", onAny); s.on("boy:moved", onMoved); s.on("boy:status", onAny);
      off = () => { s.off("order:new", onAny); s.off("order:updated", onAny); s.off("boy:moved", onMoved); s.off("boy:status", onAny); };
    });
    return () => off();
  }, [load]);

  const items = useMemo(() => menu.flatMap((c) => c.items), [menu]);
  const itemById = (id: string | null) => items.find((i) => i.id === id);
  const popular = (top.length ? top.map((t) => ({ t, m: items.find((i) => i.name === t.name) })).filter((x) => x.m) : items.slice(0, 8).map((m) => ({ t: { name: m.name, qty: 0 }, m }))).slice(0, 8);

  // Delivery tracking card: the first order on the road (else the first ready one with a boy).
  const road = b?.orders.find((o) => o.status === "OUT_FOR_DELIVERY") ?? b?.orders.find((o) => o.status === "READY" && o.deliveryBoyId);
  const roadBoy = road && b?.boys.find((x) => x.id === road.deliveryBoyId);
  const boyLL: LL | null = roadBoy?.lat != null ? [roadBoy.lat, roadBoy.lng!] : null;
  const stops: LL[] = road && b ? (road.status === "OUT_FOR_DELIVERY" ? [[road.lat, road.lng]] : [[b.hotel.lat, b.hotel.lng], [road.lat, road.lng]]) : [];
  const route = useRoadRoute(boyLL, stops, `${road?.id}-${road?.status}`);
  const etaMin = route ? Math.max(1, Math.round(route.seconds / 60)) : boyLL && road ? Math.max(1, Math.round(((metres(boyLL, [road.lat, road.lng]) / 1000) * 1.35 / 20) * 60)) : null;

  async function act(id: string, path: string, body: unknown, ok: string) {
    try { await api(`/admin/orders/${id}/${path}`, { body }); toast(ok); recount(); load(); }
    catch (e) { toast(e instanceof ApiError ? e.message : "Couldn't update"); }
  }
  async function toggleAvail(m: MenuItem) {
    setMenu((cs) => cs.map((c) => ({ ...c, items: c.items.map((i) => (i.id === m.id ? { ...i, isAvailable: !i.isAvailable } : i)) })));
    try { await api(`/admin/menu/items/${m.id}`, { method: "PATCH", body: { isAvailable: !m.isAvailable } }); toast(m.isAvailable ? `${m.name} marked not available` : `${m.name} is back on`); }
    catch { toast("Couldn't change"); }
  }

  if (!b) return <div className="grid gap-4 lg:grid-cols-[1fr_340px]"><div className="h-[620px] animate-pulse rounded-[28px] bg-white" /><div className="h-[620px] animate-pulse rounded-[28px] bg-white" /></div>;

  const fresh = b.orders.filter((o) => o.status === "PLACED");
  const recent = [...b.orders, ...b.finished].sort((x, y) => new Date(y.placedAt ?? y.createdAt).getTime() - new Date(x.placedAt ?? x.createdAt).getTime()).slice(0, 6);
  const maxBar = Math.max(1, ...(trend?.buckets.map((x) => x.orders) ?? [1]));
  const kpis = [
    { n: b.stats.inKitchen, label: "Preparing", sub: `${b.stats.ready} ready for pickup`, emoji: "🍳", href: "/admin/live" },
    { n: b.stats.outForDelivery, label: "Out for delivery", sub: `${b.boys.filter((x) => x.isOnline).length} boys on duty`, emoji: "🛵", href: "/admin/boys" },
    { n: b.stats.deliveredToday, label: "Delivered today", sub: rupee(b.stats.salesToday), emoji: "🛍️", change: pct(b.stats.deliveredToday, b.stats.deliveredYesterday), href: "/admin/orders" },
  ];
  const boyPoints: MapPoint[] = [
    { id: "hotel", lat: b.hotel.lat, lng: b.hotel.lng, kind: "hotel", label: b.hotel.name },
    ...b.boys.filter((x) => x.lat != null).map((x) => ({
      id: x.id, lat: x.lat!, lng: x.lng!, kind: "person" as const, initials: initials(x.name),
      tone: !x.isOnline ? "#B9B3AD" : x.activeOrders ? "#F4511E" : "#0F8A4B",
      label: `${x.name} · ${!x.isOnline ? "off duty" : x.activeOrders ? "on delivery" : "free"}`,
    })),
  ];

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0 space-y-5">
        {/* hero: greeting, today's sales vs yesterday, today's orders by hour, search */}
        <section className="adm-panel relative overflow-hidden p-5 md:p-6">
          <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(255,159,107,.35),transparent_65%)]" />
          <div className="relative grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
            <div>
              <p className="text-[14px] font-semibold text-mute">{greeting()}, {b.hotel.name} 👋</p>
              <p className="mt-2 text-[13px] font-semibold text-ink-2">Sales today</p>
              <p className="num text-[44px] font-black leading-none tracking-tight">{rupee(b.stats.salesToday)}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-[12.5px] font-semibold">
                {(() => { const c = pct(b.stats.salesToday, b.stats.salesYesterday); return c != null ? <span className={cx("rounded-full px-2.5 py-1", c >= 0 ? "bg-ok/10 text-ok" : "bg-[#F4511E]/10 text-[#C2410C]")}>{c >= 0 ? "▲" : "▼"} {Math.abs(c)}% vs yesterday</span> : null; })()}
                <span className="rounded-full bg-[#F4F4F6] px-2.5 py-1">{b.stats.placedToday} orders</span>
                <span className="rounded-full bg-[#F4F4F6] px-2.5 py-1">Avg {b.stats.deliveredToday ? rupee(Math.round(b.stats.salesToday / b.stats.deliveredToday)) : "—"}</span>
              </div>
              <form onSubmit={(e) => { e.preventDefault(); router.push(`/admin/orders?search=${encodeURIComponent(q)}`); }} className="mt-5 flex items-center gap-3 rounded-full bg-[#F4F4F6] px-5 py-3">
                <Icon name="search" className="text-mute" />
                <input className="w-full bg-transparent text-[14.5px] outline-none" placeholder="Search orders, customers, phone" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search orders" />
              </form>
            </div>
            <div className="min-w-0">
              <div className="flex items-baseline justify-between"><p className="text-[13px] font-bold">Orders by hour · today</p><p className="text-[12px] text-mute">now {clock(new Date())}</p></div>
              <Spark buckets={today?.buckets ?? []} />
            </div>
          </div>
        </section>

        {/* new orders waiting */}
        {!!fresh.length && (
          <section className="adm-panel border-2 border-[#F4511E]/30 p-4">
            <h2 className="flex items-center gap-2 text-[16px] font-extrabold"><span className="h-2.5 w-2.5 animate-pulseDot rounded-full bg-[#F4511E]" /> {fresh.length} new order{fresh.length > 1 ? "s" : ""} waiting</h2>
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              {fresh.map((o) => (
                <div key={o.id} className="vg-new-order rounded-2xl border-2 bg-white p-3">
                  <div className="flex items-center justify-between"><b className="num">#{o.number.slice(-4)} · {o.customerName ?? "Customer"}</b><span className="muted num">{minsAgo(o.placedAt) || "just now"}{minsAgo(o.placedAt) ? " min ago" : ""}</span></div>
                  <p className="muted mt-0.5 truncate">{o.items.map((i) => `${i.qty}× ${i.name}`).join(", ")}</p>
                  <p className="mt-1 text-[14px] font-bold">{rupee(o.total)} <span className="text-[11px] font-bold text-mute">{o.paymentMethod === "COD" ? "COD" : "PAID"} · {o.distanceKm.toFixed(1)} km</span></p>
                  <div className="mt-2 flex gap-2">
                    <button className="rounded-full bg-[#F4F4F6] px-4 py-2 text-[13px] font-bold" onClick={() => setReject(o.id)}>Reject</button>
                    <button className="rounded-full adm-grad px-4 py-2 text-[13px] font-bold" onClick={() => act(o.id, "accept", { prepMinutes: b.hotel.prepMinutes }, `Accepted · ${b.hotel.prepMinutes} min`)}>Accept · {b.hotel.prepMinutes} min</button>
                    <button className="ml-auto text-[13px] font-bold text-[#C2410C]" onClick={() => setOpen(o.id)}>Details</button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* KPI cards */}
        <div className="grid gap-4 sm:grid-cols-3">
          {kpis.map((k) => (
            <Link key={k.label} href={k.href} className="adm-panel relative flex min-h-[128px] items-center justify-between overflow-hidden p-5">
              <div>
                <p className="num text-[38px] font-black leading-none">{String(k.n).padStart(2, "0")}</p>
                <p className="mt-2 text-[14px] font-semibold text-ink-2">{k.label}</p>
                <p className={cx("mt-1 text-[12.5px] font-semibold", k.change != null ? (k.change >= 0 ? "text-ok" : "text-[#C2410C]") : "text-mute")}>
                  {k.change != null ? `${k.change >= 0 ? "+" : ""}${k.change}% vs yesterday` : k.sub}
                </p>
              </div>
              <span className="grid h-[86px] w-[86px] shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#FFE7D6] to-[#FFF6EF] text-[48px] drop-shadow-[0_10px_14px_rgba(244,81,30,.25)]" aria-hidden>{k.emoji}</span>
            </Link>
          ))}
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          {/* delivery tracking */}
          <section className="adm-panel overflow-hidden">
            <div className="flex items-center justify-between px-5 pt-4">
              <h2 className="flex items-center gap-2 text-[15px] font-extrabold"><span className="h-2.5 w-2.5 rounded-full bg-[#F4511E]" /> Delivery tracking</h2>
              {road && etaMin != null && <span className="rounded-full border border-[#F4511E]/30 px-3 py-1 text-[12.5px] font-semibold"><span className="text-[#C2410C]">⏱</span> ETA · <b className="text-[#C2410C]">{etaMin} min</b></span>}
            </div>
            <p className="muted px-5">{road ? `#${road.number.slice(-4)} · ${roadBoy?.name ?? "Delivery boy"} → ${road.customerName ?? "customer"} (${road.status === "READY" ? "going to the hotel" : "on the way"})` : "No delivery on the road right now"}</p>
            <LiveMap
              points={[
                { id: "hotel", lat: b.hotel.lat, lng: b.hotel.lng, kind: "hotel", label: b.hotel.name },
                ...(road ? [{ id: "home", lat: road.lat, lng: road.lng, kind: "home" as const, label: road.customerName ?? "Customer" }] : []),
                ...(boyLL ? [{ id: "boy", lat: boyLL[0], lng: boyLL[1], kind: "boy" as const, heading: roadBoy?.heading ?? null, label: roadBoy?.name }] : []),
              ]}
              lines={route ? [{ id: "r", points: route.line, kind: "trail" }] : []}
              fitKey={`${road?.id}-${road?.status}`} follow={null} className="mt-3 h-[240px] w-full"
            />
          </section>

          {/* order trends */}
          <section className="adm-panel p-5">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-[15px] font-extrabold">Order trends</h2>
                {trend?.change != null && <p className={cx("text-[12.5px] font-semibold", trend.change >= 0 ? "text-ok" : "text-[#C2410C]")}>{trend.change >= 0 ? "+" : ""}{trend.change}% this {range === "month" ? "month" : "day"}</p>}
              </div>
              <select className="rounded-full border border-line bg-white px-3 py-1.5 text-[13px] font-semibold" value={range} onChange={(e) => setRange(e.target.value as "week" | "month")} aria-label="Range">
                <option value="month">Monthly</option><option value="week">Weekly</option>
              </select>
            </div>
            <div className="relative mt-6 flex h-[210px] items-end gap-1.5">
              {trend?.buckets.map((x, i) => {
                const last = i === trend.buckets.length - 1;
                const h = Math.max(6, (x.orders / maxBar) * 170);
                return (
                  <div key={x.key} className="group relative flex flex-1 flex-col items-center justify-end" title={`${x.label}: ${x.orders} orders · ${rupee(x.sales)}`}>
                    {last && <span className="absolute -top-1 z-[1] whitespace-nowrap rounded-xl bg-white px-2.5 py-1 text-center text-[11px] font-semibold shadow-[0_6px_16px_rgba(0,0,0,.1)]" style={{ bottom: h + 26 }}>{x.label}<br /><b className="text-[#F4511E]">{x.orders}</b> orders</span>}
                    <div className="relative w-full max-w-[22px] overflow-hidden rounded-full bg-[#F4F4F6]" style={{ height: 180 }}>
                      <div className={cx("absolute inset-x-0 bottom-0 rounded-full", x.orders ? "bg-gradient-to-t from-[#F4511E] to-[#FF9F6B]" : "bg-[#E4E4E8]")} style={{ height: h }} />
                    </div>
                    <span className="mt-1.5 text-[10.5px] text-mute">{x.label}</span>
                  </div>
                );
              })}
              {!trend && <div className="h-full w-full animate-pulse rounded-2xl bg-line/50" />}
            </div>
          </section>
        </div>

        {/* popular items */}
        <section className="adm-panel p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-extrabold">Popular items <span className="text-[12.5px] font-medium text-mute">· last 30 days</span></h2>
            <Link href="/admin/menu" className="rounded-full adm-grad px-4 py-2 text-[13px] font-bold">＋ Add to menu</Link>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-3 2xl:grid-cols-4">
            {popular.map(({ t, m }) => {
              const img = mediaSrc(m!.imageUrl);
              return (
                <div key={m!.id} className={cx("rounded-[22px] border border-[#EFEFF2] p-3", !m!.isAvailable && "opacity-60")}>
                  <div className="flex items-center justify-between text-[12px] font-bold"><span className="text-[#F4511E]">★ {t.qty ? `${t.qty} sold` : "New"}</span>{!m!.isAvailable && <span className="text-mute">Off today</span>}</div>
                  <div className={cx("relative mx-auto my-2 h-[110px] w-[110px] overflow-hidden rounded-full", !img && tintFor(m!.id))}>
                    {img ? <Image src={img} alt={m!.name} fill sizes="110px" className="object-cover" /> : <span className="grid h-full place-items-center text-5xl">{m!.isVeg ? "🍛" : "🍗"}</span>}
                  </div>
                  <p className="truncate text-[14.5px] font-bold">{m!.name}</p>
                  <p className="line-clamp-1 text-[12px] text-mute">{m!.description ?? "—"}</p>
                  <div className="mt-2 flex items-center justify-between">
                    <span className="num text-[16px] font-black">{rupee(m!.price)}</span>
                    <button onClick={() => toggleAvail(m!)} className={cx("rounded-full px-3 py-1.5 text-[12px] font-bold", m!.isAvailable ? "adm-grad" : "bg-[#F4F4F6] text-ink-2")}>{m!.isAvailable ? "Available" : "Turn on"}</button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
        {/* peak hours */}
        {hours && (
          <section className="adm-panel p-5">
            {(() => {
              const mx = Math.max(0.1, ...hours.buckets.map((x) => x.orders));
              const peak = hours.buckets.reduce((a, x) => (x.orders > a.orders ? x : a), hours.buckets[0]);
              return (
                <>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h2 className="text-[15px] font-extrabold">Busiest hours <span className="text-[12.5px] font-medium text-mute">· average of the last 30 days</span></h2>
                    {peak.orders > 0 && <p className="text-[12.5px] font-semibold text-[#C2410C]">Peak {peak.label} · ~{peak.orders} orders — keep enough boys on duty</p>}
                  </div>
                  <div className="mt-4 grid grid-cols-[repeat(24,minmax(0,1fr))] gap-1">
                    {hours.buckets.map((x) => (
                      <div key={x.key} className="group relative">
                        <div className="h-12 rounded-lg" style={{ background: x.orders ? `rgba(244,81,30,${0.12 + 0.88 * (x.orders / mx)})` : "#F4F4F6" }} title={`${x.label}: ~${x.orders} orders/day`} />
                        {Number(x.key) % 3 === 0 && <span className="mt-1 block text-center text-[10px] text-mute">{x.label}</span>}
                      </div>
                    ))}
                  </div>
                </>
              );
            })()}
          </section>
        )}
      </div>

      {/* right column */}
      <aside className="min-w-0 space-y-5">
        <section className="adm-panel overflow-hidden">
          <LiveMap points={boyPoints} fitKey={`${b.boys.length}`} className="h-[260px] w-full" />
          <div className="flex flex-wrap gap-3 px-4 py-3 text-[12px] font-semibold text-ink-2">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-ok" /> Free</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#F4511E]" /> On delivery</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#B9B3AD]" /> Off duty</span>
          </div>
        </section>

        <section className="adm-panel p-4">
          <h2 className="text-[15px] font-extrabold">Delivery boys today</h2>
          <div className="mt-3 space-y-3">
            {[...b.boys].sort((x, y) => y.deliveredToday - x.deliveredToday).map((x, i, arr) => (
              <div key={x.id} className="flex items-center gap-3">
                <span className={cx("grid h-9 w-9 shrink-0 place-items-center rounded-full text-[12px] font-bold text-white", i === 0 && x.deliveredToday ? "adm-grad" : "bg-ink")}>{initials(x.name)}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex justify-between text-[13px]"><b className="truncate">{x.name}</b><span className="num font-bold">{x.deliveredToday} trips</span></div>
                  <div className="mt-1 h-1.5 rounded-full bg-[#F4F4F6]"><div className="h-1.5 rounded-full bg-gradient-to-r from-[#FF9F6B] to-[#F4511E]" style={{ width: `${(x.deliveredToday / Math.max(1, arr[0].deliveredToday)) * 100}%` }} /></div>
                </div>
                <span className={cx("h-2.5 w-2.5 shrink-0 rounded-full", !x.isOnline ? "bg-[#D4CFCA]" : x.activeOrders ? "bg-[#F4511E]" : "bg-ok")} title={!x.isOnline ? "Off duty" : x.activeOrders ? "On delivery" : "Free"} />
              </div>
            ))}
          </div>
        </section>

        <section className="adm-panel p-4">
          <h2 className="mb-2 text-center text-[16px] font-extrabold">Recent orders</h2>
          {!recent.length && <p className="muted py-6 text-center">No orders yet today.</p>}
          <div className="space-y-4">
            {recent.map((o) => (
              <div key={o.id}>
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink text-[13px] font-bold text-white">{initials(o.customerName)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate text-[14px] font-bold">{o.customerName ?? "Customer"} <span className="num rounded-md bg-ink px-1.5 py-0.5 text-[10px] text-white">#{o.number.slice(-4)}</span></p>
                    <p className="muted">{clock(o.placedAt ?? o.createdAt)} · {o.status === "DELIVERED" ? "Delivered" : o.status === "OUT_FOR_DELIVERY" ? "On the way" : o.status === "READY" ? "Ready" : o.status === "PREPARING" ? "Preparing" : o.status === "PLACED" ? "New" : "Closed"}</p>
                  </div>
                  <button onClick={() => setOpen(o.id)} className="rounded-full adm-grad px-4 py-2 text-[12.5px] font-bold">View</button>
                </div>
                <div className="mt-2 space-y-1.5 rounded-2xl bg-[#F7F7F9] p-2.5">
                  {o.items.slice(0, 3).map((i) => {
                    const m = itemById(i.menuItemId);
                    const img = mediaSrc(m?.imageUrl ?? null);
                    return (
                      <div key={i.id} className="flex items-center gap-2.5">
                        <span className={cx("relative h-9 w-9 shrink-0 overflow-hidden rounded-full", !img && tintFor(i.id))}>{img ? <Image src={img} alt="" fill sizes="36px" className="object-cover" /> : <span className="grid h-full place-items-center text-[16px]">{i.isVeg ? "🍛" : "🍗"}</span>}</span>
                        <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-semibold">{i.name}</span><span className="text-[11px] text-mute">{i.qty}x</span></span>
                        <span className="num text-[13px] font-bold">{rupee(i.price * i.qty)}</span>
                      </div>
                    );
                  })}
                  {o.items.length > 3 && <p className="text-center text-[11.5px] text-mute">+ {o.items.length - 3} more</p>}
                </div>
              </div>
            ))}
          </div>
        </section>
      </aside>

      {open && <OrderDrawer id={open} onClose={() => setOpen(null)} boys={b.boys} suggestions={b.suggestions} defaultPrep={b.hotel.prepMinutes} onChanged={() => { recount(); load(); }} />}
      <ChoiceSheet open={!!reject} onClose={() => setReject(null)} title="Reject this order?" subtitle="The customer is told why. Online payments are refunded in full." reasons={REJECT_REASONS} confirmLabel="Reject order" danger
        onConfirm={async (reason) => { await act(reject!, "reject", { reason }, "Order rejected"); setReject(null); }} />
    </div>
  );
}
