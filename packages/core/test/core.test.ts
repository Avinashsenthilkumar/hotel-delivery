import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "crypto";
import {
  haversineKm, roadKm, isOpen, istMinutes, promiseEta, liveEtaMinutes, quote, deliveryFeeFor, couponDiscount,
  canTransition, nextStatuses, suggestBoys, checkPing, verifyWebhookSignature, verifyPaymentSignature, PricingSettings,
} from "../src";

const HOTEL = { lat: 10.7867, lng: 79.1378 };
const S: PricingSettings = {
  minOrder: 15000, packingCharge: 1000, deliveryBaseFee: 2000, deliveryBaseKm: 3, deliveryPerKm: 800,
  freeDeliveryAbove: 49900, maxDeliveryKm: 8, gstRate: 5,
};
const line = (price: number, qty: number, extra = {}) => ({ itemId: String(price), name: `Item ${price}`, price, qty, ...extra });

// ---------- geo ----------
test("haversine and road distance", () => {
  const d = haversineKm(HOTEL, { lat: 10.9601, lng: 79.3845 });
  assert.ok(d > 30 && d < 35, `got ${d}`);
  assert.equal(roadKm(HOTEL, HOTEL), 0);
  const r = roadKm(HOTEL, { lat: 10.8, lng: 79.15 });
  assert.ok(r > haversineKm(HOTEL, { lat: 10.8, lng: 79.15 }));
});

test("opening hours incl. midnight crossing and 24h", () => {
  assert.ok(isOpen({ opensAt: 660, closesAt: 1380 }, 700));
  assert.ok(!isOpen({ opensAt: 660, closesAt: 1380 }, 600));
  assert.ok(isOpen({ opensAt: 1080, closesAt: 120 }, 30));
  assert.ok(!isOpen({ opensAt: 1080, closesAt: 120 }, 600));
  assert.ok(isOpen({ opensAt: 0, closesAt: 0 }, 999));
});

test("IST minutes", () => {
  assert.equal(istMinutes(new Date("2026-01-01T00:00:00Z")), 330);
  assert.equal(istMinutes(new Date("2026-01-01T20:00:00Z")), 90);
});

// ---------- pricing ----------
test("bill: delivery fee, packing, 5% GST, round off", () => {
  const b = quote({ lines: [line(18000, 1), line(4000, 2)], settings: S, distanceKm: 2.4 });
  assert.equal(b.itemTotal, 26000);
  assert.equal(b.packing, 1000);
  assert.equal(b.deliveryFee, 2000);
  assert.equal(b.gst, Math.round((26000 + 1000 + 2000) * 0.05)); // 1450
  assert.equal(b.total % 100, 0);
  assert.equal(b.total, 26000 + 1000 + 2000 + 1450 + b.roundOff);
  assert.deepEqual(b.blockers, []);
});

test("delivery fee grows per km after base, free above threshold", () => {
  assert.equal(deliveryFeeFor(S, 3, 20000).fee, 2000);
  assert.equal(deliveryFeeFor(S, 4.2, 20000).fee, 2000 + 2 * 800);
  assert.equal(deliveryFeeFor(S, 6, 50000).fee, 0);
  assert.equal(deliveryFeeFor({ ...S, freeDeliveryAbove: 0 }, 1, 999999).fee, 2000);
});

test("coupon: percent with cap, min order message, flat never exceeds total", () => {
  assert.equal(couponDiscount({ code: "NEW20", type: "PERCENT", value: 20, maxDiscount: 8000 }, 30000).discount, 6000);
  assert.equal(couponDiscount({ code: "NEW20", type: "PERCENT", value: 20, maxDiscount: 8000 }, 90000).discount, 8000);
  const m = couponDiscount({ code: "FLAT100", type: "FLAT", value: 10000, minOrder: 40000 }, 30000);
  assert.equal(m.discount, 0);
  assert.match(m.message!, /Add ₹100 more/);
  assert.equal(couponDiscount({ code: "X", type: "FLAT", value: 99999 }, 5000).discount, 5000);
});

test("tip has no GST and is capped", () => {
  const a = quote({ lines: [line(20000, 1)], settings: S, distanceKm: 1 });
  const b = quote({ lines: [line(20000, 1)], settings: S, distanceKm: 1, tip: 3000 });
  assert.equal(b.gst, a.gst);
  assert.equal(b.tip, 3000);
  assert.equal(quote({ lines: [line(20000, 1)], settings: S, distanceKm: 1, tip: 999999 }).tip, 50000);
});

test("blockers: min order, too far, unavailable item, empty", () => {
  assert.match(quote({ lines: [line(5000, 1)], settings: S, distanceKm: 1 }).blockers.join(), /Minimum order/);
  assert.match(quote({ lines: [line(20000, 1)], settings: S, distanceKm: 9 }).blockers.join(), /up to 8 km/);
  assert.match(quote({ lines: [line(20000, 1, { available: false })], settings: S, distanceKm: 1 }).blockers.join(), /not available/);
  assert.match(quote({ lines: [], settings: S, distanceKm: 1 }).blockers.join(), /empty/);
});

test("GST 0 for non-GST hotels", () => {
  assert.equal(quote({ lines: [line(20000, 1)], settings: { ...S, gstRate: 0 }, distanceKm: 1 }).gst, 0);
});

// ---------- order flow ----------
test("hotel accepts, prepares, boy picks up and delivers", () => {
  assert.ok(canTransition("PAYMENT_PENDING", "PLACED", "SYSTEM"));
  assert.ok(canTransition("PLACED", "PREPARING", "ADMIN"));
  assert.ok(canTransition("PREPARING", "READY", "ADMIN"));
  assert.ok(canTransition("READY", "OUT_FOR_DELIVERY", "DELIVERY"));
  assert.ok(canTransition("OUT_FOR_DELIVERY", "DELIVERED", "DELIVERY"));
});

test("who can do what", () => {
  assert.ok(!canTransition("PLACED", "PREPARING", "CUSTOMER"));
  assert.ok(!canTransition("PLACED", "PREPARING", "DELIVERY"));
  assert.ok(canTransition("PLACED", "CANCELLED", "CUSTOMER"));
  assert.ok(!canTransition("PREPARING", "CANCELLED", "CUSTOMER"), "customer can't cancel once cooking started");
  assert.ok(!canTransition("PREPARING", "OUT_FOR_DELIVERY", "DELIVERY"), "pickup only when food is ready");
  assert.ok(canTransition("PLACED", "REJECTED", "ADMIN"));
  assert.ok(!canTransition("DELIVERED", "CANCELLED", "ADMIN"));
  assert.deepEqual(nextStatuses("PLACED", "ADMIN").sort(), ["CANCELLED", "PREPARING", "REJECTED"]);
});

// ---------- assignment ----------
test("suggests free, nearby, fresh-GPS boys first; fair share breaks ties", () => {
  const now = Date.now();
  const boys = [
    { id: "a", name: "A", isOnline: true, lat: 10.80, lng: 79.15, lastPingAt: now, activeOrders: 0, deliveredToday: 5 },
    { id: "b", name: "B", isOnline: true, lat: 10.787, lng: 79.138, lastPingAt: now, activeOrders: 1, deliveredToday: 0 },
    { id: "c", name: "C", isOnline: true, lat: 10.7868, lng: 79.1379, lastPingAt: now, activeOrders: 0, deliveredToday: 9 },
    { id: "d", name: "D", isOnline: true, lat: 10.787, lng: 79.138, lastPingAt: now - 10 * 60_000, activeOrders: 0, deliveredToday: 0 },
    { id: "e", name: "E", isOnline: false, lat: 10.787, lng: 79.138, lastPingAt: now, activeOrders: 0, deliveredToday: 0 },
    { id: "f", name: "F", isOnline: true, lat: 10.787, lng: 79.138, lastPingAt: now, activeOrders: 2, deliveredToday: 0 },
  ];
  const s = suggestBoys(boys, HOTEL, { maxOrdersPerBoy: 2, now });
  assert.deepEqual(s.map((x) => x.id), ["c", "a", "b"]);
  assert.match(s[0].reason, /Free/);
});

// ---------- eta ----------
test("promise ETA: cooking + ride, longer when kitchen is busy or no boy free", () => {
  const base = promiseEta({ roadKm: 3, prepMinutes: 20, ordersInKitchen: 0, kitchenCapacity: 4, freeDeliveryBoys: 2 });
  const busy = promiseEta({ roadKm: 3, prepMinutes: 20, ordersInKitchen: 10, kitchenCapacity: 4, freeDeliveryBoys: 2 });
  assert.ok(base >= 25 && base <= 40, `base ${base}`);
  assert.ok(busy > base);
  assert.equal(base % 5, 0);
});

test("live ETA shrinks as the boy approaches", () => {
  const far = liveEtaMinutes({ lat: 10.76, lng: 79.11 }, HOTEL);
  const near = liveEtaMinutes({ lat: 10.785, lng: 79.136 }, HOTEL);
  assert.ok(far.minutes > near.minutes);
});

// ---------- GPS + payments ----------
test("GPS filter drops jumps and junk", () => {
  const p = { lat: 10.78, lng: 79.13, ts: 0 };
  assert.deepEqual(checkPing(null, p), { accept: true });
  assert.equal((checkPing(p, { lat: 10.78, lng: 79.13, accuracy: 300, ts: 5000 }) as { reason: string }).reason, "low_accuracy");
  assert.equal((checkPing(p, { lat: 11.5, lng: 79.13, ts: 5000 }) as { reason: string }).reason, "teleport");
  assert.deepEqual(checkPing(p, { lat: 10.7805, lng: 79.1305, ts: 5000 }), { accept: true });
});

test("Razorpay signatures", () => {
  const body = JSON.stringify({ event: "payment.captured" });
  const sig = createHmac("sha256", "whsec").update(body).digest("hex");
  assert.ok(verifyWebhookSignature(body, sig, "whsec"));
  assert.ok(!verifyWebhookSignature(body, sig, "other"));
  const ps = createHmac("sha256", "key").update("order_1|pay_1").digest("hex");
  assert.ok(verifyPaymentSignature("order_1", "pay_1", ps, "key"));
});
