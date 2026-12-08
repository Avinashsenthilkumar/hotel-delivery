import type { ReactNode } from "react";
import { View } from "react-native";
import { T } from "./UI";
import { rupee } from "../lib/format";
import { C } from "../lib/theme";

interface BillLike { itemTotal: number; discount: number; couponCode?: string | null; packing: number; deliveryFee: number; gst: number; tip: number; roundOff: number; total: number; distanceKm?: number; deliveryFeeLabel?: string }

/** Bill breakdown used by checkout and the order page. */
export function BillDetails({ b, gstRate, title = "Bill details" }: { b: BillLike; gstRate?: number; title?: string }) {
  const row = (label: ReactNode, v: ReactNode, color: string = C.ink2) => (
    <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 4 }}>
      <T size={14} color={color}>{label}</T><T size={14} color={color} num>{v}</T>
    </View>
  );
  return (
    <View>
      {!!title && <T w={800} size={15.5} style={{ marginBottom: 4 }}>{title}</T>}
      {row("Item total", rupee(b.itemTotal))}
      {b.discount > 0 && row(`Discount${b.couponCode ? ` (${b.couponCode})` : ""}`, `− ${rupee(b.discount)}`, C.ok)}
      {b.packing > 0 && row("Packing charge", rupee(b.packing))}
      {row(`Delivery fee${b.deliveryFeeLabel ? ` · ${b.deliveryFeeLabel}` : b.distanceKm ? ` · ${b.distanceKm.toFixed(1)} km` : ""}`, b.deliveryFee ? rupee(b.deliveryFee) : "FREE", b.deliveryFee ? C.ink2 : C.ok)}
      {b.gst > 0 && row(`GST${gstRate ? ` (${gstRate}%)` : ""}`, rupee(b.gst))}
      {b.tip > 0 && row("Delivery tip", rupee(b.tip))}
      {b.roundOff !== 0 && row("Round off", `${b.roundOff > 0 ? "" : "− "}${rupee(Math.abs(b.roundOff))}`)}
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 8, paddingTop: 10, borderTopWidth: 1, borderColor: C.line, borderStyle: "dashed" }}>
        <T w={800} size={16}>To pay</T><T w={800} size={16} num>{rupee(b.total)}</T>
      </View>
    </View>
  );
}
