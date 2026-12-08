import { GEOCODER_URL, ROUTING_URL } from "./config";
import { fetchT } from "./http";

export type LL = [number, number]; // [lat, lng]

/** The public Nominatim server asks every app to identify itself. */
const HEADERS = { "Accept-Language": "en", "User-Agent": "HotelCustomerApp/1.0 (food delivery app)" };

export function metres(a: LL, b: LL): number {
  const R = 6371000, r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b[0] - a[0]) / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(r(b[1] - a[1]) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
/** Road distance estimate, same factor the server uses. */
export const roadKm = (a: LL, b: LL) => (metres(a, b) / 1000) * 1.35;

export interface RoadRoute { line: LL[]; metres: number; seconds: number; straight: boolean }
const cache = new Map<string, RoadRoute>();

/** Road-snapped route through the points; straight lines if routing is unavailable. */
export async function roadRoute(points: LL[]): Promise<RoadRoute> {
  const key = points.map((p) => `${p[0].toFixed(4)},${p[1].toFixed(4)}`).join(";");
  const hit = cache.get(key);
  if (hit) return hit;
  try {
    const coords = points.map((p) => `${p[1]},${p[0]}`).join(";");
    const r = await fetchT(`${ROUTING_URL}/route/v1/driving/${coords}?overview=full&geometries=geojson`, {}, 6000);
    const j = await r.json();
    if (j.code !== "Ok" || !j.routes?.[0]) throw new Error(j.code);
    const route: RoadRoute = {
      line: (j.routes[0].geometry.coordinates as [number, number][]).map(([lng, lat]) => [lat, lng] as LL),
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

export async function reverseGeocode(lat: number, lng: number): Promise<Place> {
  try {
    const r = await fetchT(`${GEOCODER_URL}/reverse?format=jsonv2&zoom=18&addressdetails=1&lat=${lat}&lon=${lng}`, { headers: HEADERS }, 6000);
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

export async function searchPlaces(q: string): Promise<Place[]> {
  if (q.trim().length < 3) return [];
  try {
    const r = await fetchT(`${GEOCODER_URL}/search?format=jsonv2&addressdetails=1&countrycodes=in&limit=6&q=${encodeURIComponent(q)}`, { headers: HEADERS }, 6000);
    const j = (await r.json()) as { lat: string; lon: string; display_name: string; address?: Record<string, string> }[];
    return j.map((x) => ({
      lat: +x.lat, lng: +x.lon, label: x.display_name.split(",").slice(0, 3).join(","),
      city: x.address?.city ?? x.address?.town ?? x.address?.county, pincode: x.address?.postcode,
    }));
  } catch {
    return [];
  }
}
