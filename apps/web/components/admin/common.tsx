"use client";
import { cx } from "@/lib/format";
import type { BoyLive, Order, OrderStatus, Suggestion } from "@/lib/types";

export const STATUS_LABEL: Record<OrderStatus, string> = {
  PAYMENT_PENDING: "Awaiting payment", PAYMENT_FAILED: "Payment failed", PLACED: "New", PREPARING: "Preparing", READY: "Ready",
  OUT_FOR_DELIVERY: "Out for delivery", DELIVERED: "Delivered", REJECTED: "Rejected", CANCELLED: "Cancelled",
};
const TONE: Record<OrderStatus, string> = {
  PAYMENT_PENDING: "bg-line text-ink-2", PAYMENT_FAILED: "bg-line text-mute", PLACED: "bg-coral text-white", PREPARING: "bg-gold/20 text-[#8A5A00]",
  READY: "bg-deep/15 text-deep", OUT_FOR_DELIVERY: "bg-[#E4EEFB] text-[#1D4E9E]", DELIVERED: "bg-ok/15 text-ok", REJECTED: "bg-coral/15 text-coral-ink", CANCELLED: "bg-coral/15 text-coral-ink",
};
export function StatusPill({ s }: { s: OrderStatus }) {
  return <span className={cx("rounded-full px-2.5 py-1 text-[11.5px] font-bold", TONE[s])}>{STATUS_LABEL[s]}</span>;
}

export function PayBadge({ o }: { o: Pick<Order, "paymentMethod" | "total"> }) {
  return o.paymentMethod === "COD"
    ? <span className="rounded-md bg-gold/20 px-1.5 py-0.5 text-[11px] font-bold text-[#8A5A00]">COD</span>
    : <span className="rounded-md bg-ok/15 px-1.5 py-0.5 text-[11px] font-bold text-ok">PAID</span>;
}

export const minsAgo = (d: string | null) => (d ? Math.max(0, Math.floor((Date.now() - new Date(d).getTime()) / 60_000)) : 0);

/** Delivery boy picker: suggested (free, nearest, fair share) first, then busy, then off-duty. */
export function BoySelect({ value, boys, suggestions, onChange, disabled }: { value: string | null; boys: BoyLive[]; suggestions: Suggestion[]; onChange: (id: string | null) => void; disabled?: boolean }) {
  const sug = new Set(suggestions.map((s) => s.id));
  const others = boys.filter((b) => !sug.has(b.id));
  return (
    <select className="input py-2 text-[13px]" value={value ?? ""} disabled={disabled} onChange={(e) => onChange(e.target.value || null)} aria-label="Assign delivery boy">
      <option value="">{value ? "— Remove delivery boy —" : "Assign delivery boy…"}</option>
      {!!suggestions.length && (
        <optgroup label="Suggested">
          {suggestions.map((s, i) => <option key={s.id} value={s.id}>{i === 0 ? "★ " : ""}{s.name} — {s.reason}</option>)}
        </optgroup>
      )}
      {!!others.length && (
        <optgroup label="Others">
          {others.map((b) => <option key={b.id} value={b.id}>{b.name} — {!b.isOnline ? "off duty" : b.activeOrders ? `busy (${b.activeOrders})` : "GPS not fresh"}</option>)}
        </optgroup>
      )}
    </select>
  );
}
