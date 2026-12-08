"use client";
/** Full order view for the counter: customer, items, bill, timeline, and every action for its status. */
import { useCallback, useEffect, useState } from "react";
import { BillDetails } from "@/components/BillDetails";
import { VegMark } from "@/components/Dish";
import { ChoiceSheet } from "@/components/Sheets";
import { useToast } from "@/components/Toast";
import { BoySelect, PayBadge, StatusPill } from "./common";
import { api, ApiError } from "@/lib/api";
import { useHotel } from "@/lib/hotel";
import { printKot } from "@/lib/kot";
import { clock, cx, rupee, tel } from "@/lib/format";
import type { BoyLive, Order, Suggestion } from "@/lib/types";

type Full = Order & { pastOrders: number };
export const PREP_CHOICES = [10, 15, 20, 30, 45];
export const REJECT_REASONS = ["Item(s) not available", "Kitchen is too busy right now", "Address too far / can't deliver", "Closing soon", "Suspicious order"];

export function OrderDrawer({ id, onClose, boys, suggestions, onChanged, defaultPrep }: { id: string; onClose: () => void; boys: BoyLive[]; suggestions: Suggestion[]; onChanged?: () => void; defaultPrep?: number }) {
  const toast = useToast();
  const { hotel } = useHotel();
  const [o, setO] = useState<Full | null>(null);
  const [busy, setBusy] = useState(false);
  const [prep, setPrep] = useState<number | null>(defaultPrep ?? 20);
  const [sheet, setSheet] = useState<"reject" | "cancel" | "deliver" | null>(null);

  const load = useCallback(() => api<Full>(`/admin/orders/${id}`).then(setO).catch(() => {}), [id]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  async function act(path: string, body: unknown, ok: string) {
    setBusy(true);
    try { await api(`/admin/orders/${id}/${path}`, { body }); toast(ok); await load(); onChanged?.(); }
    catch (e) { toast(e instanceof ApiError ? e.message : "Couldn't update"); }
    finally { setBusy(false); setSheet(null); }
  }

  return (
    <div className="fixed inset-0 z-[1500] flex justify-end bg-ink/40" onClick={(e) => e.target === e.currentTarget && onClose()} role="dialog" aria-modal="true" aria-label="Order details">
      <div className="h-full w-full max-w-lg animate-rise overflow-y-auto bg-white p-5">
        {!o ? <div className="h-64 animate-pulse rounded-2xl bg-line/60" /> : (
          <>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="num text-[22px] font-black">#{o.number}</p>
                <p className="muted num">{new Date(o.placedAt ?? o.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</p>
              </div>
              <div className="flex items-center gap-2"><StatusPill s={o.status} /><button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full bg-paper" aria-label="Close">✕</button></div>
            </div>

            {/* actions */}
            <div className="mt-4 rounded-2xl bg-paper p-3">
              {o.status === "PLACED" && (
                <>
                  <p className="text-[13px] font-bold">Food will be ready in</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {[...new Set([...PREP_CHOICES, defaultPrep ?? 20])].sort((a, b) => a - b).map((m) => <button key={m} onClick={() => setPrep(m)} className={cx("chip", prep === m && "chip-on")}>{m} min</button>)}
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button className="btn btn-ghost" disabled={busy} onClick={() => setSheet("reject")}>Reject</button>
                    <button className="btn" disabled={busy || !prep} onClick={() => act("accept", { prepMinutes: prep }, "Accepted — kitchen notified")}>{prep ? `Accept · ${prep} min` : "Pick a time"}</button>
                  </div>
                </>
              )}
              {(o.status === "PREPARING" || o.status === "READY") && (
                <>
                  <p className="mb-1.5 text-[13px] font-bold">Delivery boy</p>
                  <BoySelect value={o.deliveryBoyId} boys={boys} suggestions={suggestions} disabled={busy}
                    onChange={(boyId) => act("assign", { boyId }, boyId ? "Delivery boy assigned — his app is ringing" : "Delivery boy removed")} />
                  {o.status === "PREPARING" && <button className="btn mt-3" disabled={busy} onClick={() => act("ready", {}, "Marked ready")}>✓ Food is ready</button>}
                </>
              )}
              {o.status === "OUT_FOR_DELIVERY" && (
                <p className="text-[13px]">🛵 <b>{o.deliveryBoy?.name}</b> is on the way. If his phone died, you can <button className="font-bold text-deep underline" onClick={() => setSheet("deliver")}>mark delivered</button>.</p>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <button className="chip" onClick={() => printKot(o, { name: hotel?.name ?? "Hotel", address: hotel?.address, gstin: hotel?.gstin })}>🖨️ Print KOT / bill</button>
                {["PLACED", "PREPARING", "READY", "OUT_FOR_DELIVERY"].includes(o.status) && <button className="chip text-coral-ink" onClick={() => setSheet("cancel")}>Cancel order</button>}
                {["CANCELLED", "REJECTED"].includes(o.status) && o.payments.some((p) => p.method === "ONLINE" && p.status === "CAPTURED") && (
                  <button className="chip text-coral-ink" onClick={() => act("refund-retry", {}, "Refund started")}>↻ Retry refund</button>
                )}
              </div>
            </div>

            {/* customer */}
            <section className="mt-4">
              <h3 className="text-[14px] font-extrabold">Customer</h3>
              <div className="mt-1.5 flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold">{o.customerName ?? "Customer"} {o.pastOrders > 0 ? <span className="muted">· {o.pastOrders} past orders</span> : <span className="rounded bg-ok/15 px-1.5 text-[11px] font-bold text-ok">NEW</span>}</p>
                  <p className="muted num">+91 {o.customerPhone}</p>
                </div>
                <a href={tel(o.customerPhone)} className="chip">📞 Call</a>
              </div>
              <p className="mt-2 text-[13.5px]">📍 {o.addressText} <span className="muted">· {o.distanceKm.toFixed(1)} km</span></p>
              {o.instructions && <p className="mt-2 rounded-xl bg-gold/15 px-3 py-2 text-[13.5px] font-semibold">📝 {o.instructions}</p>}
            </section>

            {/* items */}
            <section className="mt-4">
              <h3 className="text-[14px] font-extrabold">Items <PayBadge o={o} /></h3>
              {o.items.map((i) => (
                <div key={i.id} className="flex items-center gap-2 py-1.5 text-[14.5px]">
                  <VegMark veg={i.isVeg} /><b className="w-8">{i.qty}×</b><span className="flex-1">{i.name}</span><span className="num">{rupee(i.price * i.qty)}</span>
                </div>
              ))}
              <div className="mt-2 border-t border-line pt-2"><BillDetails b={o} gstRate={hotel?.gstRate} /></div>
              {o.paymentMethod === "COD" && o.status === "DELIVERED" && <p className="muted mt-2">Cash {o.cashSettledAt ? `handed over ${clock(o.cashSettledAt)}` : "with the delivery boy (not handed over yet)"}</p>}
            </section>

            {/* timeline */}
            <section className="mt-4">
              <h3 className="text-[14px] font-extrabold">Timeline</h3>
              <ol className="mt-2 space-y-1.5">
                {o.events.map((e) => (
                  <li key={e.id} className="flex gap-3 text-[13px]"><span className="num w-16 shrink-0 text-mute">{clock(e.createdAt)}</span><span>{e.message}<span className="muted"> · {e.actorRole?.toLowerCase()}</span></span></li>
                ))}
              </ol>
              {o.rating && <p className="mt-3 text-[13px]">Customer rating: <b className="text-gold">{"★".repeat(o.rating)}</b> {o.feedback}</p>}
            </section>
          </>
        )}
      </div>

      <ChoiceSheet open={sheet === "reject"} onClose={() => setSheet(null)} title="Reject this order?" subtitle="The customer is told why. Online payments are refunded in full." reasons={REJECT_REASONS} confirmLabel="Reject order" danger
        onConfirm={(reason) => act("reject", { reason }, "Order rejected")} />
      <ChoiceSheet open={sheet === "cancel"} onClose={() => setSheet(null)} title="Cancel this order?" subtitle="Online payments are refunded in full." reasons={["Customer asked to cancel", "Customer not reachable", "Food got spoiled", "Delivery not possible"]} confirmLabel="Cancel order" danger
        onConfirm={(note) => act("status", { to: "CANCELLED", note }, "Order cancelled")} />
      <ChoiceSheet open={sheet === "deliver"} onClose={() => setSheet(null)} title="Mark as delivered?" subtitle="Only when you're sure the customer has the food." reasons={["Delivery boy's phone switched off", "Customer collected at the counter", "OTP not working"]} confirmLabel="Mark delivered"
        onConfirm={(note) => act("status", { to: "DELIVERED", note }, "Marked delivered")} />
    </div>
  );
}
