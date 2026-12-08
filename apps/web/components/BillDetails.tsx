import { rupee } from "@/lib/format";

interface BillLike { itemTotal: number; discount: number; couponCode?: string | null; packing: number; deliveryFee: number; gst: number; tip: number; roundOff: number; total: number; distanceKm?: number; deliveryFeeLabel?: string }

/** Bill breakdown used by the cart, the order page and the admin order view. */
export function BillDetails({ b, gstRate, title = "Bill details" }: { b: BillLike; gstRate?: number; title?: string }) {
  const row = (label: React.ReactNode, v: React.ReactNode, cls = "") => (
    <div className={`flex justify-between py-1 text-[14px] ${cls}`}><span className="text-ink-2">{label}</span><span className="num">{v}</span></div>
  );
  return (
    <div>
      {title && <h3 className="mb-1 text-[15px] font-extrabold">{title}</h3>}
      {row("Item total", rupee(b.itemTotal))}
      {b.discount > 0 && row(`Discount${b.couponCode ? ` (${b.couponCode})` : ""}`, `− ${rupee(b.discount)}`, "text-ok font-semibold")}
      {b.packing > 0 && row("Packing charge", rupee(b.packing))}
      {row(<>Delivery fee{b.deliveryFeeLabel ? <span className="muted"> · {b.deliveryFeeLabel}</span> : b.distanceKm ? <span className="muted"> · {b.distanceKm.toFixed(1)} km</span> : null}</>,
        b.deliveryFee ? rupee(b.deliveryFee) : <span className="font-semibold text-ok">FREE</span>)}
      {b.gst > 0 && row(`GST${gstRate ? ` (${gstRate}%)` : ""}`, rupee(b.gst))}
      {b.tip > 0 && row("Delivery tip", rupee(b.tip))}
      {b.roundOff !== 0 && row("Round off", `${b.roundOff > 0 ? "" : "− "}${rupee(Math.abs(b.roundOff))}`)}
      <div className="mt-2 flex justify-between border-t border-dashed border-line pt-2.5 text-[16px] font-extrabold">
        <span>To pay</span><span className="num">{rupee(b.total)}</span>
      </div>
    </div>
  );
}
