import { Router } from "express";
import { z } from "zod";
import { CUSTOMER_LABEL } from "@hotel/core";
import { db } from "../lib/db";
import { bad, h, notFound, parse } from "../lib/http";
import { requireAuth, verifyAccess } from "../lib/auth";
import { priceCart } from "../services/pricing";
import { createOrder, orderInclude, publicOrder, transition } from "../services/orders";
import { boyPosition } from "../realtime";

export const customer = Router();

const cartItems = z.array(z.object({ itemId: z.string(), qty: z.number().int().min(1).max(50) })).max(60);
const point = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });

// ---------------------------------------------------------------- bill (works logged out too)
customer.post("/cart/quote", h(async (req, res) => {
  const body = parse(z.object({
    items: cartItems, couponCode: z.string().max(30).nullish(), tip: z.number().int().min(0).max(50000).optional(),
    addressId: z.string().nullish(), to: point.nullish(),
  }), req.body);
  let userId: string | undefined;
  const hdr = req.headers.authorization;
  if (hdr?.startsWith("Bearer ")) {
    try { userId = verifyAccess(hdr.slice(7)).id; } catch { /* anonymous bill */ }
  }
  let to = body.to ?? null;
  if (body.addressId && userId) {
    const a = await db.address.findFirst({ where: { id: body.addressId, userId } });
    if (a) to = { lat: a.lat, lng: a.lng };
  }
  const q = await priceCart(body.items, { userId, to, couponCode: body.couponCode, tip: body.tip });
  const { settings: _s, menuById: _m, ...bill } = q;
  res.json({ ...bill, hasAddress: !!to });
}));

customer.use(requireAuth());

// ---------------------------------------------------------------- addresses
const addressBody = z.object({
  label: z.string().min(1).max(20).default("Home"),
  house: z.string().min(1, "Enter house / flat no").max(120),
  area: z.string().min(3).max(200),
  landmark: z.string().max(80).nullish(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

customer.get("/addresses", h(async (req, res) => {
  res.json(await db.address.findMany({ where: { userId: req.user!.id, isDeleted: false }, orderBy: { createdAt: "desc" } }));
}));
customer.post("/addresses", h(async (req, res) => {
  const b = parse(addressBody, req.body);
  res.status(201).json(await db.address.create({ data: { ...b, userId: req.user!.id } }));
}));
customer.patch("/addresses/:id", h(async (req, res) => {
  const b = parse(addressBody.partial(), req.body);
  const n = await db.address.updateMany({ where: { id: req.params.id, userId: req.user!.id }, data: b });
  if (!n.count) throw notFound("Address");
  res.json(await db.address.findUnique({ where: { id: req.params.id } }));
}));
customer.delete("/addresses/:id", h(async (req, res) => {
  // Soft delete: past orders keep pointing at it.
  await db.address.updateMany({ where: { id: req.params.id, userId: req.user!.id }, data: { isDeleted: true } });
  res.json({ ok: true });
}));

// ---------------------------------------------------------------- orders
customer.post("/orders", h(async (req, res) => {
  const b = parse(z.object({
    addressId: z.string(), items: cartItems.min(1), couponCode: z.string().max(30).nullish(),
    paymentMethod: z.enum(["ONLINE", "COD"]), expectedTotal: z.number().int().optional(),
    tip: z.number().int().min(0).max(50000).optional(), instructions: z.string().max(200).nullish(),
  }), req.body);
  const { order, gateway } = await createOrder({ ...b, userId: req.user!.id });
  const u = await db.user.findUniqueOrThrow({ where: { id: req.user!.id } });
  res.status(201).json({
    orderId: order.id, number: order.number, status: order.status, total: order.total,
    payment: gateway && { ...gateway, prefill: { contact: u.phone, name: u.name ?? undefined } },
  });
}));

customer.get("/orders", h(async (req, res) => {
  const list = await db.order.findMany({
    where: { userId: req.user!.id, status: { not: "PAYMENT_FAILED" } },
    orderBy: { createdAt: "desc" }, take: 50,
    select: { id: true, number: true, status: true, total: true, createdAt: true, items: { select: { name: true, qty: true, isVeg: true, menuItemId: true } } },
  });
  res.json(list.map((o) => ({ ...o, label: CUSTOMER_LABEL[o.status] })));
}));

customer.get("/orders/:id", h(async (req, res) => {
  const o = await db.order.findFirst({ where: { id: req.params.id, userId: req.user!.id }, include: orderInclude });
  if (!o) throw notFound("Order");
  const boy = o.deliveryBoyId ? await boyPosition(o.deliveryBoyId) : null;
  res.json({ ...publicOrder(o, req.user!), label: CUSTOMER_LABEL[o.status], boyLocation: boy && { lat: boy.lat, lng: boy.lng, heading: boy.heading ?? null, at: boy.ts } });
}));

customer.post("/orders/:id/cancel", h(async (req, res) => {
  const { reason } = parse(z.object({ reason: z.string().max(140).optional() }), req.body ?? {});
  const o = await db.order.findFirst({ where: { id: req.params.id, userId: req.user!.id } });
  if (!o) throw notFound("Order");
  if (!["PAYMENT_PENDING", "PLACED"].includes(o.status)) throw bad("The hotel has started preparing your food, so it can't be cancelled now. Please call the hotel.", "TOO_LATE");
  const fresh = await transition(o.id, "CANCELLED", { id: req.user!.id, role: "CUSTOMER" }, reason ? `Cancelled by you: ${reason}` : "Cancelled by you");
  res.json(publicOrder(fresh, req.user!));
}));

customer.post("/orders/:id/rate", h(async (req, res) => {
  const b = parse(z.object({ rating: z.number().int().min(1).max(5), feedback: z.string().max(300).optional() }), req.body);
  const n = await db.order.updateMany({ where: { id: req.params.id, userId: req.user!.id, status: "DELIVERED" }, data: b });
  if (!n.count) throw bad("You can rate a delivered order");
  res.json({ ok: true });
}));
