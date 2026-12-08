import { useCallback, useEffect, useState } from "react";
import { api, msg } from "./api";
import { useCart } from "./cart";
import type { Bill } from "./types";

/** Server bill for the current cart, coupon, tip and delivery spot (re-quoted on every change). */
export function useBill() {
  const { items, coupon, setCoupon, tip, spot } = useCart();
  const [bill, setBill] = useState<Bill | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [couponErr, setCouponErr] = useState<string | null>(null);
  const key = JSON.stringify(items);
  const quote = useCallback(async () => {
    if (!items.length) { setBill(null); return; }
    try {
      const b = await api<Bill>("/cart/quote", { body: { items, couponCode: coupon, tip, addressId: spot?.addressId ?? null, to: spot ? { lat: spot.lat, lng: spot.lng } : null } });
      setBill(b); setErr(null);
      if (coupon && !b.couponValid) { setCouponErr(b.couponMessage ?? "Coupon not valid"); setCoupon(null); }
    } catch (e) { setErr(msg(e, "Couldn't load the bill")); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, coupon, tip, spot, setCoupon]);
  useEffect(() => { const t = setTimeout(quote, 200); return () => clearTimeout(t); }, [quote]);
  return { bill, err, couponErr, setCouponErr, requote: quote };
}
