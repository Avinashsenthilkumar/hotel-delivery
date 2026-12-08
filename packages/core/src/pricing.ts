/**
 * Bill for a food order. Money is in paise everywhere.
 *
 *  item total
 *  − coupon discount
 *  + packing charge
 *  + delivery fee   (base fee up to baseKm, then per km; free above a cart value)
 *  + GST            (gstRate % on food + packing + delivery after discount — 5% for restaurants; 0 for non-GST hotels)
 *  + tip            (100% to the delivery boy, no GST)
 *  = total          (rounded to the nearest rupee, the difference shown as "round off")
 */
export interface PricingSettings {
  minOrder: number;            // paise
  packingCharge: number;       // paise per order
  deliveryBaseFee: number;     // paise, covers the first deliveryBaseKm
  deliveryBaseKm: number;
  deliveryPerKm: number;       // paise per km after base
  freeDeliveryAbove: number;   // paise; 0 = never free
  maxDeliveryKm: number;
  gstRate: number;             // percent, e.g. 5
}

export interface CartLine { itemId: string; name: string; price: number; qty: number; available?: boolean }

export interface Coupon { code: string; type: "FLAT" | "PERCENT"; value: number; maxDiscount?: number | null; minOrder?: number | null; active?: boolean }

export interface Bill {
  lines: (CartLine & { lineTotal: number })[];
  itemTotal: number;
  discount: number;
  couponCode: string | null;
  couponMessage: string | null;
  packing: number;
  deliveryFee: number;
  deliveryFeeLabel: string;
  gst: number;
  tip: number;
  roundOff: number;
  total: number;
  distanceKm: number;
  /** Problems that block checkout ("Add ₹40 more", "Too far"). */
  blockers: string[];
}

const rupees = (p: number) => `₹${(p / 100).toFixed(p % 100 ? 2 : 0)}`;

export function deliveryFeeFor(s: PricingSettings, distanceKm: number, itemTotalAfterDiscount: number): { fee: number; label: string } {
  if (s.freeDeliveryAbove > 0 && itemTotalAfterDiscount >= s.freeDeliveryAbove) return { fee: 0, label: "Free delivery" };
  const extraKm = Math.max(0, Math.ceil(distanceKm - s.deliveryBaseKm));
  const fee = s.deliveryBaseFee + extraKm * s.deliveryPerKm;
  return { fee, label: `${distanceKm.toFixed(1)} km` };
}

export function couponDiscount(c: Coupon | null | undefined, itemTotal: number): { discount: number; message: string | null } {
  if (!c) return { discount: 0, message: null };
  if (c.active === false) return { discount: 0, message: `${c.code} has expired` };
  if (c.minOrder && itemTotal < c.minOrder) return { discount: 0, message: `Add ${rupees(c.minOrder - itemTotal)} more to use ${c.code}` };
  let d = c.type === "FLAT" ? c.value : Math.floor((itemTotal * c.value) / 100);
  if (c.maxDiscount) d = Math.min(d, c.maxDiscount);
  d = Math.min(d, itemTotal);
  return { discount: d, message: `${c.code} applied · you save ${rupees(d)}` };
}

export function quote(input: { lines: CartLine[]; settings: PricingSettings; distanceKm: number; coupon?: Coupon | null; tip?: number }): Bill {
  const s = input.settings;
  const blockers: string[] = [];
  const lines = input.lines.filter((l) => l.qty > 0).map((l) => ({ ...l, lineTotal: l.price * l.qty }));
  for (const l of lines) if (l.available === false) blockers.push(`${l.name} is not available now`);
  const itemTotal = lines.reduce((a, l) => a + l.lineTotal, 0);
  const { discount, message } = couponDiscount(input.coupon, itemTotal);
  const afterDiscount = itemTotal - discount;
  const packing = lines.length ? s.packingCharge : 0;
  const { fee: deliveryFee, label: deliveryFeeLabel } = deliveryFeeFor(s, input.distanceKm, afterDiscount);
  const gst = Math.round(((afterDiscount + packing + deliveryFee) * s.gstRate) / 100);
  const tip = Math.max(0, Math.min(input.tip ?? 0, 50000));
  const raw = afterDiscount + packing + deliveryFee + gst + tip;
  const total = Math.round(raw / 100) * 100;
  if (!lines.length) blockers.push("Your cart is empty");
  if (itemTotal < s.minOrder) blockers.push(`Minimum order is ${rupees(s.minOrder)} — add ${rupees(s.minOrder - itemTotal)} more`);
  if (input.distanceKm > s.maxDeliveryKm) blockers.push(`We deliver up to ${s.maxDeliveryKm} km. This address is ${input.distanceKm.toFixed(1)} km away.`);
  return {
    lines, itemTotal, discount, couponCode: discount > 0 ? input.coupon!.code : null, couponMessage: message,
    packing, deliveryFee, deliveryFeeLabel, gst, tip, roundOff: total - raw, total, distanceKm: input.distanceKm, blockers,
  };
}

/** What the hotel pays its delivery boy per trip (shown in his app), plus the full tip. */
export function deliveryPay(distanceKm: number, rate: { perTrip: number; perKm: number }): number {
  return rate.perTrip + Math.round(distanceKm * rate.perKm);
}
