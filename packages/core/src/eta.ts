import { haversineKm, LatLng, ROAD_FACTOR } from "./geo";

/** Two-wheeler average including signals, km/h. */
export const RIDER_SPEED_KMH = 20;

export interface PromiseInput {
  roadKm: number;          // hotel → customer
  prepMinutes: number;     // hotel's normal cooking time (settings)
  ordersInKitchen: number; // orders being prepared right now
  kitchenCapacity: number; // orders the kitchen can cook in parallel (settings)
  freeDeliveryBoys: number;
}

/** "Delivery in 35 min" shown before checkout: cooking (+ queue) + waiting for a boy + riding. */
export function promiseEta(i: PromiseInput): number {
  const queue = Math.max(0, i.ordersInKitchen - i.kitchenCapacity + 1) * Math.ceil(i.prepMinutes / Math.max(1, i.kitchenCapacity));
  const boyWait = i.freeDeliveryBoys > 0 ? 0 : 8;
  const ride = (i.roadKm / RIDER_SPEED_KMH) * 60;
  return Math.min(120, Math.max(15, Math.round((i.prepMinutes + queue + Math.max(0, boyWait - i.prepMinutes / 2) + ride) / 5) * 5));
}

/** Live ETA while the delivery boy is moving. Uses the phone's speed when believable. */
export function liveEtaMinutes(boy: LatLng, dest: LatLng, speedKmh?: number | null): { minutes: number; distanceKm: number } {
  const distanceKm = haversineKm(boy, dest) * ROAD_FACTOR;
  const v = speedKmh && speedKmh > 5 && speedKmh < 60 ? (speedKmh + RIDER_SPEED_KMH) / 2 : RIDER_SPEED_KMH;
  return { minutes: Math.max(1, Math.ceil((distanceKm / v) * 60)), distanceKm: Math.round(distanceKm * 100) / 100 };
}
