import { haversineKm } from "./geo";

export interface Ping {
  lat: number;
  lng: number;
  accuracy?: number | null; // metres
  speed?: number | null;    // m/s, from device
  heading?: number | null;
  ts: number;               // epoch ms, device time
}

export type PingVerdict = { accept: true } | { accept: false; reason: string };

/**
 * Filters GPS noise before it reaches customers' maps.
 *  - coordinates must be valid
 *  - drop very inaccurate fixes (indoor / cell-tower)
 *  - drop pings closer than minIntervalMs to the previous one
 *  - drop teleports (implied speed above 120 km/h)
 *  - drop pings older than the previous one (out-of-order delivery)
 */
export function checkPing(prev: Ping | null, next: Ping, opts: { minIntervalMs?: number; maxAccuracyM?: number } = {}): PingVerdict {
  const minInterval = opts.minIntervalMs ?? 2000;
  const maxAcc = opts.maxAccuracyM ?? 80;
  if (!Number.isFinite(next.lat) || !Number.isFinite(next.lng) || Math.abs(next.lat) > 90 || Math.abs(next.lng) > 180)
    return { accept: false, reason: "invalid_coords" };
  if (next.accuracy != null && next.accuracy > maxAcc) return { accept: false, reason: "low_accuracy" };
  if (!prev) return { accept: true };
  const dt = next.ts - prev.ts;
  if (dt <= 0) return { accept: false, reason: "out_of_order" };
  if (dt < minInterval) return { accept: false, reason: "too_frequent" };
  const km = haversineKm(prev, next);
  const kmh = km / (dt / 3_600_000);
  if (km > 0.05 && kmh > 120) return { accept: false, reason: "teleport" };
  return { accept: true };
}

/** Smoothly interpolates between two points — used by the route simulator and map animation. */
export function lerp(a: { lat: number; lng: number }, b: { lat: number; lng: number }, t: number) {
  return { lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t };
}
