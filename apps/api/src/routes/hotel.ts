/** Public, no login: hotel info (name, logo, open/closed, charges) and the menu. */
import { Router } from "express";
import { promiseEta, roadKm, suggestBoys } from "@hotel/core";
import { db } from "../lib/db";
import { h } from "../lib/http";
import { cached } from "../lib/cache";
import { getSettings, publicHotel } from "../services/settings";
import { boyStates } from "../services/orders";

export const hotel = Router();

const cacheFor = (seconds: number) => (_req: unknown, res: { setHeader: (k: string, v: string) => void }, next: () => void) => {
  res.setHeader("Cache-Control", `public, max-age=${seconds}, stale-while-revalidate=${seconds * 4}`);
  next();
};

hotel.get("/hotel", cacheFor(10), h(async (req, res) => {
  const s = await getSettings();
  // Promise time for the customer's pin (optional ?lat&lng): cooking + kitchen queue + ride.
  const eta = await cached("eta", 10_000, async () => {
    const [inKitchen, boys] = await Promise.all([db.order.count({ where: { status: { in: ["PLACED", "PREPARING"] } } }), boyStates()]);
    return { inKitchen, freeBoys: suggestBoys(boys, s, { maxOrdersPerBoy: 1, now: Date.now() }).length };
  });
  const lat = Number(req.query.lat), lng = Number(req.query.lng);
  const km = Number.isFinite(lat) && Number.isFinite(lng) ? roadKm(s, { lat, lng }) : 3;
  res.json({
    ...publicHotel(s),
    distanceKm: Number.isFinite(lat) ? km : null,
    deliverable: Number.isFinite(lat) ? km <= s.maxDeliveryKm : null,
    etaMinutes: promiseEta({ roadKm: km, prepMinutes: s.prepMinutes, ordersInKitchen: eta.inKitchen, kitchenCapacity: s.kitchenCapacity, freeDeliveryBoys: eta.freeBoys }),
  });
}));

hotel.get("/menu", cacheFor(15), h(async (_req, res) => {
  res.json(await cached("menu", 15_000, async () => {
    const cats = await db.menuCategory.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: {
        items: {
          where: { isDeleted: false },
          orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
          select: { id: true, name: true, description: true, price: true, isVeg: true, isAvailable: true, isBestseller: true, imageUrl: true, imageCredit: true, categoryId: true },
        },
      },
    });
    // Dish rating = average of customers' order ratings for orders containing the dish (last 90 days).
    const ratings = await db.$queryRaw<{ id: string; rating: number; count: bigint }[]>`
      SELECT oi."menuItemId" AS id, avg(o.rating)::float AS rating, count(*) AS count
      FROM "OrderItem" oi JOIN "Order" o ON o.id = oi."orderId"
      WHERE o.rating IS NOT NULL AND o."deliveredAt" > now() - interval '90 days' AND oi."menuItemId" IS NOT NULL
      GROUP BY 1`;
    const r = new Map(ratings.map((x) => [x.id, { rating: Math.round(x.rating * 10) / 10, ratingCount: Number(x.count) }]));
    return cats.filter((c) => c.items.length).map((c) => ({
      id: c.id, name: c.name,
      items: c.items.map((i) => ({ ...i, rating: r.get(i.id)?.rating ?? null, ratingCount: r.get(i.id)?.ratingCount ?? 0 })),
    }));
  }));
}));

hotel.get("/coupons", cacheFor(60), h(async (_req, res) => {
  const now = new Date();
  res.json(await db.coupon.findMany({
    where: { isActive: true, OR: [{ validTill: null }, { validTill: { gte: now } }] },
    select: { code: true, description: true, type: true, value: true, maxDiscount: true, minOrder: true, firstOrderOnly: true },
    orderBy: { createdAt: "desc" },
  }));
}));
