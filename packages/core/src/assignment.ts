import { haversineKm, LatLng } from "./geo";

export interface BoyState {
  id: string;
  name: string;
  isOnline: boolean;
  lat?: number | null;
  lng?: number | null;
  lastPingAt?: number | null;  // epoch ms
  activeOrders: number;        // orders assigned and not yet delivered
  deliveredToday: number;
}

export interface Suggestion { id: string; name: string; free: boolean; distanceKm: number | null; reason: string }

/** A boy whose phone hasn't sent GPS for this long is treated as offline. */
export const STALE_MS = 3 * 60_000;

/**
 * Which delivery boy should take an order: online with fresh GPS, under the per-boy limit,
 * free ones first, then nearest to the hotel, then whoever has done fewer trips today (fair share).
 */
export function suggestBoys(boys: BoyState[], hotel: LatLng, opts: { maxOrdersPerBoy: number; now: number }): Suggestion[] {
  return boys
    .filter((b) => b.isOnline && b.lastPingAt != null && opts.now - b.lastPingAt < STALE_MS && b.activeOrders < opts.maxOrdersPerBoy)
    .map((b) => {
      const distanceKm = b.lat != null && b.lng != null ? Math.round(haversineKm(hotel, { lat: b.lat, lng: b.lng }) * 10) / 10 : null;
      return { b, distanceKm };
    })
    .sort((x, y) =>
      Number(x.b.activeOrders > 0) - Number(y.b.activeOrders > 0)
      || (x.distanceKm ?? 99) - (y.distanceKm ?? 99)
      || x.b.deliveredToday - y.b.deliveredToday)
    .map(({ b, distanceKm }) => ({
      id: b.id, name: b.name, free: b.activeOrders === 0, distanceKm,
      reason: `${b.activeOrders === 0 ? "Free" : `Carrying ${b.activeOrders}`} · ${distanceKm == null ? "location unknown" : `${distanceKm} km from hotel`} · ${b.deliveredToday} trips today`,
    }));
}
