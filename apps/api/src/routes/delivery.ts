/** The hotel's delivery boys: duty on/off, my orders, pickup, OTP delivery, GPS fallback, earnings. */
import { Router } from "express";
import { z } from "zod";
import { haversineKm } from "@hotel/core";
import { db } from "../lib/db";
import { bad, h, notFound, parse } from "../lib/http";
import { istStartOfDay, requireAuth } from "../lib/auth";
import { env } from "../env";
import { deliverWithOtp, orderInclude, publicOrder, transition } from "../services/orders";
import { getSettings } from "../services/settings";
import { emitToAdmin, emitToOrder, handleBoyPing } from "../realtime";

export const delivery = Router();
delivery.use(requireAuth("DELIVERY"));

const boyId = (req: { user?: { boyId?: string | null } }) => {
  if (!req.user?.boyId) throw bad("This login is not a delivery boy", "NOT_DELIVERY");
  return req.user.boyId;
};

delivery.get("/me", h(async (req, res) => {
  const id = boyId(req);
  const since = istStartOfDay();
  const [b, today, cash] = await Promise.all([
    db.deliveryBoy.findUniqueOrThrow({ where: { id }, include: { user: { select: { phone: true } } } }),
    db.order.aggregate({ where: { deliveryBoyId: id, status: "DELIVERED", deliveredAt: { gte: since } }, _count: true, _sum: { boyPay: true, tip: true, distanceKm: true } }),
    db.order.aggregate({ where: { deliveryBoyId: id, status: "DELIVERED", paymentMethod: "COD", cashSettledAt: null }, _sum: { cashCollected: true } }),
  ]);
  const s = await getSettings();
  res.json({
    id: b.id, name: b.name, phone: b.user.phone, vehicleNo: b.vehicleNo, isOnline: b.isOnline,
    hotel: { name: s.hotelName, lat: s.lat, lng: s.lng, address: s.address, phone: s.phone },
    today: { trips: today._count, earnings: today._sum.boyPay ?? 0, tips: today._sum.tip ?? 0, km: Math.round((today._sum.distanceKm ?? 0) * 10) / 10 },
    cashToHandOver: cash._sum.cashCollected ?? 0,
  });
}));

delivery.post("/online", h(async (req, res) => {
  const { online } = parse(z.object({ online: z.boolean() }), req.body);
  const id = boyId(req);
  if (!online) {
    const busy = await db.order.count({ where: { deliveryBoyId: id, status: "OUT_FOR_DELIVERY" } });
    if (busy) throw bad("Finish your delivery before going off duty");
  }
  const b = await db.deliveryBoy.update({ where: { id }, data: { isOnline: online, ...(online ? { lastPingAt: new Date() } : {}) } });
  emitToAdmin("boy:status", { boyId: id, isOnline: b.isOnline });
  res.json({ isOnline: b.isOnline });
}));

delivery.get("/orders", h(async (req, res) => {
  const list = await db.order.findMany({
    where: { deliveryBoyId: boyId(req), status: { in: ["PREPARING", "READY", "OUT_FOR_DELIVERY"] } },
    include: orderInclude, orderBy: { assignedAt: "asc" },
  });
  res.json(list.map((o) => publicOrder(o, req.user!)));
}));

delivery.get("/history", h(async (req, res) => {
  res.json(await db.order.findMany({
    where: { deliveryBoyId: boyId(req), status: { in: ["DELIVERED", "CANCELLED", "REJECTED"] } },
    orderBy: { updatedAt: "desc" }, take: 50,
    select: { id: true, number: true, status: true, total: true, paymentMethod: true, cashCollected: true, cashSettledAt: true, boyPay: true, tip: true, distanceKm: true, deliveredAt: true, addressText: true },
  }));
}));

/** Geofence: the phone's last fix must be near the place. Prevents "picked up" from home. */
async function near(id: string, place: { lat: number; lng: number }, limitM: number, what: string) {
  if (!limitM) return;
  const b = await db.deliveryBoy.findUnique({ where: { id }, select: { lat: true, lng: true, lastPingAt: true } });
  const { boyPosition } = await import("../realtime");
  const p = (await boyPosition(id)) ?? (b?.lat != null ? { lat: b.lat, lng: b.lng! } : null);
  if (!p) throw bad("Turn on location so we can confirm you're at the " + what, "NO_LOCATION");
  const m = Math.round(haversineKm(p, place) * 1000);
  if (m > limitM) throw bad(`You're ${m} m from the ${what}. Reach the ${what} to continue.`, "OUT_OF_GEOFENCE", { metres: m });
}

delivery.post("/orders/:id/pickup", h(async (req, res) => {
  const id = boyId(req);
  const o = await db.order.findUnique({ where: { id: req.params.id } });
  if (!o || o.deliveryBoyId !== id) throw notFound("Order");
  if (o.status === "PREPARING") throw bad("Food isn't ready yet. Wait for the kitchen to mark it ready.", "NOT_READY");
  await near(id, await getSettings(), env.geofencePickupM, "hotel");
  const fresh = await transition(o.id, "OUT_FOR_DELIVERY", { id: req.user!.id, role: "DELIVERY", boyId: id }, "Picked up — on the way to you");
  res.json(publicOrder(fresh, req.user!));
}));

delivery.post("/orders/:id/arrived", h(async (req, res) => {
  const id = boyId(req);
  const o = await db.order.findUnique({ where: { id: req.params.id } });
  if (!o || o.deliveryBoyId !== id || o.status !== "OUT_FOR_DELIVERY") throw notFound("Order");
  await near(id, o, env.geofenceDropM, "customer's location");
  await db.orderEvent.create({ data: { orderId: o.id, type: "NOTE", message: "Delivery partner has arrived", actorId: req.user!.id, actorRole: "DELIVERY" } });
  emitToOrder(o.id, "boy:arrived", { orderId: o.id });
  res.json({ ok: true });
}));

delivery.post("/orders/:id/deliver", h(async (req, res) => {
  const id = boyId(req);
  const { otp } = parse(z.object({ otp: z.string().regex(/^\d{4}$/, "Enter the 4-digit OTP") }), req.body);
  const o = await db.order.findUnique({ where: { id: req.params.id } });
  if (!o || o.deliveryBoyId !== id) throw notFound("Order");
  await near(id, o, env.geofenceDropM, "customer's location");
  const fresh = await deliverWithOtp(o.id, otp, { id: req.user!.id, role: "DELIVERY", boyId: id });
  res.json(publicOrder(fresh, req.user!));
}));

/**
 * HTTP fallback for GPS: one fix, or a batch of up to 50 (the phone's background task buffers
 * fixes while the network is down and sends them in order when it's back).
 */
const fixSchema = z.object({
  lat: z.number(), lng: z.number(), accuracy: z.number().nullish(), speed: z.number().nullish(), heading: z.number().nullish(),
  ts: z.number().optional(), mocked: z.boolean().optional(),
});
delivery.post("/location", h(async (req, res) => {
  const id = boyId(req);
  const fixes = parse(z.union([fixSchema, z.array(fixSchema).max(50)]), req.body);
  const list = (Array.isArray(fixes) ? fixes : [fixes]).sort((a, b) => (a.ts ?? 0) - (b.ts ?? 0));
  let accepted = 0;
  let last: { accepted: boolean; reason?: string } = { accepted: false, reason: "empty" };
  for (const f of list) {
    last = await handleBoyPing(id, { ...f, ts: f.ts ?? Date.now() });
    if (last.accepted) accepted++;
  }
  res.json({ ...last, accepted: Array.isArray(fixes) ? accepted > 0 : last.accepted, count: accepted });
}));
