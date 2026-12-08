/** Geo helpers. Coordinates are { lat, lng } in decimal degrees. */
export interface LatLng { lat: number; lng: number }

const R = 6371; // earth radius, km
const rad = (d: number) => (d * Math.PI) / 180;

export function haversineKm(a: LatLng, b: LatLng): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Initial bearing from a to b in degrees (0 = north). */
export function bearing(a: LatLng, b: LatLng): number {
  const y = Math.sin(rad(b.lng - a.lng)) * Math.cos(rad(b.lat));
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lng - a.lng));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** Roads are longer than straight lines. 1.35 is a reasonable Indian town average. */
export const ROAD_FACTOR = 1.35;

/** Estimated road distance in km (1 decimal, rounded up) — used for delivery fee and ETA. */
export function roadKm(a: LatLng, b: LatLng): number {
  return Math.ceil(haversineKm(a, b) * ROAD_FACTOR * 10) / 10;
}

/** Opening hours as minutes since midnight (hotel local time). opensAt === closesAt means 24 hours. */
export function isOpen(h: { opensAt: number; closesAt: number }, minutesNow: number): boolean {
  if (h.opensAt === h.closesAt) return true;
  if (h.opensAt < h.closesAt) return minutesNow >= h.opensAt && minutesNow < h.closesAt;
  return minutesNow >= h.opensAt || minutesNow < h.closesAt; // crosses midnight
}

/** Minutes since midnight in IST, independent of server timezone. */
export function istMinutes(d = new Date()): number {
  return (d.getUTCHours() * 60 + d.getUTCMinutes() + 330) % 1440;
}

export const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
