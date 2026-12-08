import { Settings } from "@prisma/client";
import { hhmm, isOpen, istMinutes, PricingSettings } from "@hotel/core";
import { db } from "../lib/db";
import { cached, invalidate } from "../lib/cache";

/** The single settings row (created with defaults on first use). Cached for 5 s. */
export function getSettings(): Promise<Settings> {
  return cached("settings", 5_000, async () => (await db.settings.findUnique({ where: { id: 1 } })) ?? db.settings.create({ data: { id: 1 } }));
}

export function settingsChanged() {
  invalidate("settings");
  invalidate("menu");
}

export function pricingSettings(s: Settings): PricingSettings {
  return {
    minOrder: s.minOrder, packingCharge: s.packingCharge, deliveryBaseFee: s.deliveryBaseFee, deliveryBaseKm: s.deliveryBaseKm,
    deliveryPerKm: s.deliveryPerKm, freeDeliveryAbove: s.freeDeliveryAbove, maxDeliveryKm: s.maxDeliveryKm, gstRate: s.gstRate,
  };
}

/** Is the hotel taking orders right now, and if not, why (shown on the customer's home screen). */
export function openState(s: Settings, now = new Date()): { open: boolean; reason: string | null } {
  if (!s.acceptingOrders) return { open: false, reason: s.pauseMessage || "Not taking orders right now. Please check back soon." };
  if (!isOpen(s, istMinutes(now))) return { open: false, reason: `Closed now · opens at ${hhmm(s.opensAt)}` };
  return { open: true, reason: null };
}

/** What customers may see (no pay rates, no internal switches). */
export function publicHotel(s: Settings) {
  return {
    name: s.hotelName, tagline: s.tagline, logoUrl: s.logoUrl, coverUrl: s.coverUrl, phone: s.phone, address: s.address,
    lat: s.lat, lng: s.lng, themeColor: s.themeColor, gstin: s.gstin, fssai: s.fssai,
    opensAt: s.opensAt, closesAt: s.closesAt, hours: s.opensAt === s.closesAt ? "Open 24 hours" : `${hhmm(s.opensAt)} – ${hhmm(s.closesAt)}`,
    maxDeliveryKm: s.maxDeliveryKm, minOrder: s.minOrder, freeDeliveryAbove: s.freeDeliveryAbove, packingCharge: s.packingCharge,
    deliveryBaseFee: s.deliveryBaseFee, gstRate: s.gstRate,
    codEnabled: s.codEnabled, codMaxAmount: s.codMaxAmount, onlineEnabled: s.onlineEnabled,
    ...openState(s),
  };
}
