"use client";
/**
 * Live order tracking (customer).
 *  - Socket room order:<id> → status changes, the delivery boy's GPS every few seconds, live ETA, "arrived".
 *  - Map shows the hotel, your door and the delivery boy on the road route.
 *  - Falls back to polling every 20 s if the socket drops.
 */
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { LiveMap, MapPoint } from "@/components/LiveMap";
import { BillDetails } from "@/components/BillDetails";
import { VegMark } from "@/components/Dish";
import { ChoiceSheet } from "@/components/Sheets";
import { OtpLogin } from "@/components/OtpLogin";
import { OrderConfirmed } from "@/components/OrderConfirmed";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/Toast";
import { api, ApiError } from "@/lib/api";
import { getSocket } from "@/lib/socket";
import { useSession } from "@/lib/session";
import { useHotel } from "@/lib/hotel";
import { payOnline, type PaymentInit } from "@/lib/pay";
import { useRoadRoute } from "@/lib/useRoadRoute";
import { clock, cx, rupee, tel } from "@/lib/format";
import type { LL } from "@/lib/geo";
import type { BoyLocationEvent, Order, OrderStatus } from "@/lib/types";

const STEPS: { status: OrderStatus; label: string; at: (o: Order) => string | null }[] = [
  { status: "PLACED", label: "Order placed", at: (o) => o.placedAt },
  { status: "PREPARING", label: "Hotel accepted · preparing", at: (o) => o.acceptedAt },
  { status: "READY", label: "Food ready", at: (o) => o.readyAt },
  { status: "OUT_FOR_DELIVERY", label: "On the way", at: (o) => o.pickedUpAt },
  { status: "DELIVERED", label: "Delivered", at: (o) => o.deliveredAt },
];
const ORDER: OrderStatus[] = ["PLACED", "PREPARING", "READY", "OUT_FOR_DELIVERY", "DELIVERED"];

export default function TrackPage() {
  const { id } = useParams<{ id: string }>();
  const { user, ready } = useSession();
  const { hotel } = useHotel();
  const toast = useToast();
  const [o, setO] = useState<Order | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [boy, setBoy] = useState<BoyLocationEvent | null>(null);
  const [arrived, setArrived] = useState(false);
  const [cancel, setCancel] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [rated, setRated] = useState(0);
  const [placed, setPlaced] = useState(false);
  useEffect(() => { if (new URLSearchParams(window.location.search).get("placed")) setPlaced(true); }, []);

  const load = useCallback(async () => {
    try {
      const d = await api<Order>(`/orders/${id}`);
      setO(d);
      if (d.boyLocation) setBoy((b) => b ?? { orderId: d.id, ...d.boyLocation! });
      if (d.rating) setRated(d.rating);
    } catch (e) { setErr(e instanceof ApiError ? e.message : "Couldn't load the order"); }
  }, [id]);

  useEffect(() => { if (user) load(); }, [user, load]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 15_000); return () => clearInterval(t); }, []);
  useEffect(() => {
    if (!user) return;
    let off = () => {};
    let poll: ReturnType<typeof setInterval> | null = null;
    getSocket().then((s) => {
      if (!s) return;
      const join = () => s.emit("order:join", id);
      const onStatus = (p: { orderId: string; label?: string }) => { if (p.orderId === id) { load(); if (p.label) toast(p.label); } };
      const onBoy = (p: BoyLocationEvent) => { if (p.orderId === id) setBoy((prev) => ({ ...prev, ...p })); };
      const onArrived = (p: { orderId: string }) => { if (p.orderId === id) { setArrived(true); try { navigator.vibrate?.([200, 100, 200]); } catch { /* */ } } };
      const onRefund = (p: { orderId: string; done?: boolean }) => { if (p.orderId === id) { toast(p.done ? "Refund credited" : "Refund started"); load(); } };
      const onDown = () => { poll ??= setInterval(load, 20_000); };
      const onUp = () => { if (poll) { clearInterval(poll); poll = null; } join(); load(); };
      join();
      s.on("order:status", onStatus); s.on("boy:location", onBoy); s.on("boy:arrived", onArrived); s.on("order:refund", onRefund);
      s.on("disconnect", onDown); s.on("connect", onUp);
      off = () => {
        s.emit("order:leave", id);
        s.off("order:status", onStatus); s.off("boy:location", onBoy); s.off("boy:arrived", onArrived); s.off("order:refund", onRefund);
        s.off("disconnect", onDown); s.off("connect", onUp);
      };
    });
    return () => { off(); if (poll) clearInterval(poll); };
  }, [id, user, load, toast]);

  const onRoad = o?.status === "OUT_FOR_DELIVERY";
  const boyLL: LL | null = boy ? [boy.lat, boy.lng] : null;
  const hotelLL: LL | null = hotel ? [hotel.lat, hotel.lng] : null;
  const home: LL | null = o ? [o.lat, o.lng] : null;
  const stops = useMemo(() => (!o || !home ? [] : onRoad ? [home] : hotelLL ? [hotelLL] : []), [o, onRoad, home?.[0], hotelLL?.[0]]); // eslint-disable-line react-hooks/exhaustive-deps
  const road = useRoadRoute(o?.deliveryBoyId && ["PREPARING", "READY", "OUT_FOR_DELIVERY"].includes(o.status) ? boyLL : null, stops, `${o?.status}`);

  if (ready && !user) return <main className="mx-auto min-h-screen max-w-md bg-paper p-5"><OtpLogin title="Log in to track your order" /></main>;
  if (err) return <main className="mx-auto grid min-h-screen max-w-md place-items-center bg-paper p-6 text-center"><div><p className="text-5xl">🧾</p><p className="mt-3 font-bold">{err}</p><Link href="/orders" className="btn btn-sm mt-4">My orders</Link></div></main>;
  if (!o) return <main className="mx-auto min-h-screen max-w-md bg-paper"><div className="h-[45vh] animate-pulse bg-line/60" /><div className="m-3 h-40 animate-pulse rounded-3xl bg-line/60" /></main>;

  const live = ["PLACED", "PREPARING", "READY", "OUT_FOR_DELIVERY"].includes(o.status);
  const idx = ORDER.indexOf(o.status);
  const readyBy = o.acceptedAt && o.prepMinutes ? new Date(o.acceptedAt).getTime() + o.prepMinutes * 60_000 : null;
  const cookLeft = readyBy ? Math.max(1, Math.round((readyBy - now) / 60_000)) : null;
  const eta = onRoad ? boy?.etaMinutes ?? null : null;

  const headline: Record<OrderStatus, string> = {
    PAYMENT_PENDING: "Complete your payment",
    PAYMENT_FAILED: "Payment not completed",
    PLACED: `Waiting for ${hotel?.name ?? "the hotel"} to accept`,
    PREPARING: cookLeft ? `Preparing your food · ready in ~${cookLeft} min` : "Preparing your food",
    READY: o.deliveryBoy ? `Food is ready · ${o.deliveryBoy.name} is picking it up` : "Food is ready · assigning a delivery partner",
    OUT_FOR_DELIVERY: arrived ? `${o.deliveryBoy?.name ?? "Delivery partner"} has arrived!` : eta ? `Arriving in ${eta} min` : "On the way to you",
    DELIVERED: `Delivered at ${o.deliveredAt ? clock(o.deliveredAt) : ""}`,
    REJECTED: "The hotel couldn't take this order",
    CANCELLED: "Order cancelled",
  };

  const points: MapPoint[] = [
    ...(hotelLL ? [{ id: "hotel", lat: hotelLL[0], lng: hotelLL[1], kind: "hotel" as const, label: hotel?.name }] : []),
    { id: "home", lat: o.lat, lng: o.lng, kind: "home", label: "You" },
    ...(boy && live && o.deliveryBoyId ? [{ id: "boy", lat: boy.lat, lng: boy.lng, kind: "boy" as const, heading: boy.heading, accuracy: boy.accuracy ?? null, label: o.deliveryBoy?.name }] : []),
  ];

  async function retryPay() {
    try {
      const p = await api<PaymentInit & { status: string }>(`/payments/order/${o!.id}`);
      if (p.status === "CAPTURED") { load(); return; }
      await payOnline(o!.id, p, { name: hotel?.name ?? "Food order", color: hotel?.themeColor ?? "#E23744" });
      load();
    } catch (e) { toast(e instanceof ApiError ? e.message : "Couldn't open payment"); }
  }

  return (
    <main className="mx-auto min-h-screen max-w-md bg-white pb-10 lg:grid lg:max-w-6xl lg:grid-cols-[minmax(0,1fr)_440px] lg:content-start lg:gap-x-8 lg:px-8 lg:pt-6">
      {placed && <OrderConfirmed number={o.number} hotelName={hotel?.name ?? "The hotel"} cod={o.paymentMethod === "COD"} onTrack={() => { setPlaced(false); window.history.replaceState(null, "", `/orders/${o.id}`); }} />}
      <div className="relative lg:sticky lg:top-[96px] lg:row-span-4 lg:self-start lg:overflow-hidden lg:rounded-[28px]">
        <LiveMap points={points} lines={road ? [{ id: "road", points: road.line, kind: "route" }] : []} follow={onRoad ? "boy" : null} fitKey={`${o.status}-${!!boy}`} className="h-[44vh] w-full lg:h-[calc(100vh-130px)]" />
        <Link href="/" className="circle absolute left-4 top-[max(14px,env(safe-area-inset-top))] z-[600]" aria-label="Back to menu"><Icon name="back" /></Link>
      </div>

      {/* status card */}
      <section className="relative z-[600] -mt-8 mx-3 rounded-[28px] bg-white p-5 shadow-[0_8px_30px_rgba(0,0,0,.08)] lg:mx-0 lg:mt-0">
        <p className="num text-[12px] font-semibold text-mute">Order #{o.number}</p>
        <h1 className={cx("mt-0.5 text-[21px] font-black leading-tight", ["REJECTED", "CANCELLED", "PAYMENT_FAILED"].includes(o.status) && "text-coral-ink")}>{headline[o.status]}</h1>
        {onRoad && boy?.distanceKm != null && !arrived && <p className="muted mt-0.5 num">{boy.distanceKm.toFixed(1)} km away{boy.stopsBefore ? ` · 1 delivery before yours` : ""}</p>}
        {o.status === "PLACED" && <p className="muted mt-1">Hotels usually accept within 2 minutes. You can cancel until then.</p>}
        {(o.status === "REJECTED" || o.status === "CANCELLED") && (
          <p className="muted mt-1">{o.rejectReason ?? o.cancelReason}{o.paymentMethod === "ONLINE" && o.payments.some((p) => p.status === "REFUNDED" || p.status === "REFUND_PENDING") ? " · Full refund started, it reaches your account in 3–5 working days." : ""}</p>
        )}
        {o.status === "PAYMENT_PENDING" && <button className="btn-black mt-3" onClick={retryPay}>Pay {rupee(o.total)}</button>}

        {/* OTP */}
        {o.deliveryOtp && ["READY", "OUT_FOR_DELIVERY", "PREPARING"].includes(o.status) && o.deliveryBoyId && (
          <div className="mt-3 flex items-center justify-between rounded-2xl bg-tint px-3.5 py-3">
            <span className="text-[13px] font-semibold text-ink-2">Share this OTP with the delivery partner</span>
            <span className="num text-[24px] font-black tracking-[0.25em] text-deep">{o.deliveryOtp}</span>
          </div>
        )}

        {/* delivery boy */}
        {o.deliveryBoy && live && (
          <div className="mt-3 flex items-center gap-3 rounded-2xl border border-line p-3">
            <span className="grid h-11 w-11 place-items-center rounded-full bg-paper text-2xl">🛵</span>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-bold">{o.deliveryBoy.name}</p>
              <p className="muted">{o.deliveryBoy.vehicleNo ?? "Delivery partner"} · {hotel?.name}&apos;s own delivery</p>
            </div>
            <a href={tel(o.deliveryBoy.user.phone)} className="grid h-11 w-11 place-items-center rounded-full bg-ok text-lg text-white" aria-label={`Call ${o.deliveryBoy.name}`}>📞</a>
          </div>
        )}

        {/* timeline */}
        {idx >= 0 && (
          <ol className="mt-4">
            {STEPS.map((s, i) => {
              const done = i <= idx;
              const t = s.at(o);
              return (
                <li key={s.status} className="relative flex gap-3 pb-3 last:pb-0">
                  {i < STEPS.length - 1 && <span className={cx("absolute left-[9px] top-5 h-full w-0.5", i < idx ? "bg-ok" : "bg-line")} />}
                  <span className={cx("relative z-[1] mt-0.5 grid h-5 w-5 place-items-center rounded-full text-[11px] text-white", done ? "bg-ok" : "border-2 border-line bg-white", i === idx && live && "animate-pulseDot")}>{done ? "✓" : ""}</span>
                  <span className={cx("text-[14px]", done ? "font-semibold" : "text-mute")}>{s.label}{t && <span className="num ml-2 text-[12px] font-normal text-mute">{clock(t)}</span>}</span>
                </li>
              );
            })}
          </ol>
        )}

        {o.status === "PLACED" && <button className="mt-4 w-full rounded-full border border-line py-3.5 text-[15px] font-bold" onClick={() => setCancel(true)}>Cancel order</button>}

        {o.status === "DELIVERED" && (
          <div className="mt-4 rounded-2xl bg-paper p-3 text-center">
            <p className="text-[14px] font-bold">{rated ? "Thanks for rating!" : "How was your food?"}</p>
            <div className="mt-1 flex justify-center gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} disabled={!!o.rating} className={cx("text-3xl", n <= rated ? "text-gold" : "text-line")} aria-label={`${n} stars`}
                  onClick={async () => { setRated(n); await api(`/orders/${o.id}/rate`, { body: { rating: n } }).catch(() => {}); }}>★</button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* details */}
      <section className="soft m-3 p-5 lg:mx-0">
        <h2 className="text-[15px] font-extrabold">Your order</h2>
        {o.items.map((i) => (
          <div key={i.id} className="flex items-center gap-2.5 py-1.5 text-[14px]">
            <VegMark veg={i.isVeg} /><span className="flex-1">{i.qty} × {i.name}</span><span className="num">{rupee(i.price * i.qty)}</span>
          </div>
        ))}
        {o.instructions && <p className="mt-2 rounded-xl bg-paper px-3 py-2 text-[13px]">📝 {o.instructions}</p>}
        <div className="mt-3 border-t border-line pt-3"><BillDetails b={o} gstRate={hotel?.gstRate} /></div>
        <p className="muted mt-2">{o.paymentMethod === "COD" ? `💵 Cash on delivery — pay ${rupee(o.total)} to the delivery partner` : "💳 Paid online"}</p>
      </section>
      <section className="soft m-3 p-5 lg:mx-0">
        <h2 className="text-[15px] font-extrabold">Delivery address</h2>
        <p className="muted mt-1">{o.addressText}</p>
        {hotel?.phone && <a href={tel(hotel.phone)} className="mt-3 flex w-full items-center justify-center gap-2 rounded-full border border-line py-3.5 text-[15px] font-bold"><Icon name="phone" size={18} /> Call {hotel.name}</a>}
      </section>

      <ChoiceSheet
        open={cancel} onClose={() => setCancel(false)} title="Cancel this order?" subtitle={o.paymentMethod === "ONLINE" ? "You'll get a full refund." : undefined}
        reasons={["Ordered by mistake", "Want to change items", "Delivery is taking too long", "Changed my mind"]} confirmLabel="Cancel order" danger
        onConfirm={async (reason) => {
          try { await api(`/orders/${o.id}/cancel`, { body: { reason } }); setCancel(false); load(); }
          catch (e) { toast(e instanceof ApiError ? e.message : "Couldn't cancel"); setCancel(false); load(); }
        }}
      />
    </main>
  );
}
