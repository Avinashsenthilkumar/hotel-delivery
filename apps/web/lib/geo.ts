"use client";
/**
 * Map services, all swappable by env var:
 *  - Tiles:     NEXT_PUBLIC_MAP_TILE_URL     (default OpenStreetMap; use MapTiler/Mapbox/Google in production)
 *  - Routing:   NEXT_PUBLIC_ROUTING_URL      (any OSRM-compatible server; default is the public OSRM demo)
 *  - Geocoding: NEXT_PUBLIC_GEOCODER_URL     (any Nominatim-compatible server; default nominatim.openstreetmap.org)
 *
 * The public OSRM and Nominatim servers are free but rate-limited and not meant for production
 * traffic. For launch, self-host OSRM (one Docker container with the India extract) and use a
 * paid geocoder (LocationIQ, Google, MapTiler) or your own Nominatim.
 */
export type LL = [number, number]; // [lat, lng]

export const TILE_URL = process.env.NEXT_PUBLIC_MAP_TILE_URL ?? "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
export const TILE_ATTRIBUTION = process.env.NEXT_PUBLIC_MAP_ATTRIBUTION ?? "© OpenStreetMap contributors";
const ROUTING = process.env.NEXT_PUBLIC_ROUTING_URL ?? "https://router.project-osrm.org";
const GEOCODER = process.env.NEXT_PUBLIC_GEOCODER_URL ?? "https://nominatim.openstreetmap.org";

/** Straight-line distance in metres. */
export function metres(a: LL, b: LL): number {
  const R = 6371000, r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b[0] - a[0]) / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(r(b[1] - a[1]) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Shortest distance from a point to a polyline, in metres (approximate, fine at city scale). */
export function offRouteMetres(p: LL, line: LL[]): number {
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const [a, b] = [line[i], line[i + 1]];
    const k = Math.cos((p[0] * Math.PI) / 180);
    const ax = a[1] * k, ay = a[0], bx = b[1] * k, by = b[0], px = p[1] * k, py = p[0];
    const dx = bx - ax, dy = by - ay;
    const t = dx || dy ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy))) : 0;
    best = Math.min(best, metres(p, [ay + t * dy, (ax + t * dx) / k]));
  }
  return best;
}

export interface RoadRoute { line: LL[]; metres: number; seconds: number; straight: boolean }
const cache = new Map<string, RoadRoute>();

/** Road-snapped route through the given points. Falls back to straight lines if routing is unavailable. */
export async function roadRoute(points: LL[]): Promise<RoadRoute> {
  const key = points.map((p) => `${p[0].toFixed(4)},${p[1].toFixed(4)}`).join(";");
  const hit = cache.get(key);
  if (hit) return hit;
  try {
    const coords = points.map((p) => `${p[1]},${p[0]}`).join(";");
    const r = await fetch(`${ROUTING}/route/v1/driving/${coords}?overview=full&geometries=geojson`, { signal: AbortSignal.timeout(6000) });
    const j = await r.json();
    if (j.code !== "Ok" || !j.routes?.[0]) throw new Error(j.code);
    const route: RoadRoute = {
      line: (j.routes[0].geometry.coordinates as [number, number][]).map(([lng, lat]) => [lat, lng]),
      metres: j.routes[0].distance, seconds: j.routes[0].duration, straight: false,
    };
    cache.set(key, route);
    if (cache.size > 50) cache.delete(cache.keys().next().value!);
    return route;
  } catch {
    let m = 0;
    for (let i = 0; i < points.length - 1; i++) m += metres(points[i], points[i + 1]) * 1.35;
    return { line: points, metres: m, seconds: (m / 1000 / 18) * 3600, straight: true };
  }
}

export interface Place { lat: number; lng: number; line1?: string; area?: string; city?: string; pincode?: string; label: string }

/** Coordinates → readable address (debounce calls: public Nominatim allows 1 request/second). */
export async function reverseGeocode(lat: number, lng: number): Promise<Place> {
  try {
    const r = await fetch(`${GEOCODER}/reverse?format=jsonv2&zoom=18&addressdetails=1&lat=${lat}&lon=${lng}`, { headers: { "Accept-Language": "en" }, signal: AbortSignal.timeout(6000) });
    const j = await r.json();
    const a = j.address ?? {};
    const line1 = [a.house_number, a.road].filter(Boolean).join(", ");
    const area = a.neighbourhood ?? a.suburb ?? a.quarter ?? a.village ?? "";
    const city = a.city ?? a.town ?? a.county ?? a.state_district ?? "";
    return { lat, lng, line1, area, city, pincode: a.postcode ?? "", label: [line1 || area, city].filter(Boolean).join(", ") || j.display_name || "Pinned location" };
  } catch {
    return { lat, lng, label: `Pinned at ${lat.toFixed(5)}, ${lng.toFixed(5)}` };
  }
}

/** Free-text search, limited to India. */
export async function searchPlaces(q: string): Promise<Place[]> {
  if (q.trim().length < 3) return [];
  try {
    const r = await fetch(`${GEOCODER}/search?format=jsonv2&addressdetails=1&countrycodes=in&limit=6&q=${encodeURIComponent(q)}`, { headers: { "Accept-Language": "en" }, signal: AbortSignal.timeout(6000) });
    const j = (await r.json()) as { lat: string; lon: string; display_name: string; address?: Record<string, string> }[];
    return j.map((x) => ({
      lat: +x.lat, lng: +x.lon, label: x.display_name.split(",").slice(0, 3).join(","),
      city: x.address?.city ?? x.address?.town ?? x.address?.county, pincode: x.address?.postcode,
    }));
  } catch {
    return [];
  }
}

export function currentPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("Location isn't available on this device"));
    navigator.geolocation.getCurrentPosition(resolve, (e) => reject(new Error(e.code === e.PERMISSION_DENIED ? "Location permission was denied. Allow it in your browser settings." : "Couldn't get your location. Try again outdoors or pick on the map.")), { enableHighAccuracy: true, timeout: 12_000, maximumAge: 10_000 });
  });
}

/** Compass bearing from a to b in degrees (0 = north). Used when the device doesn't report heading. */
export function bearingDeg(a: LL, b: LL): number {
  const r = (d: number) => (d * Math.PI) / 180;
  const y = Math.sin(r(b[1] - a[1])) * Math.cos(r(b[0]));
  const x = Math.cos(r(a[0])) * Math.sin(r(b[0])) - Math.sin(r(a[0])) * Math.cos(r(b[0])) * Math.cos(r(b[1] - a[1]));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}
