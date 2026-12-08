"use client";
/**
 * Delivery boy app (installable PWA, works on any Android/iPhone browser).
 *
 * How live tracking works:
 *  1. He taps "Start duty" → the phone asks for location permission.
 *  2. navigator.geolocation.watchPosition() gives a GPS fix every 1–5 s.
 *  3. Each fix goes over the socket ("boy:location"); if the socket is down, over HTTP.
 *  4. The server filters bad fixes and pushes the position + live ETA to the customer's
 *     tracking page and the admin map.
 *
 * Browsers pause GPS when the screen turns off, so the page holds a screen wake lock while on duty.
 * For tracking with the screen off, use the Android app in apps/delivery-mobile.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { OtpLogin } from "@/components/OtpLogin";
import { LiveMap, MapPoint } from "@/components/LiveMap";
import { SlideToConfirm } from "@/components/Sheets";
import { useToast } from "@/components/Toast";
import { api, ApiError } from "@/lib/api";
import { getSocket } from "@/lib/socket";
import { useSession } from "@/lib/session";
import { useHotel } from "@/lib/hotel";
import { clock, cx, mapsDir, rupee, tel } from "@/lib/format";
import { bearingDeg, metres, roadRoute, type LL } from "@/lib/geo";
import { useRoadRoute } from "@/lib/useRoadRoute";
import { blip, ring, unlockSound } from "@/lib/sound";
import type { Order } from "@/lib/types";

interface Me {
  id: string; name: string; phone: string; vehicleNo: string | null; isOnline: boolean;
  hotel: { name: string; lat: number; lng: number; address: string; phone: string | null };
  today: { trips: number; earnings: number; tips: number; km: number }; cashToHandOver: number;
}
interface Past { id: string; number: string; status: string; total: number; paymentMethod: string; cashCollected: number; cashSettledAt: string | null; boyPay: number; tip: number; distanceKm: number; deliveredAt: string | null; addressText: string }
type Fix = { lat: number; lng: number; accuracy: number | null; speed: number | null; heading: number | null; ts: number };

const SIMULATOR = process.env.NEXT_PUBLIC_ENABLE_SIMULATOR === "true";

export default function DeliveryApp() {
  const { user, ready, signOut } = useSession();
  const { hotel: pub } = useHotel();
  const toast = useToast();
  const [me, setMe] = useState<Me | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [history, setHistory] = useState<Past[]>([]);
  const [tab, setTab] = useState<"orders" | "history">("orders");
  const [sel, setSel] = useState<string | null>(null);
  const [fix, setFix] = useState<Fix | null>(null);
  const [gps, setGps] = useState<"off" | "waiting" | "live" | "denied" | "error">("off");
  const [lastSent, setLastSent] = useState<{ at: number; ok: boolean; reason?: string } | null>(null);
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [, tick] = useState(0);

  const watchId = useRef<number | null>(null);
  const lastEmit = useRef(0);
  const wake = useRef<{ release: () => Promise<void> } | null>(null);
  const simRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fixRef = useRef<Fix | null>(null);
  const isBoy = user?.role === "DELIVERY";

  // The order he's working on: the one he tapped, else the one on the road, else ready, else first.
  const active = orders.find((o) => o.id === sel) ?? orders.find((o) => o.status === "OUT_FOR_DELIVERY") ?? orders.find((o) => o.status === "READY") ?? orders[0] ?? null;

  const refresh = useCallback(async () => {
    const [m, o, h] = await Promise.all([api<Me>("/delivery/me"), api<Order[]>("/delivery/orders"), api<Past[]>("/delivery/history")]);
    setMe(m); setOrders(o); setHistory(h);
  }, []);
  useEffect(() => { if (isBoy) refresh().catch(() => {}); }, [isBoy, refresh]);
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 30_000); return () => clearInterval(t); }, []);

  // ---------------------------------------------------------------- send one GPS fix
  const send = useCallback(async (f: Fix) => {
    const prev = fixRef.current;
    if (f.heading == null && prev && metres([prev.lat, prev.lng], [f.lat, f.lng]) > 5) f = { ...f, heading: Math.round(bearingDeg([prev.lat, prev.lng], [f.lat, f.lng])) };
    else if (f.heading == null && prev) f = { ...f, heading: prev.heading };
    fixRef.current = f;
    setFix(f);
    if (f.ts - lastEmit.current < 3000) return; // the server also ignores fixes < 2 s apart
    lastEmit.current = f.ts;
    const s = await getSocket();
    if (s?.connected) {
      s.timeout(5000).emit("boy:location", f, (err: unknown, r: { accepted: boolean; reason?: string }) => {
        setLastSent({ at: Date.now(), ok: !err && !!r?.accepted, reason: err ? "timeout" : r?.reason });
      });
    } else {
      api<{ accepted: boolean; reason?: string }>("/delivery/location", { body: f })
        .then((r) => setLastSent({ at: Date.now(), ok: r.accepted, reason: r.reason }))
        .catch(() => setLastSent({ at: Date.now(), ok: false, reason: "offline" }));
    }
  }, []);

  const startGps = useCallback(async () => {
    if (!navigator.geolocation) { setGps("error"); return; }
    if (watchId.current != null) return;
    setGps("waiting");
    watchId.current = navigator.geolocation.watchPosition(
      (p) => {
        setGps("live");
        if (simRef.current) return; // the demo simulator owns the position
        send({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy, speed: p.coords.speed, heading: p.coords.heading, ts: Date.now() });
      },
      (e) => setGps(e.code === e.PERMISSION_DENIED ? "denied" : "error"),
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 20_000 },
    );
    try {
      const n = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
      wake.current = (await n.wakeLock?.request("screen")) ?? null;
    } catch { /* not supported */ }
  }, [send]);

  const stopGps = useCallback(() => {
    if (watchId.current != null) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = null;
    wake.current?.release().catch(() => {});
    wake.current = null;
    setGps("off");
  }, []);

  useEffect(() => { if (me?.isOnline) startGps(); }, [me?.isOnline, startGps]);
  useEffect(() => () => stopGps(), [stopGps]);
  // Wake lock is dropped when the tab is hidden; take it again when he comes back.
  useEffect(() => {
    const v = () => { if (document.visibilityState === "visible" && me?.isOnline) { stopGps(); startGps(); } };
    document.addEventListener("visibilitychange", v);
    return () => document.removeEventListener("visibilitychange", v);
  }, [me?.isOnline, startGps, stopGps]);
  // Heartbeat: a parked phone may stop emitting fixes. Re-send the last fix every 20 s so he stays "fresh".
  useEffect(() => {
    if (!me?.isOnline) return;
    const t = setInterval(() => { const f = fixRef.current; if (f && !simRef.current) { lastEmit.current = 0; send({ ...f, ts: Date.now() }); } }, 20_000);
    return () => clearInterval(t);
  }, [me?.isOnline, send]);

  // ---------------------------------------------------------------- realtime
  useEffect(() => {
    if (!isBoy) return;
    let off = () => {};
    getSocket().then((s) => {
      if (!s) return;
      const onAssigned = (o: Order) => { ring(); try { navigator.vibrate?.([400, 150, 400, 150, 400]); } catch { /* */ } toast(`New delivery #${o.number.slice(-4)}`); setSel(o.id); refresh().catch(() => {}); };
      const onReady = (p: { number: string }) => { blip(); try { navigator.vibrate?.([200, 100, 200]); } catch { /* */ } toast(`Food ready for #${p.number.slice(-4)} — pick it up`); refresh().catch(() => {}); };
      const onGone = (p: { number: string }) => { toast(`Order #${p.number.slice(-4)} was taken off you`); refresh().catch(() => {}); };
      const onCancel = (p: { number: string }) => { toast(`Order #${p.number.slice(-4)} was cancelled`); refresh().catch(() => {}); };
      const onUpd = () => refresh().catch(() => {});
      s.on("order:assigned", onAssigned); s.on("order:ready", onReady); s.on("order:unassigned", onGone); s.on("order:cancelled", onCancel); s.on("order:updated", onUpd);
      off = () => { s.off("order:assigned", onAssigned); s.off("order:ready", onReady); s.off("order:unassigned", onGone); s.off("order:cancelled", onCancel); s.off("order:updated", onUpd); };
    });
    return () => off();
  }, [isBoy, refresh, toast]);

  // ---------------------------------------------------------------- actions
  async function toggleDuty() {
    if (!me) return;
    setBusy(true);
    unlockSound();
    try {
      const on = !me.isOnline;
      await api("/delivery/online", { body: { online: on } });
      if (on) await startGps(); else stopGps();
      setMe({ ...me, isOnline: on });
      toast(on ? "On duty — the hotel can see you on the map" : "Off duty");
    } catch (e) { toast(e instanceof ApiError ? e.message : "Couldn't change duty"); }
    finally { setBusy(false); }
  }
  async function call(path: string, body: unknown, ok: string) {
    if (!active) return;
    setBusy(true);
    try { await api(`/delivery/orders/${active.id}/${path}`, { body }); toast(ok); await refresh(); return true; }
    catch (e) { toast(e instanceof ApiError ? e.message : "Couldn't update"); return false; }
    finally { setBusy(false); }
  }

  // ---------------------------------------------------------------- demo simulator
  function stopSim() { if (simRef.current) clearInterval(simRef.current); simRef.current = null; setSimulating(false); }
  /** Demo only: rides along the real road route, sending GPS like a phone would (≈ 50 m every 3.2 s). */
  async function simulateTo(dest: { lat: number; lng: number }) {
    stopSim();
    const start = fixRef.current ?? (me ? { lat: me.hotel.lat + 0.006, lng: me.hotel.lng + 0.004 } : dest);
    const r = await roadRoute([[start.lat, start.lng], [dest.lat, dest.lng]]);
    const STEP_MS = 3200, STEP_M = 50;
    const steps: LL[] = [];
    let acc = 0, last: LL = [start.lat, start.lng];
    for (let i = 0; i < r.line.length - 1; i++) {
      const a = r.line[i], b = r.line[i + 1];
      const n = Math.max(1, Math.ceil(metres(a, b) / 10));
      for (let k = 1; k <= n; k++) {
        const p: LL = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
        acc += metres(last, p); last = p;
        if (acc >= STEP_M) { steps.push(p); acc = 0; }
      }
    }
    steps.push([dest.lat, dest.lng]);
    let i = 0;
    setSimulating(true);
    simRef.current = setInterval(() => {
      const p = steps[i++];
      lastEmit.current = 0;
      send({ lat: p[0], lng: p[1], accuracy: 8, speed: 15.5, heading: null, ts: Date.now() });
      if (i >= steps.length) stopSim();
    }, STEP_MS);
  }

  const onRoad = active?.status === "OUT_FOR_DELIVERY";
  const nextStop: LL | null = active && me ? (onRoad ? [active.lat, active.lng] : [me.hotel.lat, me.hotel.lng]) : null;
  const road = useRoadRoute(fix ? [fix.lat, fix.lng] : null, nextStop ? [nextStop] : [], `${active?.id}-${active?.status}`);

  // ---------------------------------------------------------------- render
  if (!ready) return null;
  if (!isBoy)
    return (
      <main className="mx-auto min-h-screen max-w-md bg-paper px-4 py-10">
        <p className="mb-8 text-3xl font-black tracking-tight text-deep">{pub?.name ?? "Hotel"} <span className="text-ink">delivery</span></p>
        {user && <p className="mb-6 rounded-xl bg-coral/10 p-3 text-sm font-semibold text-coral-ink">This number isn&apos;t a delivery boy. Ask the owner to add you in Admin → Delivery boys.</p>}
        <OtpLogin title="Delivery login" hint="Demo delivery boys: 9000000201 · 9000000202 · 9000000203" />
      </main>
    );
  if (!me) return <main className="mx-auto min-h-screen max-w-md bg-paper p-4"><div className="h-40 animate-pulse rounded-3xl bg-line/60" /></main>;

  const gpsLine = gps === "live" ? (lastSent ? (lastSent.ok ? `GPS live · ±${Math.round(fix?.accuracy ?? 0)} m · sent ${Math.max(0, Math.round((Date.now() - lastSent.at) / 1000))}s ago` : `GPS fix not accepted (${lastSent.reason})`) : "GPS live")
    : gps === "waiting" ? "Getting GPS fix…" : gps === "denied" ? "Location permission denied — allow it in browser settings" : gps === "error" ? "GPS error — go outdoors / turn on location" : "Off duty";
  const distToHotel = fix ? Math.round(metres([fix.lat, fix.lng], [me.hotel.lat, me.hotel.lng])) : null;
  const distToDrop = fix && active ? Math.round(metres([fix.lat, fix.lng], [active.lat, active.lng])) : null;

  const points: MapPoint[] = [
    { id: "hotel", lat: me.hotel.lat, lng: me.hotel.lng, kind: "hotel", label: me.hotel.name },
    ...orders.map((o) => ({ id: `o-${o.id}`, lat: o.lat, lng: o.lng, kind: "home" as const, label: `#${o.number.slice(-4)} ${o.customerName ?? ""}` })),
    ...(fix ? [{ id: "me", lat: fix.lat, lng: fix.lng, kind: "boy" as const, heading: fix.heading, accuracy: fix.accuracy }] : []),
  ];

  return (
    <main className="mx-auto min-h-screen max-w-md bg-paper pb-10">
      <header className="bg-night px-4 pb-4 pt-[max(14px,env(safe-area-inset-top))] text-white">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[18px] font-extrabold">{me.name}</p>
            <p className="text-[12px] text-white/60">{me.vehicleNo ?? "—"} · {me.hotel.name}</p>
          </div>
          <button onClick={toggleDuty} disabled={busy} className={cx("rounded-full px-4 py-2.5 text-[14px] font-extrabold", me.isOnline ? "bg-ok text-white" : "bg-white text-ink")}>
            {me.isOnline ? "● On duty" : "Start duty"}
          </button>
        </div>
        <p className={cx("mt-2 text-[12px]", gps === "live" && lastSent?.ok !== false ? "text-[#8FE3B5]" : "text-white/70")}>{gpsLine}</p>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl bg-white/10 py-2"><p className="num text-[17px] font-extrabold">{me.today.trips}</p><p className="text-[11px] text-white/60">Trips today</p></div>
          <div className="rounded-2xl bg-white/10 py-2"><p className="num text-[17px] font-extrabold">{rupee(me.today.earnings)}</p><p className="text-[11px] text-white/60">Earned (+tips)</p></div>
          <div className="rounded-2xl bg-white/10 py-2"><p className="num text-[17px] font-extrabold">{rupee(me.cashToHandOver)}</p><p className="text-[11px] text-white/60">Cash to hand over</p></div>
        </div>
      </header>

      <div className="flex gap-2 px-3 pt-3">
        <button className={cx("chip", tab === "orders" && "chip-on")} onClick={() => setTab("orders")}>My orders ({orders.length})</button>
        <button className={cx("chip", tab === "history" && "chip-on")} onClick={() => setTab("history")}>History</button>
      </div>

      {tab === "orders" && (
        <>
          {me.isOnline && <div className="mx-3 mt-3"><LiveMap points={points} lines={road ? [{ id: "road", points: road.line, kind: "route" }] : []} follow={fix ? "me" : null} fitKey={`${active?.id}-${active?.status}`} className="h-64 w-full rounded-3xl border border-line" /></div>}
          {!orders.length && (
            <div className="mx-3 mt-3 rounded-3xl bg-white p-6 text-center">
              <p className="text-5xl">🛵</p>
              <p className="mt-2 font-bold">{me.isOnline ? "No orders right now" : "You're off duty"}</p>
              <p className="muted mt-1">{me.isOnline ? "Keep this screen open. When the hotel gives you an order, this phone rings." : "Tap Start duty when you reach the hotel."}</p>
            </div>
          )}
          {orders.length > 1 && (
            <div className="rail mx-3 mt-3">
              {orders.map((o) => <button key={o.id} onClick={() => { setSel(o.id); setOtp(""); }} className={cx("chip", active?.id === o.id && "chip-on")}>#{o.number.slice(-4)} · {o.status === "OUT_FOR_DELIVERY" ? "on the way" : o.status === "READY" ? "ready" : "cooking"}</button>)}
            </div>
          )}

          {active && (
            <section className="m-3 rounded-3xl bg-white p-4">
              <div className="flex items-center justify-between">
                <p className="num text-[18px] font-black">#{active.number.slice(-4)}</p>
                <span className={cx("rounded-full px-2.5 py-1 text-[12px] font-bold", active.status === "READY" ? "bg-ok/15 text-ok" : active.status === "OUT_FOR_DELIVERY" ? "bg-[#E4EEFB] text-[#1D4E9E]" : "bg-gold/20 text-[#8A5A00]")}>
                  {active.status === "PREPARING" ? "Cooking" : active.status === "READY" ? "Ready — pick up now" : "On the way"}
                </span>
              </div>

              <div className="mt-3 rounded-2xl bg-paper p-3">
                <p className="text-[12px] font-bold text-mute">{onRoad ? "DELIVER TO" : "PICK UP FROM"}</p>
                {onRoad ? (
                  <>
                    <p className="mt-0.5 text-[15px] font-bold">{active.customerName ?? "Customer"}</p>
                    <p className="text-[13.5px]">{active.addressText}</p>
                    <p className="muted num mt-1">{distToDrop != null ? `${(distToDrop / 1000).toFixed(1)} km away` : `${active.distanceKm.toFixed(1)} km from hotel`}</p>
                  </>
                ) : (
                  <>
                    <p className="mt-0.5 text-[15px] font-bold">{me.hotel.name}</p>
                    <p className="text-[13.5px]">{me.hotel.address}</p>
                    <p className="muted num mt-1">{distToHotel != null ? `${distToHotel < 1000 ? `${distToHotel} m` : `${(distToHotel / 1000).toFixed(1)} km`} from you` : ""} · then {active.distanceKm.toFixed(1)} km to customer</p>
                  </>
                )}
                <div className="mt-2.5 flex gap-2">
                  <a className="btn btn-ghost btn-sm" href={onRoad ? mapsDir(active.lat, active.lng) : mapsDir(me.hotel.lat, me.hotel.lng)} target="_blank" rel="noreferrer">🧭 Navigate</a>
                  {onRoad ? <a className="btn btn-ghost btn-sm" href={tel(active.customerPhone)}>📞 Customer</a> : me.hotel.phone && <a className="btn btn-ghost btn-sm" href={tel(me.hotel.phone)}>📞 Hotel</a>}
                </div>
              </div>

              <ul className="mt-3 space-y-0.5 text-[14px]">{active.items.map((i) => <li key={i.id}><b>{i.qty}×</b> {i.name}</li>)}</ul>
              {active.instructions && <p className="mt-2 rounded-xl bg-gold/15 px-3 py-2 text-[13px] font-semibold">📝 {active.instructions}</p>}
              <div className="mt-3 flex items-center justify-between rounded-2xl border border-line px-3 py-2.5">
                {active.paymentMethod === "COD"
                  ? <span className="text-[15px] font-black text-coral-ink">💵 Collect {rupee(active.total)}</span>
                  : <span className="text-[14px] font-bold text-ok">✓ Paid online — collect nothing</span>}
                <span className="num text-[13px] text-mute">You earn {rupee(active.boyPay)}</span>
              </div>

              <div className="mt-4 space-y-2.5">
                {active.status === "PREPARING" && (
                  <SlideToConfirm label={(() => { const t = active.acceptedAt && active.prepMinutes ? Math.round((new Date(active.acceptedAt).getTime() + active.prepMinutes * 60_000 - Date.now()) / 60_000) : null; return t != null && t > 0 ? `Food ready in ~${t} min` : "Waiting for the kitchen"; })()} disabled onConfirm={() => {}} />
                )}
                {active.status === "READY" && (
                  <SlideToConfirm label="Slide after taking the food" onConfirm={async () => { await call("pickup", {}, "Picked up — ride safe!"); }} />
                )}
                {onRoad && (
                  <>
                    <button className="btn btn-ghost" disabled={busy} onClick={() => call("arrived", {}, "Customer told you've arrived")}>📍 I&apos;ve arrived</button>
                    <input className="input num text-center text-[22px] tracking-[0.5em]" inputMode="numeric" maxLength={4} placeholder="OTP" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} aria-label="Customer's 4-digit OTP" />
                    <SlideToConfirm label={otp.length === 4 ? (active.paymentMethod === "COD" ? `Cash ${rupee(active.total)} taken · deliver` : "Slide to deliver") : "Enter the customer's OTP"} tone="coral" disabled={otp.length !== 4}
                      onConfirm={async () => { if (await call("deliver", { otp }, "Delivered! 🎉")) { setOtp(""); setSel(null); stopSim(); } }} />
                  </>
                )}
              </div>

              {SIMULATOR && me.isOnline && (
                <div className="mt-4 rounded-2xl border border-dashed border-line p-3">
                  <p className="text-[12px] font-bold text-mute">DEMO SIMULATOR</p>
                  <div className="mt-2 flex gap-2">
                    <button className="chip" onClick={() => simulateTo(me.hotel)}>🛵 Ride to hotel</button>
                    <button className="chip" onClick={() => simulateTo(active)}>🛵 Ride to customer</button>
                    {simulating && <button className="chip" onClick={stopSim}>■ Stop</button>}
                  </div>
                </div>
              )}
            </section>
          )}
        </>
      )}

      {tab === "history" && (
        <section className="m-3 rounded-3xl bg-white p-4">
          {!history.length && <p className="muted py-6 text-center">No deliveries yet.</p>}
          {history.map((h) => (
            <div key={h.id} className="flex items-start justify-between gap-3 border-b border-line py-3 last:border-0">
              <div className="min-w-0">
                <p className="num text-[14px] font-bold">#{h.number.slice(-4)} <span className={cx("text-[12px]", h.status === "DELIVERED" ? "text-ok" : "text-coral-ink")}>{h.status.toLowerCase()}</span></p>
                <p className="muted truncate">{h.addressText}</p>
                <p className="muted num">{h.deliveredAt ? clock(h.deliveredAt) : ""} · {h.distanceKm.toFixed(1)} km{h.paymentMethod === "COD" && h.status === "DELIVERED" ? ` · cash ${rupee(h.cashCollected)} ${h.cashSettledAt ? "handed over" : "to hand over"}` : ""}</p>
              </div>
              <b className="num shrink-0 text-[14px]">{h.status === "DELIVERED" ? rupee(h.boyPay) : "—"}</b>
            </div>
          ))}
        </section>
      )}

      <div className="px-3"><button className="btn btn-ghost" onClick={async () => { if (me.isOnline) { toast("End duty first"); return; } await signOut(); }}>Log out</button></div>
    </main>
  );
}
