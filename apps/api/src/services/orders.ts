import { OrderStatus, Prisma } from "@prisma/client";
import {
  Actor, ASSIGNABLE, canTransition, CUSTOMER_LABEL, deliveryPay, liveEtaMinutes, promiseEta, suggestBoys, BoyState, RIDER_SPEED_KMH,
} from "@hotel/core";
import { db } from "../lib/db";
import { bad, conflict, forbidden, notFound, HttpError } from "../lib/http";
import { istStartOfDay, newDeliveryOtp } from "../lib/auth";
import { env, paymentMode } from "../env";
import { boyPosition, emitToAdmin, emitToBoy, emitToOrder, emitToUser } from "../realtime";
import { priceCart, CartItemIn } from "./pricing";
import { getSettings, openState } from "./settings";
import { createGatewayOrder, refundPayment } from "./payments";

export interface ActorRef { id?: string | null; role: Actor; boyId?: string | null }

function orderNumber() {
  const d = new Date(Date.now() + 330 * 60_000); // IST
  const ymd = `${String(d.getUTCFullYear()).slice(2)}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}`;
  return `${ymd}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

export const orderInclude = {
  items: true,
  events: { orderBy: { createdAt: "asc" as const } },
  payments: { select: { id: true, status: true, method: true, amount: true, gateway: true, gatewayOrderId: true, refundAmount: true }, orderBy: { createdAt: "asc" as const } },
  deliveryBoy: { select: { id: true, name: true, vehicleNo: true, photoUrl: true, lat: true, lng: true, user: { select: { phone: true } } } },
} satisfies Prisma.OrderInclude;

export type FullOrder = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

/** The delivery OTP is shown only to the customer who placed the order. */
export function publicOrder<T extends { deliveryOtp: string; userId: string }>(o: T, viewer: { id: string; role: string }) {
  const { deliveryOtp, ...rest } = o;
  return { ...rest, deliveryOtp: viewer.id === o.userId ? deliveryOtp : undefined };
}

const fullOrder = (id: string) => db.order.findUniqueOrThrow({ where: { id }, include: orderInclude });

/** Pushes the latest state of an order to everyone who watches it. */
async function broadcast(orderId: string, label?: string) {
  const o = await fullOrder(orderId);
  emitToOrder(o.id, "order:status", { orderId: o.id, status: o.status, label: label ?? CUSTOMER_LABEL[o.status], order: publicOrder(o, { id: "", role: "STAFF" }) });
  emitToAdmin("order:updated", publicOrder(o, { id: "", role: "STAFF" }));
  if (o.deliveryBoyId) emitToBoy(o.deliveryBoyId, "order:updated", publicOrder(o, { id: "", role: "DELIVERY" }));
  return o;
}

// ---------------------------------------------------------------- delivery boys: live state

export async function boyStates(): Promise<(BoyState & { vehicleNo: string | null; phone: string; heading: number | null })[]> {
  const [boys, active, today] = await Promise.all([
    db.deliveryBoy.findMany({ where: { isActive: true }, include: { user: { select: { phone: true } } }, orderBy: { name: "asc" } }),
    db.order.groupBy({ by: ["deliveryBoyId"], where: { deliveryBoyId: { not: null }, status: { in: ["PREPARING", "READY", "OUT_FOR_DELIVERY"] } }, _count: true }),
    db.order.groupBy({ by: ["deliveryBoyId"], where: { deliveryBoyId: { not: null }, status: "DELIVERED", deliveredAt: { gte: istStartOfDay() } }, _count: true }),
  ]);
  const act = new Map(active.map((a) => [a.deliveryBoyId, a._count]));
  const done = new Map(today.map((a) => [a.deliveryBoyId, a._count]));
  return Promise.all(boys.map(async (b) => {
    const last = await boyPosition(b.id); // freshest fix (cache), DB row is written every 10 s
    return {
      id: b.id, name: b.name, vehicleNo: b.vehicleNo, phone: b.user.phone, isOnline: b.isOnline,
      lat: last?.lat ?? b.lat, lng: last?.lng ?? b.lng, heading: last?.heading ?? b.heading ?? null,
      lastPingAt: last?.ts ?? b.lastPingAt?.getTime() ?? null,
      activeOrders: act.get(b.id) ?? 0, deliveredToday: done.get(b.id) ?? 0,
    };
  }));
}

export async function suggestionsFor() {
  const s = await getSettings();
  return suggestBoys(await boyStates(), s, { maxOrdersPerBoy: s.maxOrdersPerBoy, now: Date.now() });
}

// ---------------------------------------------------------------- create

export async function createOrder(input: {
  userId: string;
  addressId: string;
  items: CartItemIn[];
  couponCode?: string | null;
  paymentMethod: "ONLINE" | "COD";
  expectedTotal?: number;
  tip?: number;
  instructions?: string | null;
}) {
  const s = await getSettings();
  const open = openState(s);
  if (!open.open) throw bad(open.reason ?? "The hotel is closed", "HOTEL_CLOSED");
  const [address, user] = await Promise.all([
    db.address.findFirst({ where: { id: input.addressId, userId: input.userId, isDeleted: false } }),
    db.user.findUniqueOrThrow({ where: { id: input.userId } }),
  ]);
  if (!address) throw notFound("Address");
  if (input.paymentMethod === "COD" && !s.codEnabled) throw bad("Cash on delivery is not available", "COD_DISABLED");
  if (input.paymentMethod === "ONLINE" && !s.onlineEnabled) throw bad("Online payment is not available", "ONLINE_DISABLED");

  const [inKitchen, boys] = await Promise.all([
    db.order.count({ where: { status: { in: ["PLACED", "PREPARING"] } } }),
    boyStates(),
  ]);
  const freeBoys = suggestBoys(boys, s, { maxOrdersPerBoy: 1, now: Date.now() }).length;

  const created = await db.$transaction(async (tx) => {
    // One checkout at a time per customer: a double tap can't use a once-per-user coupon twice.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"checkout:" + input.userId}))`;
    const q = await priceCart(input.items, { userId: input.userId, to: address, couponCode: input.couponCode, tip: input.tip }, tx);
    if (q.blockers.length) throw conflict(q.blockers[0], "CART_BLOCKED", q.blockers);
    if (input.couponCode && !q.couponValid) throw bad(q.couponMessage ?? "Coupon not valid", "COUPON_INVALID");
    if (input.expectedTotal != null && input.expectedTotal !== q.total)
      throw conflict("Prices changed. Please review the new total.", "PRICE_CHANGED", { total: q.total });
    if (input.paymentMethod === "COD" && s.codMaxAmount > 0 && q.total > s.codMaxAmount)
      throw bad(`Cash on delivery is available up to ₹${s.codMaxAmount / 100}. Please pay online.`, "COD_LIMIT");

    const cod = input.paymentMethod === "COD";
    const promised = promiseEta({ roadKm: q.distanceKm, prepMinutes: s.prepMinutes, ordersInKitchen: inKitchen, kitchenCapacity: s.kitchenCapacity, freeDeliveryBoys: freeBoys });
    const order = await tx.order.create({
      data: {
        number: orderNumber(),
        userId: input.userId,
        addressId: address.id,
        customerName: user.name, customerPhone: user.phone,
        addressText: [address.house, address.area, address.landmark && `Near ${address.landmark}`].filter(Boolean).join(", "),
        lat: address.lat, lng: address.lng, distanceKm: q.distanceKm,
        status: cod ? "PLACED" : "PAYMENT_PENDING",
        paymentMethod: input.paymentMethod,
        itemTotal: q.itemTotal, discount: q.discount, couponCode: q.couponCode, packing: q.packing, deliveryFee: q.deliveryFee,
        gst: q.gst, tip: q.tip, roundOff: q.roundOff, total: q.total,
        instructions: input.instructions?.trim().slice(0, 200) || null,
        deliveryOtp: newDeliveryOtp(),
        promisedMinutes: promised,
        placedAt: cod ? new Date() : null,
        payExpiresAt: cod ? null : new Date(Date.now() + env.payWindowMinutes * 60_000),
        items: { create: q.lines.map((l) => ({ menuItemId: l.itemId, name: l.name, price: l.price, qty: l.qty, isVeg: q.menuById.get(l.itemId)?.isVeg ?? true })) },
        events: { create: { type: "STATUS", status: cod ? "PLACED" : "PAYMENT_PENDING", message: cod ? "Order placed (cash on delivery)" : "Waiting for payment", actorId: input.userId, actorRole: "CUSTOMER" } },
      },
    });
    if (q.couponCode) {
      // Atomic: never exceed the coupon's usage limit, even with many people ordering at once.
      const n = await tx.$executeRaw`
        UPDATE "Coupon" SET "usedCount" = "usedCount" + 1
        WHERE code = ${q.couponCode} AND ("usageLimit" IS NULL OR "usedCount" < "usageLimit")`;
      if (n !== 1) throw conflict("This coupon has just run out. Remove it to continue.", "COUPON_EXHAUSTED");
      const c = await tx.coupon.findUniqueOrThrow({ where: { code: q.couponCode } });
      await tx.couponUsage.create({ data: { couponId: c.id, userId: input.userId, orderId: order.id } });
    }
    if (cod) await tx.payment.create({ data: { orderId: order.id, method: "COD", amount: q.total, gateway: "cod" } });
    return order;
  }, { timeout: 15_000 });

  let gateway: Awaited<ReturnType<typeof createGatewayOrder>> | null = null;
  if (created.status === "PAYMENT_PENDING") {
    try {
      gateway = await createGatewayOrder(created.id, created.number, created.total);
    } catch (e) {
      console.error("[payments] gateway order failed", e);
      await transition(created.id, "CANCELLED", { role: "SYSTEM" }, "Payment service unavailable").catch(() => {});
      throw new HttpError(502, "PAYMENT_UNAVAILABLE", "Online payment is unavailable right now. Try again in a minute or choose Cash on delivery.");
    }
    await db.payment.create({ data: { orderId: created.id, method: "ONLINE", amount: created.total, gateway: paymentMode, gatewayOrderId: gateway.gatewayOrderId } });
  } else {
    await afterPlaced(created.id);
  }
  return { order: created, gateway };
}

// ---------------------------------------------------------------- payment confirmation (idempotent)

/** Called by the Razorpay webhook AND the checkout verify endpoint. Safe to call twice. */
export async function confirmPayment(gatewayOrderId: string, gatewayPaymentId: string, amount: number | null, raw?: unknown) {
  const result = await db.$transaction(async (tx) => {
    const pay = await tx.payment.findUnique({ where: { gatewayOrderId }, include: { order: true } });
    if (!pay) return { kind: "unknown" as const };
    if (pay.status === "CAPTURED" || pay.status === "REFUND_PENDING" || pay.status === "REFUNDED") return { kind: "duplicate" as const, orderId: pay.orderId };
    if (amount != null && amount !== pay.amount) {
      console.error(`[payments] amount mismatch for ${gatewayOrderId}: expected ${pay.amount}, got ${amount}`);
      return { kind: "mismatch" as const, orderId: pay.orderId };
    }
    await tx.payment.update({ where: { id: pay.id }, data: { status: "CAPTURED", gatewayPaymentId, raw: (raw as Prisma.InputJsonValue) ?? undefined } });
    const n = await tx.order.updateMany({ where: { id: pay.orderId, status: "PAYMENT_PENDING" }, data: { status: "PLACED", placedAt: new Date(), payExpiresAt: null } });
    if (n.count === 1) {
      await tx.orderEvent.create({ data: { orderId: pay.orderId, type: "STATUS", status: "PLACED", message: "Payment received, order placed", actorRole: "SYSTEM" } });
      return { kind: "placed" as const, orderId: pay.orderId };
    }
    // Paid after the window expired / order cancelled → refund automatically.
    return { kind: "late" as const, orderId: pay.orderId, paymentId: pay.id };
  });
  if (result.kind === "placed") await afterPlaced(result.orderId);
  if (result.kind === "late") await refundPayment(result.paymentId, "Payment arrived after the order was closed");
  return result;
}

export async function failPayment(gatewayOrderId: string, reason: string) {
  const pay = await db.payment.findUnique({ where: { gatewayOrderId } });
  if (!pay || pay.status !== "CREATED") return;
  await db.payment.update({ where: { id: pay.id }, data: { status: "FAILED" } });
  emitToOrder(pay.orderId, "payment:failed", { orderId: pay.orderId, reason });
}

async function afterPlaced(orderId: string) {
  const o = await fullOrder(orderId);
  emitToAdmin("order:new", publicOrder(o, { id: "", role: "STAFF" })); // dashboard rings + card shakes
  emitToOrder(o.id, "order:status", { orderId: o.id, status: o.status, label: CUSTOMER_LABEL[o.status] });
  const s = await getSettings();
  if (s.autoAccept) await acceptOrder(o.id, s.prepMinutes, { role: "SYSTEM" }).catch((e) => console.error("[auto-accept]", e));
}

// ---------------------------------------------------------------- status changes

export async function transition(orderId: string, to: OrderStatus, actor: ActorRef, note?: string, extra: Prisma.OrderUpdateManyMutationInput = {}) {
  const o = await db.order.findUnique({ where: { id: orderId }, include: { payments: true, couponUsage: true } });
  if (!o) throw notFound("Order");
  if (actor.role === "DELIVERY" && o.deliveryBoyId !== actor.boyId) throw forbidden("This order is not assigned to you");
  if (actor.role === "CUSTOMER" && o.userId !== actor.id) throw forbidden();
  if (!canTransition(o.status, to, actor.role)) throw conflict(`Can't move this order from ${o.status} to ${to}`, "BAD_TRANSITION");

  const stamp: Prisma.OrderUpdateManyMutationInput = { ...extra };
  if (to === "PREPARING" && !o.acceptedAt) stamp.acceptedAt = new Date();
  if (to === "READY") stamp.readyAt = new Date();
  if (to === "OUT_FOR_DELIVERY") stamp.pickedUpAt = new Date();
  if (to === "DELIVERED") {
    stamp.deliveredAt = new Date();
    if (o.paymentMethod === "COD") stamp.cashCollected = o.total;
  }
  if (to === "CANCELLED") Object.assign(stamp, { cancelledAt: new Date(), cancelReason: note ?? "Cancelled" });
  if (to === "REJECTED") Object.assign(stamp, { cancelledAt: new Date(), rejectReason: note ?? "Hotel couldn't take the order" });

  await db.$transaction(async (tx) => {
    // Optimistic concurrency: only move if nobody changed the status in the meantime.
    const n = await tx.order.updateMany({ where: { id: o.id, status: o.status }, data: { status: to, ...stamp } });
    if (n.count !== 1) throw conflict("This order was just updated by someone else. Refresh and try again.", "STALE");
    await tx.orderEvent.create({ data: { orderId: o.id, type: "STATUS", status: to, message: note ?? CUSTOMER_LABEL[to], actorId: actor.id ?? null, actorRole: actor.role } });
    if (to === "DELIVERED") {
      await tx.payment.updateMany({ where: { orderId: o.id, gateway: "cod", status: "CREATED" }, data: { status: "CAPTURED" } });
    }
    if ((to === "CANCELLED" || to === "REJECTED") && o.couponUsage) {
      // Give the coupon back so the customer can use it again.
      await tx.couponUsage.delete({ where: { id: o.couponUsage.id } });
      await tx.coupon.update({ where: { id: o.couponUsage.couponId }, data: { usedCount: { decrement: 1 } } });
    }
    if (to === "CANCELLED" || to === "REJECTED") {
      await tx.payment.updateMany({ where: { orderId: o.id, gateway: "cod", status: "CREATED" }, data: { status: "FAILED" } });
    }
  });

  if (to === "CANCELLED" || to === "REJECTED") {
    const captured = o.payments.find((p) => p.status === "CAPTURED" && p.method === "ONLINE");
    if (captured) await refundPayment(captured.id, note ?? "Order cancelled");
    if (o.deliveryBoyId) emitToBoy(o.deliveryBoyId, "order:cancelled", { orderId: o.id, number: o.number });
  }
  if (to === "READY" && o.deliveryBoyId) emitToBoy(o.deliveryBoyId, "order:ready", { orderId: o.id, number: o.number });
  if (to === "DELIVERED") emitToUser(o.userId, "order:delivered", { orderId: o.id });

  const fresh = await broadcast(o.id, to === "REJECTED" ? `Sorry, ${note ?? "the hotel couldn't take this order"}` : undefined);
  if (to === "PREPARING" || to === "READY") tryAutoAssign(o.id).catch((e) => console.error("[auto-assign]", e));
  return fresh;
}

/** Hotel accepts and says how long cooking takes; the customer's ETA becomes cooking + ride. */
export async function acceptOrder(orderId: string, prepMinutes: number, actor: ActorRef) {
  const o = await db.order.findUnique({ where: { id: orderId }, select: { distanceKm: true } });
  if (!o) throw notFound("Order");
  const prep = Math.max(5, Math.min(120, Math.round(prepMinutes)));
  const ride = Math.ceil((o.distanceKm / RIDER_SPEED_KMH) * 60);
  return transition(orderId, "PREPARING", actor, `Hotel accepted your order · ready in about ${prep} min`, { prepMinutes: prep, promisedMinutes: prep + ride + 3 });
}

export function rejectOrder(orderId: string, reason: string, actor: ActorRef) {
  return transition(orderId, "REJECTED", actor, reason.trim().slice(0, 140) || "Hotel couldn't take the order");
}

// ---------------------------------------------------------------- assigning the hotel's delivery boy

export async function assignBoy(orderId: string, boyId: string | null, actor: ActorRef) {
  const [o, s] = await Promise.all([db.order.findUnique({ where: { id: orderId } }), getSettings()]);
  if (!o) throw notFound("Order");
  if (!ASSIGNABLE.includes(o.status)) throw conflict("A delivery boy can be assigned after accepting and before pickup", "BAD_STATE");
  let boy: { id: string; name: string; isActive: boolean } | null = null;
  if (boyId) {
    boy = await db.deliveryBoy.findUnique({ where: { id: boyId }, select: { id: true, name: true, isActive: true } });
    if (!boy || !boy.isActive) throw notFound("Delivery boy");
  }
  const pay = boy ? deliveryPay(o.distanceKm, { perTrip: s.boyPayPerTrip, perKm: s.boyPayPerKm }) + o.tip : 0;
  const n = await db.order.updateMany({
    where: { id: o.id, status: { in: ASSIGNABLE }, deliveryBoyId: o.deliveryBoyId },
    data: { deliveryBoyId: boy?.id ?? null, assignedAt: boy ? new Date() : null, boyPay: pay },
  });
  if (n.count !== 1) throw conflict("This order was just updated. Refresh and try again.", "STALE");
  await db.orderEvent.create({
    data: { orderId: o.id, type: "ASSIGN", message: boy ? `${boy.name} will deliver your order` : "Delivery boy removed", actorId: actor.id ?? null, actorRole: actor.role },
  });
  if (o.deliveryBoyId && o.deliveryBoyId !== boy?.id) emitToBoy(o.deliveryBoyId, "order:unassigned", { orderId: o.id, number: o.number });
  const fresh = await broadcast(o.id, boy ? `${boy.name} will deliver your order` : undefined);
  if (boy) emitToBoy(boy.id, "order:assigned", publicOrder(fresh, { id: "", role: "DELIVERY" }));
  return fresh;
}

/** With "Auto-assign" on, the best free boy (nearest, fair share) gets the order as soon as it's accepted. */
export async function tryAutoAssign(orderId: string) {
  const s = await getSettings();
  if (!s.autoAssign) return null;
  const o = await db.order.findUnique({ where: { id: orderId }, select: { status: true, deliveryBoyId: true } });
  if (!o || o.deliveryBoyId || !ASSIGNABLE.includes(o.status)) return null;
  const best = (await suggestionsFor())[0];
  if (!best) return null;
  return assignBoy(orderId, best.id, { role: "SYSTEM" }).catch(() => null);
}

/** Delivery OTP check with lockout (5 wrong tries → hotel must help). */
export async function deliverWithOtp(orderId: string, otp: string, actor: ActorRef) {
  const o = await db.order.findUnique({ where: { id: orderId } });
  if (!o) throw notFound("Order");
  if (o.deliveryBoyId !== actor.boyId) throw forbidden("This order is not assigned to you");
  if (o.otpAttempts >= 5) throw bad("Too many wrong OTPs. Call the hotel to complete this delivery.", "OTP_LOCKED");
  if (otp !== o.deliveryOtp) {
    await db.order.update({ where: { id: o.id }, data: { otpAttempts: { increment: 1 } } });
    throw bad(`Wrong OTP. ${4 - o.otpAttempts} tries left.`, "OTP_WRONG");
  }
  return transition(o.id, "DELIVERED", actor, "Delivered. Enjoy your meal!");
}

/** Customer's position on the boy's route right now (for the boy's app and admin map). */
export async function liveEtaFor(orderId: string) {
  const o = await db.order.findUnique({ where: { id: orderId }, select: { lat: true, lng: true, deliveryBoyId: true } });
  if (!o?.deliveryBoyId) return null;
  const p = await boyPosition(o.deliveryBoyId);
  return p ? liveEtaMinutes(p, o) : null;
}

// ---------------------------------------------------------------- background jobs

/** Unpaid online orders past the payment window are closed and their coupon released. */
export async function expireUnpaidOrders() {
  const stale = await db.order.findMany({ where: { status: "PAYMENT_PENDING", payExpiresAt: { lt: new Date() } }, include: { couponUsage: true }, take: 100 });
  for (const o of stale) {
    await db.$transaction(async (tx) => {
      const n = await tx.order.updateMany({ where: { id: o.id, status: "PAYMENT_PENDING" }, data: { status: "PAYMENT_FAILED", payExpiresAt: null } });
      if (n.count !== 1) return;
      if (o.couponUsage) {
        await tx.couponUsage.delete({ where: { id: o.couponUsage.id } });
        await tx.coupon.update({ where: { id: o.couponUsage.couponId }, data: { usedCount: { decrement: 1 } } });
      }
      await tx.payment.updateMany({ where: { orderId: o.id, status: "CREATED" }, data: { status: "FAILED" } });
      await tx.orderEvent.create({ data: { orderId: o.id, type: "STATUS", status: "PAYMENT_FAILED", message: "Payment not completed in time", actorRole: "SYSTEM" } });
    });
    emitToOrder(o.id, "order:status", { orderId: o.id, status: "PAYMENT_FAILED", label: CUSTOMER_LABEL.PAYMENT_FAILED });
  }
  return stale.length;
}

const alerted = new Map<string, number>();
/**
 * Kitchen SLA:
 *  - order not accepted after acceptAlertMin → the dashboard rings again every minute
 *  - not accepted after acceptTimeoutMin (if > 0) → auto-reject + full refund, so customers never wait forever
 *  - food ready but no delivery boy for 5 min → alert
 *  - auto-assign retries for orders still waiting for a boy
 */
export async function slaSweep() {
  const s = await getSettings();
  const now = Date.now();
  const waiting = await db.order.findMany({ where: { status: "PLACED", placedAt: { lt: new Date(now - s.acceptAlertMin * 60_000) } }, select: { id: true, number: true, placedAt: true } });
  for (const o of waiting) {
    const mins = (now - o.placedAt!.getTime()) / 60_000;
    if (s.acceptTimeoutMin > 0 && mins >= s.acceptTimeoutMin) {
      await rejectOrder(o.id, "The hotel is very busy right now. Full refund started.", { role: "SYSTEM" }).catch(() => {});
      emitToAdmin("sla:alert", { level: "critical", orderId: o.id, message: `#${o.number} auto-rejected: not accepted in ${s.acceptTimeoutMin} min` });
    } else if (now - (alerted.get(`acc:${o.id}`) ?? 0) > 60_000) {
      alerted.set(`acc:${o.id}`, now);
      emitToAdmin("sla:alert", { level: "warning", orderId: o.id, ring: true, message: `#${o.number} is waiting ${Math.floor(mins)} min — accept or reject` });
    }
  }
  const noBoy = await db.order.findMany({ where: { deliveryBoyId: null, status: { in: ["PREPARING", "READY"] } }, select: { id: true, number: true, status: true, readyAt: true } });
  for (const o of noBoy) {
    await tryAutoAssign(o.id).catch(() => null);
    if (o.status === "READY" && o.readyAt && now - o.readyAt.getTime() > 5 * 60_000 && !alerted.has(`boy:${o.id}`)) {
      alerted.set(`boy:${o.id}`, now);
      emitToAdmin("sla:alert", { level: "critical", orderId: o.id, message: `#${o.number} is ready for 5+ min with no delivery boy — assign one` });
    }
  }
  if (alerted.size > 5000) alerted.clear();
}

/** Boys whose phone stopped sending GPS (app killed, no network) are shown offline after 10 minutes. */
export async function markSilentBoysOffline() {
  await db.deliveryBoy.updateMany({ where: { isOnline: true, lastPingAt: { lt: new Date(Date.now() - 10 * 60_000) } }, data: { isOnline: false } });
}
