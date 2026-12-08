import { Prisma } from "@prisma/client";
import { quote, roadKm, Coupon } from "@hotel/core";
import { db } from "../lib/db";
import { getSettings, pricingSettings } from "./settings";

type Tx = Prisma.TransactionClient | typeof db;
export interface CartItemIn { itemId: string; qty: number }

/**
 * Server-side bill. Prices always come from the database — the client only sends item ids and quantities.
 * Coupon rules that need the customer (per-user limit, first order only) are checked here.
 */
export async function priceCart(
  items: CartItemIn[],
  opts: { userId?: string | null; to: { lat: number; lng: number } | null; couponCode?: string | null; tip?: number },
  tx: Tx = db,
) {
  const s = await getSettings();
  const merged = new Map<string, number>();
  for (const i of items) merged.set(i.itemId, Math.min(50, (merged.get(i.itemId) ?? 0) + Math.max(0, Math.floor(i.qty))));
  const menu = await tx.menuItem.findMany({ where: { id: { in: [...merged.keys()] }, isDeleted: false }, include: { category: { select: { isActive: true } } } });
  const byId = new Map(menu.map((m) => [m.id, m]));
  const missing = [...merged.keys()].filter((id) => !byId.has(id));
  const lines = [...merged.entries()].filter(([id]) => byId.has(id)).map(([id, qty]) => {
    const m = byId.get(id)!;
    return { itemId: id, name: m.name, price: m.price, qty, available: m.isAvailable && m.category.isActive, isVeg: m.isVeg };
  });

  let coupon: Coupon | null = null;
  let couponError: string | null = null;
  if (opts.couponCode) {
    const c = await tx.coupon.findUnique({ where: { code: opts.couponCode.trim().toUpperCase() } });
    if (!c || !c.isActive || (c.validTill && c.validTill < new Date())) couponError = "This coupon is not valid";
    else if (c.usageLimit != null && c.usedCount >= c.usageLimit) couponError = "This coupon has run out";
    else if (opts.userId) {
      const used = await tx.couponUsage.count({ where: { couponId: c.id, userId: opts.userId } });
      if (used >= c.perUserLimit) couponError = "You've already used this coupon";
      else if (c.firstOrderOnly && (await tx.order.count({ where: { userId: opts.userId, status: "DELIVERED" } })) > 0) couponError = "This coupon is for your first order";
    }
    if (!couponError) coupon = { code: c!.code, type: c!.type, value: c!.value, maxDiscount: c!.maxDiscount, minOrder: c!.minOrder };
  }

  const distanceKm = opts.to ? roadKm(s, opts.to) : 0;
  const bill = quote({ lines, settings: pricingSettings(s), distanceKm, coupon, tip: opts.tip });
  if (missing.length) bill.blockers.push("Some items are no longer on the menu. Please review your cart.");
  return { ...bill, couponMessage: couponError ?? bill.couponMessage, couponValid: !!opts.couponCode && !couponError && bill.discount > 0, settings: s, menuById: byId };
}
