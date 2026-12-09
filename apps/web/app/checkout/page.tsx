"use client";
/** Payment: pay method, delivery address on the map, cooking note, tip, terms, total → Place Order. */
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PageTop } from "@/components/PageTop";
import { LiveMap } from "@/components/LiveMap";
import { BillDetails } from "@/components/BillDetails";
import { AddressSheet } from "@/components/AddressSheet";
import { OtpLogin } from "@/components/OtpLogin";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/Toast";
import { api, ApiError } from "@/lib/api";
import { useCart } from "@/lib/cart";
import { useHotel } from "@/lib/hotel";
import { useSession } from "@/lib/session";
import { useBill } from "@/lib/useBill";
import { payOnline, type PlaceResult } from "@/lib/pay";
import { cx, rupee } from "@/lib/format";

const TIPS = [0, 2000, 3000, 5000];

export default function Checkout() {
  const router = useRouter();
  const toast = useToast();
  const { user, ready } = useSession();
  const { hotel } = useHotel();
  const { items, count, spot, coupon, tip, setTip, note, setNote, reset } = useCart();
  const { bill, err, requote } = useBill();
  const [pay, setPay] = useState<"ONLINE" | "COD">("ONLINE");
  const [agree, setAgree] = useState(false);
  const [details, setDetails] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => { if (ready && !count) router.replace("/cart"); }, [ready, count, router]);
  useEffect(() => {
    if (hotel && !hotel.onlineEnabled) setPay("COD");
    if (hotel && !hotel.codEnabled) setPay("ONLINE");
  }, [hotel]);
  useEffect(() => { if (user && spot && !spot.addressId) setSheet(true); }, [user, spot]);

  async function place() {
    if (!spot?.addressId) { setSheet(true); return; }
    if (!bill) return;
    setBusy(true); setMsg(null);
    try {
      const r = await api<PlaceResult>("/orders", { body: { addressId: spot.addressId, items, couponCode: coupon, paymentMethod: pay, expectedTotal: bill.total, tip, instructions: note || null } });
      if (r.payment) {
        const res = await payOnline(r.orderId, r.payment, { name: hotel?.name ?? "Food order", color: hotel?.themeColor ?? "#E23744" });
        if (res === "dismissed") toast("Payment not completed — you can retry from the order page");
      }
      reset();
      router.replace(`/orders/${r.orderId}?placed=1`);
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : "Couldn't place the order");
      requote();
    } finally { setBusy(false); }
  }

  if (ready && !user)
    return (
      <main className="mx-auto min-h-screen max-w-md bg-white lg:max-w-3xl lg:pt-4">
        <PageTop title="Payment" cart={false} />
        <div className="p-5"><OtpLogin title="Log in to order" subtitle="We'll send a 6-digit code to your phone." /></div>
      </main>
    );

  const blockers = bill?.blockers ?? [];
  const canPlace = !!bill && !blockers.length && agree && !!spot?.addressId && hotel?.open !== false && !busy;
  const option = (k: "ONLINE" | "COD", title: string, sub: string, badges?: string[]) => (
    <button onClick={() => setPay(k)} className="flex w-full items-center gap-3 py-2.5 text-left" role="radio" aria-checked={pay === k}>
      <span className={cx("grid h-6 w-6 shrink-0 place-items-center rounded-full border-2", pay === k ? "border-deep" : "border-line")}>{pay === k && <span className="h-3 w-3 rounded-full bg-deep" />}</span>
      <span className="min-w-0 flex-1"><span className="block text-[16px] font-semibold">{title}</span><span className="block text-[12.5px] text-mute">{sub}</span></span>
      {badges?.map((b) => <span key={b} className="rounded-md border border-line px-1.5 py-0.5 text-[10px] font-black text-ink-2">{b}</span>)}
    </button>
  );

  return (
    <main className="mx-auto min-h-screen max-w-md bg-white lg:max-w-3xl lg:pt-4 pb-40">
      <PageTop title="Payment" cart={false} />

      <section className="px-5" role="radiogroup" aria-label="Pay with">
        {hotel?.onlineEnabled !== false && option("ONLINE", "UPI / Cards / Netbanking", "GPay, PhonePe, Paytm, any card — secured by Razorpay", ["UPI", "VISA", "RuPay"])}
        {hotel?.codEnabled !== false && option("COD", "Cash on Delivery", "Pay the delivery partner by cash or UPI")}
      </section>

      <section className="soft mx-4 mt-4 p-4">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-[16px] font-bold"><Icon name="pin" /> Delivery Address</h2>
          <button className="text-[13px] font-bold text-deep" onClick={() => setSheet(true)}>{spot?.addressId ? "Change" : "Add"}</button>
        </div>
        {spot?.addressId ? (
          <>
            <LiveMap points={[{ id: "home", lat: spot.lat, lng: spot.lng, kind: "home" }, ...(hotel ? [{ id: "hotel", lat: hotel.lat, lng: hotel.lng, kind: "hotel" as const }] : [])]} fitKey={`${spot.lat},${spot.lng}`} className="mt-3 h-36 w-full overflow-hidden rounded-2xl" />
            <p className="mt-2.5 text-[13.5px] text-ink-2">{spot.label}</p>
            {bill?.hasAddress && <p className="text-[12.5px] text-mute">{bill.distanceKm.toFixed(1)} km from {hotel?.name}</p>}
          </>
        ) : (
          <button onClick={() => setSheet(true)} className="mt-3 grid h-36 w-full place-items-center rounded-2xl border-2 border-dashed border-line text-[14px] font-bold text-mute">+ Set your delivery address on the map</button>
        )}
      </section>

      <section className="mx-4 mt-4">
        <input className="field" placeholder="Cooking instructions (e.g. less spicy)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
        <p className="mt-4 px-1 text-[14px] font-bold">Tip your delivery partner <span className="font-normal text-mute">· 100% goes to him</span></p>
        <div className="mt-2 flex gap-2 px-1">{TIPS.map((t) => <button key={t} onClick={() => setTip(t)} className={cx("chip !py-2", tip === t && "chip-on")}>{t ? rupee(t) : "No tip"}</button>)}</div>
        <label className="mt-5 flex cursor-pointer items-start gap-3 px-1 text-[13.5px] text-mute">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 h-5 w-5 accent-[rgb(var(--brand))]" />
          <span>I agree to the terms of use, the cancellation policy (cancel only before the hotel accepts) and the privacy policy.</span>
        </label>
      </section>

      {(!!blockers.length || msg || err) && (
        <ul className="mx-4 mt-3 space-y-1">{[...blockers, msg, err].filter(Boolean).map((b) => <li key={b!} className="rounded-xl bg-deep/10 px-3 py-2 text-[13px] font-semibold text-deep">{b}</li>)}</ul>
      )}

      <div className="fixed inset-x-0 bottom-0 z-[900] mx-auto max-w-md bg-white px-4 lg:max-w-3xl lg:rounded-t-3xl lg:shadow-[0_-8px_30px_rgba(0,0,0,.06)] pb-[max(16px,env(safe-area-inset-bottom))] pt-2">
        <div className="soft mb-3 p-4">
          <div className="flex items-center justify-between">
            <div><p className="text-[16px] font-bold">Total Amount</p><button className="text-[13px] text-mute underline" onClick={() => setDetails((v) => !v)}>{details ? "Hide price details" : "See price details"}</button></div>
            <p className="num text-[22px] font-black">{bill ? rupee(bill.total) : "…"}</p>
          </div>
          {details && bill && <div className="mt-3 border-t border-line pt-3"><BillDetails b={bill} gstRate={hotel?.gstRate} title="" /></div>}
        </div>
        <button className="btn-black" disabled={spot?.addressId ? !canPlace : busy} onClick={place}>
          {busy ? "Placing…" : !spot?.addressId ? "Add delivery address" : !agree ? "Accept the terms to continue" : pay === "COD" ? "Place Order" : "Pay & Place Order"}
        </button>
      </div>

      <AddressSheet open={sheet} onClose={() => setSheet(false)} needFullAddress />
    </main>
  );
}
