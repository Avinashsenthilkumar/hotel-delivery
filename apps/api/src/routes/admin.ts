/**
 * Admin dashboard API (desktop).
 *   STAFF (counter / kitchen): order board, accept / reject / ready, assign delivery boy, menu availability.
 *   ADMIN (owner):             everything, plus menu editing, delivery boys, staff, coupons, reports, settings.
 */
import express, { NextFunction, Request, Response, Router } from "express";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { ACTIVE, suggestBoys } from "@hotel/core";
import { db } from "../lib/db";
import { bad, conflict, forbidden, h, notFound, parse } from "../lib/http";
import { istStartOfDay, requireAuth } from "../lib/auth";
import { invalidate } from "../lib/cache";
import { MAX_UPLOAD_BYTES, saveImage } from "../lib/media";
import { acceptOrder, assignBoy, boyStates, orderInclude, publicOrder, rejectOrder, transition } from "../services/orders";
import { getSettings, settingsChanged } from "../services/settings";
import { refundPayment } from "../services/payments";
import { emitToAdmin } from "../realtime";

export const admin = Router();
admin.use(requireAuth("STAFF"));

const ownerOnly = (req: Request, _res: Response, next: NextFunction) => (req.user?.role === "ADMIN" ? next() : next(forbidden("Only the owner can change this")));
const actor = (req: Request) => ({ id: req.user!.id, role: "ADMIN" as const });
const menuChanged = () => invalidate("menu");
const staffView = <T extends { deliveryOtp: string; userId: string }>(o: T) => publicOrder(o, { id: "", role: "STAFF" });
const imageBody = express.raw({ type: ["image/jpeg", "image/png", "image/webp"], limit: MAX_UPLOAD_BYTES });
async function readImage(req: Request, folder: string) {
  if (!Buffer.isBuffer(req.body) || !req.body.length) throw bad("Send a JPG, PNG or WebP image", "NO_IMAGE");
  try { return await saveImage(req.body, folder); } catch (e) { throw bad((e as Error).message || "That file isn't a usable image", "BAD_IMAGE"); }
}

// ================================================================ live board

/** Everything the live board needs in one call: active orders, today's numbers, delivery boys. */
admin.get("/board", h(async (_req, res) => {
  const since = istStartOfDay();
  const [active, doneToday, today, boys, s] = await Promise.all([
    db.order.findMany({ where: { status: { in: ACTIVE } }, include: orderInclude, orderBy: { placedAt: "asc" } }),
    db.order.findMany({
      where: { status: { in: ["DELIVERED", "REJECTED", "CANCELLED"] }, updatedAt: { gte: since } },
      include: orderInclude, orderBy: { updatedAt: "desc" }, take: 30,
    }),
    db.order.aggregate({ where: { status: "DELIVERED", deliveredAt: { gte: since } }, _count: true, _sum: { total: true } }),
    boyStates(),
    getSettings(),
  ]);
  const yStart = new Date(since.getTime() - 86400_000);
  const [placedToday, yesterday] = await Promise.all([
    db.order.count({ where: { placedAt: { gte: since } } }),
    db.order.aggregate({ where: { status: "DELIVERED", deliveredAt: { gte: yStart, lt: since } }, _count: true, _sum: { total: true } }),
  ]);
  res.json({
    orders: active.map(staffView),
    finished: doneToday.map(staffView),
    stats: {
      placedToday, deliveredToday: today._count, salesToday: today._sum.total ?? 0,
      inKitchen: active.filter((o) => o.status === "PLACED" || o.status === "PREPARING").length,
      outForDelivery: active.filter((o) => o.status === "OUT_FOR_DELIVERY").length,
      ready: active.filter((o) => o.status === "READY").length,
      deliveredYesterday: yesterday._count, salesYesterday: yesterday._sum.total ?? 0,
    },
    boys,
    suggestions: suggestBoys(boys, s, { maxOrdersPerBoy: s.maxOrdersPerBoy, now: Date.now() }),
    hotel: { name: s.hotelName, lat: s.lat, lng: s.lng, acceptingOrders: s.acceptingOrders, autoAccept: s.autoAccept, autoAssign: s.autoAssign, prepMinutes: s.prepMinutes, logoUrl: s.logoUrl },
  });
}));

admin.get("/orders", h(async (req, res) => {
  const q = parse(z.object({
    status: z.string().optional(), search: z.string().optional(),
    from: z.coerce.date().optional(), to: z.coerce.date().optional(),
    page: z.coerce.number().int().min(1).default(1),
  }), req.query);
  const where: Prisma.OrderWhereInput = {
    ...(q.status ? { status: q.status as Prisma.OrderWhereInput["status"] } : { status: { not: "PAYMENT_FAILED" } }),
    ...(q.from || q.to ? { createdAt: { ...(q.from ? { gte: q.from } : {}), ...(q.to ? { lte: q.to } : {}) } } : {}),
    ...(q.search ? { OR: [{ number: { contains: q.search, mode: "insensitive" } }, { customerPhone: { contains: q.search } }, { customerName: { contains: q.search, mode: "insensitive" } }] } : {}),
  };
  const [rows, total] = await Promise.all([
    db.order.findMany({
      where, orderBy: { createdAt: "desc" }, skip: (q.page - 1) * 30, take: 30,
      select: {
        id: true, number: true, status: true, total: true, paymentMethod: true, createdAt: true, deliveredAt: true, customerName: true, customerPhone: true,
        distanceKm: true, rating: true, deliveryBoy: { select: { name: true } }, _count: { select: { items: true } },
      },
    }),
    db.order.count({ where }),
  ]);
  res.json({ rows, total, pages: Math.ceil(total / 30) });
}));

admin.get("/orders/:id", h(async (req, res) => {
  const o = await db.order.findUnique({ where: { id: req.params.id }, include: { ...orderInclude, user: { select: { id: true, phone: true, name: true, createdAt: true } } } });
  if (!o) throw notFound("Order");
  const pastOrders = await db.order.count({ where: { userId: o.userId, status: "DELIVERED" } });
  res.json({ ...staffView(o), pastOrders });
}));

admin.post("/orders/:id/accept", h(async (req, res) => {
  const { prepMinutes } = parse(z.object({ prepMinutes: z.number().int().min(5).max(120) }), req.body);
  res.json(staffView(await acceptOrder(req.params.id, prepMinutes, actor(req))));
}));
admin.post("/orders/:id/reject", h(async (req, res) => {
  const { reason } = parse(z.object({ reason: z.string().min(3).max(140) }), req.body);
  res.json(staffView(await rejectOrder(req.params.id, reason, actor(req))));
}));
admin.post("/orders/:id/ready", h(async (req, res) => {
  res.json(staffView(await transition(req.params.id, "READY", actor(req), "Food is ready")));
}));
admin.post("/orders/:id/assign", h(async (req, res) => {
  const { boyId } = parse(z.object({ boyId: z.string().nullable() }), req.body);
  res.json(staffView(await assignBoy(req.params.id, boyId, actor(req))));
}));
/** Manual override (boy's phone died etc.): mark picked up / delivered / cancel with a reason. */
admin.post("/orders/:id/status", h(async (req, res) => {
  const b = parse(z.object({ to: z.enum(["OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED", "PREPARING"]), note: z.string().min(3).max(140) }), req.body);
  res.json(staffView(await transition(req.params.id, b.to, actor(req), b.note)));
}));
admin.post("/orders/:id/refund-retry", ownerOnly, h(async (req, res) => {
  const p = await db.payment.findFirst({ where: { orderId: req.params.id, method: "ONLINE", status: "CAPTURED" } });
  const o = await db.order.findUnique({ where: { id: req.params.id }, select: { status: true } });
  if (!p || !o || !["CANCELLED", "REJECTED"].includes(o.status)) throw bad("Nothing to refund");
  await refundPayment(p.id, "Retried by admin");
  res.json({ ok: true });
}));
/** COD: the boy handed the cash over at the counter. */
admin.post("/boys/:id/settle-cash", h(async (req, res) => {
  const n = await db.order.updateMany({
    where: { deliveryBoyId: req.params.id, status: "DELIVERED", paymentMethod: "COD", cashSettledAt: null },
    data: { cashSettledAt: new Date() },
  });
  res.json({ settledOrders: n.count });
}));

// ================================================================ delivery boys

admin.get("/boys", h(async (_req, res) => {
  const [boys, all] = await Promise.all([
    boyStates(),
    db.deliveryBoy.findMany({ include: { user: { select: { phone: true } } }, orderBy: { name: "asc" } }),
  ]);
  const cash = await db.order.groupBy({ by: ["deliveryBoyId"], where: { status: "DELIVERED", paymentMethod: "COD", cashSettledAt: null }, _sum: { cashCollected: true } });
  const cashBy = new Map(cash.map((c) => [c.deliveryBoyId, c._sum.cashCollected ?? 0]));
  const live = new Map(boys.map((b) => [b.id, b]));
  res.json(all.map((b) => ({
    id: b.id, name: b.name, phone: b.user.phone, vehicleNo: b.vehicleNo, isActive: b.isActive, isOnline: b.isOnline,
    live: live.get(b.id) ?? null, cashToCollect: cashBy.get(b.id) ?? 0,
  })));
}));

const boyBody = z.object({
  name: z.string().min(2).max(60),
  phone: z.string().regex(/^[6-9]\d{9}$/, "10-digit mobile number"),
  vehicleNo: z.string().max(20).nullish(),
});
admin.post("/boys", ownerOnly, h(async (req, res) => {
  const b = parse(boyBody, req.body);
  const existing = await db.user.findUnique({ where: { phone: b.phone }, include: { boy: true } });
  if (existing?.boy) throw conflict("This number is already a delivery boy");
  if (existing && existing.role !== "CUSTOMER") throw conflict("This number already belongs to staff");
  const user = existing
    ? await db.user.update({ where: { id: existing.id }, data: { role: "DELIVERY", name: existing.name ?? b.name } })
    : await db.user.create({ data: { phone: b.phone, name: b.name, role: "DELIVERY" } });
  const boy = await db.deliveryBoy.create({ data: { userId: user.id, name: b.name, vehicleNo: b.vehicleNo ?? null } });
  res.status(201).json(boy);
}));
admin.patch("/boys/:id", ownerOnly, h(async (req, res) => {
  const b = parse(z.object({ name: z.string().min(2).max(60).optional(), vehicleNo: z.string().max(20).nullish(), isActive: z.boolean().optional() }), req.body);
  if (b.isActive === false) {
    const busy = await db.order.count({ where: { deliveryBoyId: req.params.id, status: { in: ["PREPARING", "READY", "OUT_FOR_DELIVERY"] } } });
    if (busy) throw conflict("Reassign his current orders first");
  }
  const boy = await db.deliveryBoy.update({ where: { id: req.params.id }, data: { ...b, ...(b.isActive === false ? { isOnline: false } : {}) } });
  if (b.isActive !== undefined) await db.user.update({ where: { id: boy.userId }, data: { isBlocked: !b.isActive } });
  if (b.isActive === false) await db.session.updateMany({ where: { userId: boy.userId, revokedAt: null }, data: { revokedAt: new Date() } });
  res.json(boy);
}));
/** GPS trail for the map (route replay, "where was he?"). */
admin.get("/boys/:id/trail", h(async (req, res) => {
  const { minutes, orderId } = parse(z.object({ minutes: z.coerce.number().int().min(5).max(24 * 60).default(60), orderId: z.string().optional() }), req.query);
  res.json(await db.boyLocation.findMany({
    where: { boyId: req.params.id, ...(orderId ? { orderId } : { createdAt: { gte: new Date(Date.now() - minutes * 60_000) } }) },
    orderBy: { createdAt: "asc" }, select: { lat: true, lng: true, speed: true, createdAt: true }, take: 5000,
  }));
}));

// ================================================================ menu

admin.get("/menu", h(async (_req, res) => {
  res.json(await db.menuCategory.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { items: { where: { isDeleted: false }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] } },
  }));
}));

const categoryBody = z.object({ name: z.string().min(2).max(40), sortOrder: z.number().int().optional(), isActive: z.boolean().optional() });
admin.post("/menu/categories", ownerOnly, h(async (req, res) => {
  const b = parse(categoryBody, req.body);
  const last = await db.menuCategory.aggregate({ _max: { sortOrder: true } });
  const c = await db.menuCategory.create({ data: { ...b, sortOrder: b.sortOrder ?? (last._max.sortOrder ?? 0) + 1 } });
  menuChanged();
  res.status(201).json(c);
}));
admin.patch("/menu/categories/:id", ownerOnly, h(async (req, res) => {
  const c = await db.menuCategory.update({ where: { id: req.params.id }, data: parse(categoryBody.partial(), req.body) });
  menuChanged();
  res.json(c);
}));
admin.delete("/menu/categories/:id", ownerOnly, h(async (req, res) => {
  const n = await db.menuItem.count({ where: { categoryId: req.params.id, isDeleted: false } });
  if (n) throw conflict("Move or delete the dishes in this category first");
  await db.menuCategory.delete({ where: { id: req.params.id } });
  menuChanged();
  res.json({ ok: true });
}));

const itemBody = z.object({
  categoryId: z.string(),
  name: z.string().min(2).max(80),
  description: z.string().max(300).nullish(),
  price: z.number().int().min(100).max(10_000_00),
  isVeg: z.boolean(),
  isAvailable: z.boolean().optional(),
  isBestseller: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
});
admin.post("/menu/items", ownerOnly, h(async (req, res) => {
  const it = await db.menuItem.create({ data: parse(itemBody, req.body) });
  menuChanged();
  res.status(201).json(it);
}));
admin.patch("/menu/items/:id", h(async (req, res) => {
  const b = parse(itemBody.partial(), req.body);
  // Staff may only switch availability (out of stock today); everything else is the owner's call.
  if (req.user!.role !== "ADMIN" && Object.keys(b).some((k) => k !== "isAvailable")) throw forbidden("Only the owner can edit dishes");
  const it = await db.menuItem.update({ where: { id: req.params.id }, data: b });
  menuChanged();
  emitToAdmin("menu:changed", { id: it.id, isAvailable: it.isAvailable });
  res.json(it);
}));
admin.delete("/menu/items/:id", ownerOnly, h(async (req, res) => {
  await db.menuItem.update({ where: { id: req.params.id }, data: { isDeleted: true } });
  menuChanged();
  res.json({ ok: true });
}));
/** Dish photo: send the image file as the raw request body. Resized to WebP and stored. */
admin.post("/menu/items/:id/image", ownerOnly, imageBody, h(async (req, res) => {
  const saved = await readImage(req, "menu");
  const it = await db.menuItem.update({ where: { id: req.params.id }, data: { imageUrl: saved.url, imageCredit: null } });
  menuChanged();
  res.json({ imageUrl: it.imageUrl });
}));

// ================================================================ customers & coupons

admin.get("/customers", h(async (req, res) => {
  const { search } = parse(z.object({ search: z.string().optional() }), req.query);
  const users = await db.user.findMany({
    where: { role: "CUSTOMER", ...(search ? { OR: [{ phone: { contains: search } }, { name: { contains: search, mode: "insensitive" } }] } : {}) },
    orderBy: { createdAt: "desc" }, take: 100,
    select: { id: true, name: true, phone: true, isBlocked: true, createdAt: true },
  });
  const stats = await db.order.groupBy({ by: ["userId"], where: { userId: { in: users.map((u) => u.id) }, status: "DELIVERED" }, _count: true, _sum: { total: true }, _max: { deliveredAt: true } });
  const by = new Map(stats.map((s) => [s.userId, s]));
  res.json(users.map((u) => ({ ...u, orders: by.get(u.id)?._count ?? 0, spent: by.get(u.id)?._sum.total ?? 0, lastOrderAt: by.get(u.id)?._max.deliveredAt ?? null })));
}));
admin.patch("/customers/:id", ownerOnly, h(async (req, res) => {
  const { isBlocked } = parse(z.object({ isBlocked: z.boolean() }), req.body);
  const u = await db.user.update({ where: { id: req.params.id }, data: { isBlocked } });
  if (isBlocked) await db.session.updateMany({ where: { userId: u.id, revokedAt: null }, data: { revokedAt: new Date() } });
  res.json({ ok: true });
}));

admin.get("/coupons", h(async (_req, res) => res.json(await db.coupon.findMany({ orderBy: { createdAt: "desc" } }))));
const couponBody = z.object({
  code: z.string().regex(/^[A-Z0-9]{3,15}$/, "3–15 capital letters / digits"),
  description: z.string().max(120).nullish(),
  type: z.enum(["FLAT", "PERCENT"]),
  value: z.number().int().positive(),
  maxDiscount: z.number().int().positive().nullish(),
  minOrder: z.number().int().positive().nullish(),
  usageLimit: z.number().int().positive().nullish(),
  perUserLimit: z.number().int().min(1).max(100).default(1),
  firstOrderOnly: z.boolean().default(false),
  isActive: z.boolean().default(true),
  validTill: z.coerce.date().nullish(),
});
admin.post("/coupons", ownerOnly, h(async (req, res) => {
  const b = parse(couponBody, req.body);
  if (b.type === "PERCENT" && b.value > 90) throw bad("Percent off must be 90 or less");
  res.status(201).json(await db.coupon.create({ data: b }));
}));
admin.patch("/coupons/:id", ownerOnly, h(async (req, res) => {
  res.json(await db.coupon.update({ where: { id: req.params.id }, data: parse(couponBody.partial().omit({ code: true }), req.body) }));
}));

// ================================================================ reports

admin.get("/reports", h(async (req, res) => {
  const { days } = parse(z.object({ days: z.coerce.number().int().min(1).max(90).default(7) }), req.query);
  const since = new Date(istStartOfDay().getTime() - (days - 1) * 86400_000);
  const delivered = { status: "DELIVERED" as const, deliveredAt: { gte: since } };
  const [byDay, totals, byMethod, topItems, perBoy, cancelled, timing] = await Promise.all([
    db.$queryRaw<{ day: string; orders: bigint; sales: bigint }[]>`
      SELECT to_char(("deliveredAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day, count(*) AS orders, sum(total) AS sales
      FROM "Order" WHERE status = 'DELIVERED' AND "deliveredAt" >= ${since} GROUP BY 1 ORDER BY 1`,
    db.order.aggregate({ where: delivered, _count: true, _sum: { total: true, discount: true, deliveryFee: true, gst: true, tip: true }, _avg: { total: true, rating: true } }),
    db.order.groupBy({ by: ["paymentMethod"], where: delivered, _count: true, _sum: { total: true } }),
    db.orderItem.groupBy({ by: ["name"], where: { order: delivered }, _sum: { qty: true, price: true }, orderBy: { _sum: { qty: "desc" } }, take: 10 }),
    db.order.groupBy({ by: ["deliveryBoyId"], where: { ...delivered, deliveryBoyId: { not: null } }, _count: true, _sum: { boyPay: true, distanceKm: true } }),
    db.order.groupBy({ by: ["status"], where: { status: { in: ["CANCELLED", "REJECTED"] }, cancelledAt: { gte: since } }, _count: true }),
    db.$queryRaw<{ prep: number | null; ride: number | null; total: number | null }[]>`
      SELECT avg(extract(epoch from ("readyAt" - "acceptedAt")) / 60)::float AS prep,
             avg(extract(epoch from ("deliveredAt" - "pickedUpAt")) / 60)::float AS ride,
             avg(extract(epoch from ("deliveredAt" - "placedAt")) / 60)::float AS total
      FROM "Order" WHERE status = 'DELIVERED' AND "deliveredAt" >= ${since}`,
  ]);
  const boys = await db.deliveryBoy.findMany({ where: { id: { in: perBoy.map((b) => b.deliveryBoyId!) } }, select: { id: true, name: true } });
  const names = new Map(boys.map((b) => [b.id, b.name]));
  res.json({
    days,
    byDay: byDay.map((d) => ({ day: d.day, orders: Number(d.orders), sales: Number(d.sales) })),
    totals: { orders: totals._count, sales: totals._sum.total ?? 0, discount: totals._sum.discount ?? 0, deliveryFee: totals._sum.deliveryFee ?? 0, gst: totals._sum.gst ?? 0, tips: totals._sum.tip ?? 0, avgOrder: Math.round(totals._avg.total ?? 0), avgRating: totals._avg.rating },
    byMethod: byMethod.map((m) => ({ method: m.paymentMethod, orders: m._count, sales: m._sum.total ?? 0 })),
    topItems: topItems.map((t) => ({ name: t.name, qty: t._sum.qty ?? 0 })),
    perBoy: perBoy.map((b) => ({ id: b.deliveryBoyId, name: names.get(b.deliveryBoyId!) ?? "—", trips: b._count, pay: b._sum.boyPay ?? 0, km: Math.round((b._sum.distanceKm ?? 0) * 10) / 10 })),
    cancelled: Object.fromEntries(cancelled.map((c) => [c.status, c._count])),
    minutes: { prep: timing[0]?.prep, ride: timing[0]?.ride, total: timing[0]?.total },
  });
}));

/** Order trend for the dashboard chart: last 7 days (daily) or last 12 months (monthly), delivered orders. */
admin.get("/trends", h(async (req, res) => {
  const { range } = parse(z.object({ range: z.enum(["week", "month", "day", "hours"]).default("month") }), req.query);
  if (range === "day" || range === "hours") {
    // day: orders placed per hour today (sparkline) · hours: average orders per hour of day over 30 days (peak-hour strip)
    const days = range === "day" ? 1 : 30;
    const from = new Date(istStartOfDay().getTime() - (days - 1) * 86400_000);
    const rows = await db.$queryRawUnsafe<{ h: number; orders: bigint; sales: bigint }[]>(
      `SELECT extract(hour from (("placedAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Kolkata'))::int AS h, count(*) AS orders, coalesce(sum(total), 0) AS sales
       FROM "Order" WHERE "placedAt" >= $1 AND status NOT IN ('PAYMENT_PENDING', 'PAYMENT_FAILED') GROUP BY 1`, from);
    const by = new Map(rows.map((r) => [Number(r.h), r]));
    const buckets = Array.from({ length: 24 }, (_, hr) => {
      const r = by.get(hr);
      const orders = r ? Number(r.orders) / days : 0;
      return { key: String(hr), label: `${hr % 12 || 12}${hr < 12 ? "am" : "pm"}`, orders: Math.round(orders * 10) / 10, sales: r ? Math.round(Number(r.sales) / days) : 0 };
    });
    return res.json({ range, buckets, change: null });
  }
  const ist = `(("deliveredAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Kolkata')`;
  const rows = range === "week"
    ? await db.$queryRawUnsafe<{ k: string; orders: bigint; sales: bigint }[]>(
        `SELECT to_char(${ist}, 'YYYY-MM-DD') AS k, count(*) AS orders, sum(total) AS sales FROM "Order"
         WHERE status = 'DELIVERED' AND "deliveredAt" >= $1 GROUP BY 1`, new Date(istStartOfDay().getTime() - 6 * 86400_000))
    : await db.$queryRawUnsafe<{ k: string; orders: bigint; sales: bigint }[]>(
        `SELECT to_char(${ist}, 'YYYY-MM') AS k, count(*) AS orders, sum(total) AS sales FROM "Order"
         WHERE status = 'DELIVERED' AND "deliveredAt" >= $1 GROUP BY 1`, new Date(Date.now() - 370 * 86400_000));
  const by = new Map(rows.map((r) => [r.k, { orders: Number(r.orders), sales: Number(r.sales) }]));
  const now = new Date(Date.now() + 330 * 60_000); // IST calendar
  const buckets = range === "week"
    ? Array.from({ length: 7 }, (_, i) => {
        const d = new Date(now.getTime() - (6 - i) * 86400_000);
        const k = d.toISOString().slice(0, 10);
        return { key: k, label: d.toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" }), ...(by.get(k) ?? { orders: 0, sales: 0 }) };
      })
    : Array.from({ length: 12 }, (_, i) => {
        const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11 + i, 1));
        const k = d.toISOString().slice(0, 7);
        return { key: k, label: d.toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" }), ...(by.get(k) ?? { orders: 0, sales: 0 }) };
      });
  const last = buckets[buckets.length - 1], prev = buckets[buckets.length - 2];
  res.json({ range, buckets, change: prev?.orders ? Math.round((((last?.orders ?? 0) - prev.orders) / prev.orders) * 1000) / 10 : null });
}));

// ================================================================ settings & staff (owner)

admin.get("/settings", h(async (_req, res) => res.json(await getSettings())));

const settingsBody = z.object({
  hotelName: z.string().min(2).max(60), tagline: z.string().max(100).nullish(), phone: z.string().max(20).nullish(), email: z.string().email().nullish().or(z.literal("")),
  address: z.string().max(200), lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180),
  gstin: z.string().max(20).nullish(), fssai: z.string().max(20).nullish(), themeColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  opensAt: z.number().int().min(0).max(1439), closesAt: z.number().int().min(0).max(1439),
  acceptingOrders: z.boolean(), pauseMessage: z.string().max(120).nullish(),
  maxDeliveryKm: z.number().min(0.5).max(50), minOrder: z.number().int().min(0), packingCharge: z.number().int().min(0),
  deliveryBaseFee: z.number().int().min(0), deliveryBaseKm: z.number().min(0).max(20), deliveryPerKm: z.number().int().min(0),
  freeDeliveryAbove: z.number().int().min(0), gstRate: z.number().min(0).max(28),
  codEnabled: z.boolean(), codMaxAmount: z.number().int().min(0), onlineEnabled: z.boolean(),
  prepMinutes: z.number().int().min(5).max(120), kitchenCapacity: z.number().int().min(1).max(50),
  autoAccept: z.boolean(), autoAssign: z.boolean(), maxOrdersPerBoy: z.number().int().min(1).max(5),
  acceptAlertMin: z.number().int().min(1).max(30), acceptTimeoutMin: z.number().int().min(0).max(120),
  boyPayPerTrip: z.number().int().min(0), boyPayPerKm: z.number().int().min(0),
}).partial();

admin.patch("/settings", h(async (req, res) => {
  const b = parse(settingsBody, req.body);
  // Staff may pause / resume orders (kitchen rush); everything else is owner-only.
  if (req.user!.role !== "ADMIN" && Object.keys(b).some((k) => k !== "acceptingOrders" && k !== "pauseMessage")) throw forbidden("Only the owner can change settings");
  if (b.codEnabled === false && b.onlineEnabled === false) throw bad("Keep at least one payment method on");
  await getSettings(); // make sure the row exists
  const s = await db.settings.update({ where: { id: 1 }, data: { ...b, email: b.email === "" ? null : b.email } });
  settingsChanged();
  emitToAdmin("settings:changed", { acceptingOrders: s.acceptingOrders, autoAccept: s.autoAccept, autoAssign: s.autoAssign });
  res.json(s);
}));
admin.post("/settings/logo", ownerOnly, imageBody, h(async (req, res) => {
  const saved = await readImage(req, "brand");
  const s = await db.settings.update({ where: { id: 1 }, data: { logoUrl: saved.url } });
  settingsChanged();
  res.json({ logoUrl: s.logoUrl });
}));
admin.post("/settings/cover", ownerOnly, imageBody, h(async (req, res) => {
  const saved = await readImage(req, "brand");
  const s = await db.settings.update({ where: { id: 1 }, data: { coverUrl: saved.url, coverCredit: null } });
  settingsChanged();
  res.json({ coverUrl: s.coverUrl });
}));

admin.get("/staff", ownerOnly, h(async (_req, res) => {
  res.json(await db.user.findMany({ where: { role: { in: ["ADMIN", "STAFF"] } }, select: { id: true, name: true, phone: true, role: true, isBlocked: true }, orderBy: { createdAt: "asc" } }));
}));
admin.post("/staff", ownerOnly, h(async (req, res) => {
  const b = parse(z.object({ name: z.string().min(2).max(60), phone: z.string().regex(/^[6-9]\d{9}$/), role: z.enum(["ADMIN", "STAFF"]) }), req.body);
  const u = await db.user.upsert({ where: { phone: b.phone }, update: { role: b.role, name: b.name, isBlocked: false }, create: b });
  res.status(201).json({ id: u.id, name: u.name, phone: u.phone, role: u.role });
}));
admin.delete("/staff/:id", ownerOnly, h(async (req, res) => {
  if (req.params.id === req.user!.id) throw bad("You can't remove yourself");
  await db.user.update({ where: { id: req.params.id }, data: { role: "CUSTOMER" } });
  await db.session.updateMany({ where: { userId: req.params.id, revokedAt: null }, data: { revokedAt: new Date() } });
  res.json({ ok: true });
}));
