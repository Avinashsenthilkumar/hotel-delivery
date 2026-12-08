"use client";
/**
 * Live order board (desktop).
 *   New → Preparing → Ready → Out for delivery, plus a live map of the hotel's delivery boys.
 *   New orders shake and ring until someone accepts or rejects them.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { LiveMap, MapPoint } from "@/components/LiveMap";
import { VegMark } from "@/components/Dish";
import { ChoiceSheet } from "@/components/Sheets";
import { useToast } from "@/components/Toast";
import { useAdmin } from "@/components/admin/AdminShell";
import { BoySelect, PayBadge, minsAgo } from "@/components/admin/common";
import { OrderDrawer, PREP_CHOICES, REJECT_REASONS } from "@/components/admin/OrderDrawer";
import { api, ApiError } from "@/lib/api";
import { getSocket } from "@/lib/socket";
import { cx, rupee } from "@/lib/format";
import { metres } from "@/lib/geo";
import type { BoyLive, Order, OrderStatus, Suggestion } from "@/lib/types";

interface Board {
  orders: Order[]; finished: Order[];
  stats: { placedToday: number; deliveredToday: number; salesToday: number; inKitchen: number };
  boys: BoyLive[]; suggestions: Suggestion[];
  hotel: { name: string; lat: number; lng: number; acceptingOrders: boolean; autoAccept: boolean; autoAssign: boolean; prepMinutes: number };
}

const COLS: { status: OrderStatus; title: string; hint: string }[] = [
  { status: "PLACED", title: "New", hint: "Accept with a cooking time" },
  { status: "PREPARING", title: "Preparing", hint: "Assign a delivery boy, mark ready" },
  { status: "READY", title: "Ready for pickup", hint: "Waiting for the delivery boy" },
  { status: "OUT_FOR_DELIVERY", title: "Out for delivery", hint: "Live on the map" },
];

export default function LiveBoard() {
  const toast = useToast();
  const { recount } = useAdmin();
  const [b, setB] = useState<Board | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [reject, setReject] = useState<string | null>(null);
  const [prep, setPrep] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [, tick] = useState(0);

  const load = useCallback(() => api<Board>("/admin/board").then(setB).catch(() => {}), []);
  useEffect(() => { load(); const t = setInterval(load, 30_000); const c = setInterval(() => tick((x) => x + 1), 30_000); return () => { clearInterval(t); clearInterval(c); }; }, [load]);

  useEffect(() => {
    let off = () => {};
    getSocket().then((s) => {
      if (!s) return;
      const upsert = (o: Order) => setB((prev) => {
        if (!prev) return prev;
        const active = ["PLACED", "PREPARING", "READY", "OUT_FOR_DELIVERY"].includes(o.status);
        const orders = prev.orders.filter((x) => x.id !== o.id);
        const finished = prev.finished.filter((x) => x.id !== o.id);
        return { ...prev, orders: active ? [...orders, o] : orders, finished: active ? finished : [o, ...finished].slice(0, 30) };
      });
      const onNew = (o: Order) => { upsert(o); load(); };
      const onUpd = (o: Order) => { if (o?.id) upsert(o); };
      const onMoved = (m: { boyId: string; lat: number; lng: number; heading: number | null; at: number }) =>
        setB((prev) => prev && { ...prev, boys: prev.boys.map((x) => (x.id === m.boyId ? { ...x, lat: m.lat, lng: m.lng, heading: m.heading, lastPingAt: m.at } : x)) });
      const onBoy = () => load();
      s.on("order:new", onNew); s.on("order:updated", onUpd); s.on("boy:moved", onMoved); s.on("boy:status", onBoy);
      off = () => { s.off("order:new", onNew); s.off("order:updated", onUpd); s.off("boy:moved", onMoved); s.off("boy:status", onBoy); };
    });
    return () => off();
  }, [load]);

  async function act(id: string, path: string, body: unknown, ok: string) {
    setBusy(id);
    try { await api(`/admin/orders/${id}/${path}`, { body }); toast(ok); recount(); load(); }
    catch (e) { toast(e instanceof ApiError ? e.message : "Couldn't update"); load(); }
    finally { setBusy(null); }
  }

  const by = useMemo(() => {
    const m: Record<string, Order[]> = {};
    for (const o of b?.orders ?? []) (m[o.status] ??= []).push(o);
    for (const k of Object.keys(m)) m[k].sort((x, y) => new Date(x.placedAt ?? x.createdAt).getTime() - new Date(y.placedAt ?? y.createdAt).getTime());
    return m;
  }, [b?.orders]);

  if (!b) return <div className="grid gap-4 lg:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-96 animate-pulse rounded-3xl bg-line/60" />)}</div>;

  const freshBoys = b.boys.filter((x) => x.isOnline);
  const points: MapPoint[] = [
    { id: "hotel", lat: b.hotel.lat, lng: b.hotel.lng, kind: "hotel", label: b.hotel.name },
    ...b.orders.filter((o) => o.status === "OUT_FOR_DELIVERY" || o.status === "READY").map((o) => ({ id: `o-${o.id}`, lat: o.lat, lng: o.lng, kind: "home" as const, label: `#${o.number.slice(-4)} · ${o.customerName ?? ""}`, onClick: () => setOpen(o.id) })),
    ...b.boys.filter((x) => x.lat != null && x.lng != null).map((x) => ({
      id: `b-${x.id}`, lat: x.lat!, lng: x.lng!, heading: x.heading, label: `${x.name}${x.activeOrders ? ` · ${x.activeOrders} order${x.activeOrders > 1 ? "s" : ""}` : x.isOnline ? " · free" : " · off duty"}`,
      kind: (!x.isOnline ? "boy-off" : x.activeOrders ? "boy" : "boy-idle") as MapPoint["kind"],
    })),
  ];

  return (
    <div>
      {/* stats */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          ["Orders today", b.stats.placedToday],
          ["Delivered", b.stats.deliveredToday],
          ["Sales today", rupee(b.stats.salesToday)],
          ["In kitchen", b.stats.inKitchen],
          ["Boys on duty", `${freshBoys.length} / ${b.boys.length}`],
        ].map(([l, v]) => (
          <div key={String(l)} className="adm-panel p-4"><p className="num text-[24px] font-black">{v}</p><p className="muted">{l}</p></div>
        ))}
      </div>
      {(b.hotel.autoAccept || b.hotel.autoAssign) && <p className="muted mt-2">Auto: {[b.hotel.autoAccept && "accept new orders", b.hotel.autoAssign && "assign nearest free boy"].filter(Boolean).join(" · ")} (change in Settings)</p>}

      <div className="mt-4 grid gap-4 xl:grid-cols-[1fr_380px]">
        {/* board */}
        <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-4">
          {COLS.map((c) => {
            const list = by[c.status] ?? [];
            return (
              <section key={c.status} className="min-h-[300px] rounded-[26px] bg-[#EEEEF2] p-2.5">
                <div className="flex items-center justify-between px-1.5 pb-2 pt-1">
                  <h2 className="text-[14px] font-extrabold">{c.title}</h2>
                  <span className={cx("num rounded-full px-2 py-0.5 text-[12px] font-black", c.status === "PLACED" && list.length ? "bg-coral text-white" : "bg-white")}>{list.length}</span>
                </div>
                {!list.length && <p className="px-2 py-8 text-center text-[12.5px] text-mute">{c.hint}</p>}
                <div className="grid gap-2.5">
                  {list.map((o) => {
                    const placedMin = minsAgo(o.placedAt);
                    const readyBy = o.acceptedAt && o.prepMinutes ? new Date(o.acceptedAt).getTime() + o.prepMinutes * 60_000 : null;
                    const left = readyBy ? Math.round((readyBy - Date.now()) / 60_000) : null;
                    const boyLive = o.deliveryBoyId ? b.boys.find((x) => x.id === o.deliveryBoyId) : null;
                    const away = boyLive?.lat != null ? (metres([boyLive.lat, boyLive.lng!], [o.lat, o.lng]) / 1000) * 1.35 : null;
                    const p = prep[o.id] ?? b.hotel.prepMinutes;
                    return (
                      <article key={o.id} className={cx("rounded-2xl border-2 border-transparent bg-white p-3 shadow-card", o.status === "PLACED" && "vg-new-order")}>
                        <button className="block w-full text-left" onClick={() => setOpen(o.id)}>
                          <div className="flex items-center justify-between">
                            <b className="num text-[15px]">#{o.number.slice(-4)}</b>
                            <span className={cx("num text-[12px] font-semibold", o.status === "PLACED" && placedMin >= 2 ? "text-coral-ink" : "text-mute")}>{placedMin ? `${placedMin} min ago` : "just now"}</span>
                          </div>
                          <p className="muted truncate">{o.customerName ?? "Customer"} · {o.distanceKm.toFixed(1)} km</p>
                          <ul className="mt-1.5 space-y-0.5">
                            {o.items.slice(0, 4).map((i) => <li key={i.id} className="flex items-center gap-1.5 text-[13px]"><VegMark veg={i.isVeg} className="scale-75" /><b>{i.qty}×</b> <span className="truncate">{i.name}</span></li>)}
                            {o.items.length > 4 && <li className="text-[12px] text-mute">+ {o.items.length - 4} more</li>}
                          </ul>
                          {o.instructions && <p className="mt-1.5 truncate rounded-lg bg-gold/15 px-2 py-1 text-[12px] font-semibold">📝 {o.instructions}</p>}
                          <p className="mt-1.5 flex items-center gap-2 text-[13px] font-bold"><span className="num">{rupee(o.total)}</span><PayBadge o={o} /></p>
                        </button>

                        {o.status === "PLACED" && (
                          <>
                            <div className="mt-2 flex flex-wrap gap-1">
                              {[...new Set([...PREP_CHOICES, b.hotel.prepMinutes])].sort((x, y) => x - y).map((m) => (
                                <button key={m} onClick={() => setPrep((s) => ({ ...s, [o.id]: m }))} className={cx("rounded-lg border px-2 py-1 text-[12px] font-bold", p === m ? "border-deep bg-deep text-white" : "border-line")}>{m}m</button>
                              ))}
                            </div>
                            <div className="mt-2 grid grid-cols-[auto_1fr] gap-1.5">
                              <button className="btn btn-ghost btn-sm" disabled={busy === o.id} onClick={() => setReject(o.id)}>Reject</button>
                              <button className="btn btn-sm w-full" disabled={busy === o.id} onClick={() => act(o.id, "accept", { prepMinutes: p }, `Accepted #${o.number.slice(-4)} · ${p} min`)}>Accept · {p} min</button>
                            </div>
                          </>
                        )}
                        {o.status === "PREPARING" && (
                          <>
                            <p className={cx("num mt-2 text-[12.5px] font-bold", left != null && left < 0 ? "text-coral-ink" : "text-ink-2")}>⏱ {left == null ? "Cooking" : left >= 0 ? `Ready in ${left} min` : `Late by ${-left} min`}</p>
                            <div className="mt-1.5"><BoySelect value={o.deliveryBoyId} boys={b.boys} suggestions={b.suggestions} disabled={busy === o.id} onChange={(boyId) => act(o.id, "assign", { boyId }, boyId ? "Assigned" : "Removed")} /></div>
                            <button className="btn btn-sm mt-1.5 w-full" disabled={busy === o.id} onClick={() => act(o.id, "ready", {}, "Marked ready")}>✓ Food ready</button>
                          </>
                        )}
                        {o.status === "READY" && (
                          <>
                            <p className="num mt-2 text-[12.5px] font-bold text-ink-2">Ready {minsAgo(o.readyAt)} min ago</p>
                            <div className="mt-1.5"><BoySelect value={o.deliveryBoyId} boys={b.boys} suggestions={b.suggestions} disabled={busy === o.id} onChange={(boyId) => act(o.id, "assign", { boyId }, boyId ? "Assigned" : "Removed")} /></div>
                            {boyLive && <p className="muted mt-1">🛵 {boyLive.name} · {boyLive.lat != null ? `${(metres([boyLive.lat, boyLive.lng!], [b.hotel.lat, b.hotel.lng]) / 1000).toFixed(1)} km from hotel` : "location unknown"}</p>}
                          </>
                        )}
                        {o.status === "OUT_FOR_DELIVERY" && (
                          <p className="mt-2 text-[12.5px] font-semibold">🛵 {o.deliveryBoy?.name} · {away != null ? `${away.toFixed(1)} km to go · ~${Math.max(1, Math.round((away / 20) * 60))} min` : "on the way"}</p>
                        )}
                      </article>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>

        {/* map + boys */}
        <aside className="space-y-3">
          <LiveMap points={points} fitKey={`${b.boys.length}-${b.orders.length}`} className="h-[380px] w-full rounded-3xl border border-line" />
          <div className="adm-panel p-4">
            <h3 className="text-[14px] font-extrabold">Delivery boys</h3>
            {!b.boys.length && <p className="muted mt-1">No delivery boys yet. Add them in Delivery boys.</p>}
            {b.boys.map((x) => {
              const stale = !x.lastPingAt || Date.now() - x.lastPingAt > 3 * 60_000;
              return (
                <div key={x.id} className="flex items-center gap-3 border-b border-line py-2.5 last:border-0">
                  <span className={cx("h-2.5 w-2.5 rounded-full", !x.isOnline ? "bg-line" : stale ? "bg-gold" : x.activeOrders ? "bg-coral" : "bg-ok")} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-bold">{x.name}</p>
                    <p className="muted">{!x.isOnline ? "Off duty" : stale ? "GPS not updating" : x.activeOrders ? `On ${x.activeOrders} order${x.activeOrders > 1 ? "s" : ""}` : "Free"} · {x.deliveredToday} today</p>
                  </div>
                  <a href={`tel:+91${x.phone}`} className="chip">📞</a>
                </div>
              );
            })}
          </div>
          {!!b.finished.length && (
            <div className="adm-panel p-4">
              <h3 className="text-[14px] font-extrabold">Finished today</h3>
              {b.finished.slice(0, 8).map((o) => (
                <button key={o.id} onClick={() => setOpen(o.id)} className="flex w-full items-center justify-between border-b border-line py-2 text-left text-[13px] last:border-0">
                  <span className="num">#{o.number.slice(-4)} · {o.customerName ?? "Customer"}</span>
                  <span className={cx("font-bold", o.status === "DELIVERED" ? "text-ok" : "text-coral-ink")}>{o.status === "DELIVERED" ? "Delivered" : o.status === "REJECTED" ? "Rejected" : "Cancelled"}</span>
                </button>
              ))}
            </div>
          )}
        </aside>
      </div>

      {open && <OrderDrawer id={open} onClose={() => setOpen(null)} boys={b.boys} suggestions={b.suggestions} defaultPrep={b.hotel.prepMinutes} onChanged={() => { recount(); load(); }} />}
      <ChoiceSheet open={!!reject} onClose={() => setReject(null)} title="Reject this order?" subtitle="The customer is told why. Online payments are refunded in full." reasons={REJECT_REASONS} confirmLabel="Reject order" danger
        onConfirm={async (reason) => { await act(reject!, "reject", { reason }, "Order rejected"); setReject(null); }} />
    </div>
  );
}
