"use client";
/** My Cart: dishes with steppers, promo code, bill details, Continue Order → Payment. Bill always from the server. */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PageTop } from "@/components/PageTop";
import { DishImage, VegMark } from "@/components/Dish";
import { BottomNav } from "@/components/BottomNav";
import { Icon } from "@/components/Icon";
import { api } from "@/lib/api";
import { useCart } from "@/lib/cart";
import { useHotel } from "@/lib/hotel";
import { useBill } from "@/lib/useBill";
import { useMenu } from "@/lib/useMenu";
import { cx, rupee } from "@/lib/format";

interface Coupon { code: string; description: string | null }

export default function CartPage() {
  const router = useRouter();
  const { hotel } = useHotel();
  const { lines, count, add, setQty, coupon, setCoupon, ready } = useCart();
  const { byId } = useMenu();
  const { bill, err, couponErr, setCouponErr } = useBill();
  const [code, setCode] = useState("");
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  useEffect(() => { api<Coupon[]>("/coupons").then(setCoupons).catch(() => {}); }, []);

  if (ready && !count)
    return (
      <main className="mx-auto min-h-screen max-w-md bg-white lg:max-w-3xl lg:pt-4 pb-32">
        <PageTop title="My Cart" />
        <div className="px-8 py-20 text-center">
          <p className="text-6xl">🛒</p><p className="mt-3 text-lg font-extrabold">Your cart is empty</p>
          <p className="muted mt-1">Add something delicious from the menu.</p>
          <Link href="/" className="btn-black mt-6">Browse the menu</Link>
        </div>
        <BottomNav />
      </main>
    );

  const blockers = bill?.blockers.filter((b) => !/delivery|km/i.test(b) || bill.hasAddress) ?? [];
  return (
    <main className="mx-auto min-h-screen max-w-md bg-white lg:max-w-3xl lg:pt-4 pb-36">
      <PageTop title="My Cart" sub={hotel?.name} />

      <div className="space-y-3 px-4">
        {Object.values(lines).map((l) => {
          const d = byId(l.dish.id);
          const line = bill?.lines.find((x) => x.itemId === l.dish.id);
          const unavailable = line?.available === false;
          return (
            <div key={l.dish.id} className={cx("flex items-center gap-3 rounded-3xl bg-white p-2.5 shadow-[0_4px_18px_rgba(0,0,0,.06)]", unavailable && "opacity-60")}>
              <DishImage dish={d ?? { id: l.dish.id, name: l.dish.name, imageUrl: null, isVeg: l.dish.isVeg }} sizes="96px" className="h-[86px] w-[96px] shrink-0 rounded-2xl" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[16px] font-bold">{l.dish.name}</p>
                <p className="flex items-center gap-1.5 text-[12.5px] text-mute"><VegMark veg={l.dish.isVeg} className="scale-90" /> {unavailable ? <span className="font-semibold text-deep">Not available now — remove it</span> : rupee(line?.price ?? l.dish.price) + " each"}</p>
                <p className="num mt-1 text-[18px] font-extrabold">{rupee((line?.price ?? l.dish.price) * l.qty)}</p>
              </div>
              <div className="flex flex-col items-center gap-1 rounded-full bg-[#F6F4F2] px-1.5 py-1.5">
                <button onClick={() => add(l.dish)} className="grid h-7 w-7 place-items-center rounded-full bg-black text-white" aria-label="More"><Icon name="plus" size={14} stroke={2.6} /></button>
                <span className="num text-[14px] font-bold">{l.qty}</span>
                <button onClick={() => setQty(l.dish.id, l.qty - 1)} className="grid h-7 w-7 place-items-center rounded-full bg-white text-ink" aria-label="Less"><Icon name="minus" size={14} stroke={2.6} /></button>
              </div>
            </div>
          );
        })}
        <Link href="/" className="block py-1 text-center text-[14px] font-bold text-deep">+ Add more items</Link>
      </div>

      {/* promo code */}
      <div className="mx-4 mt-3 rounded-full border border-line p-1.5 pl-4">
        {coupon && bill?.couponCode ? (
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-[14px] font-bold text-ok"><Icon name="ticket" /> {bill.couponCode} · you save {rupee(bill.discount)}</span>
            <button className="rounded-full bg-[#F6F4F2] px-4 py-2.5 text-[13px] font-bold" onClick={() => setCoupon(null)}>Remove</button>
          </div>
        ) : (
          <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (code.trim()) { setCouponErr(null); setCoupon(code.trim().toUpperCase()); } }}>
            <span className="text-deep"><Icon name="ticket" /></span>
            <input className="min-w-0 flex-1 bg-transparent text-[15px] uppercase outline-none placeholder:normal-case" placeholder="Promo code" value={code} onChange={(e) => setCode(e.target.value)} maxLength={15} aria-label="Promo code" />
            <button className="rounded-full bg-black px-5 py-3 text-[14px] font-bold text-white disabled:opacity-40" disabled={!code.trim()}>Apply Code</button>
          </form>
        )}
      </div>
      {couponErr && <p className="mx-6 mt-2 text-[13px] font-semibold text-deep">{couponErr}</p>}
      {!coupon && !!coupons.length && (
        <div className="rail mt-3 px-4">
          {coupons.map((c) => (
            <button key={c.code} onClick={() => { setCouponErr(null); setCoupon(c.code); }} className="w-[220px] rounded-2xl border border-dashed border-deep/40 px-3 py-2.5 text-left">
              <b className="text-[13.5px] text-deep">{c.code}</b><span className="muted block line-clamp-2">{c.description}</span>
            </button>
          ))}
        </div>
      )}

      {/* bill */}
      <section className="soft mx-4 mt-4 p-5">
        <h2 className="text-[17px] font-extrabold">Bill Details</h2>
        {!bill ? <div className="mt-3 h-28 animate-pulse rounded-2xl bg-line/60" /> : (
          <div className="mt-2 space-y-2 text-[14.5px]">
            <div className="flex justify-between text-ink-2"><span>Item total</span><span className="num">{rupee(bill.itemTotal)}</span></div>
            {bill.discount > 0 && <div className="flex justify-between font-semibold text-ok"><span>Discount ({bill.couponCode})</span><span className="num">− {rupee(bill.discount)}</span></div>}
            {bill.packing > 0 && <div className="flex justify-between text-ink-2"><span>Packing charge</span><span className="num">{rupee(bill.packing)}</span></div>}
            <div className="flex justify-between text-ink-2"><span>Delivery charge {bill.hasAddress ? `· ${bill.distanceKm.toFixed(1)} km` : ""}</span><span className="num">{!bill.hasAddress ? "at checkout" : bill.deliveryFee ? rupee(bill.deliveryFee) : "FREE"}</span></div>
            {bill.gst > 0 && <div className="flex justify-between text-ink-2"><span>GST ({hotel?.gstRate ?? 5}%)</span><span className="num">{rupee(bill.gst)}</span></div>}
            <div className="flex justify-between border-t border-line pt-3 text-[16px] font-extrabold"><span>Total amount</span><span className="num">{rupee(bill.total)}</span></div>
          </div>
        )}
        {!!blockers.length && <ul className="mt-3 space-y-1">{blockers.map((b) => <li key={b} className="rounded-xl bg-deep/10 px-3 py-2 text-[13px] font-semibold text-deep">{b}</li>)}</ul>}
        {err && <p className="mt-3 text-[13px] font-semibold text-deep">{err}</p>}
      </section>

      <div className="fixed inset-x-0 bottom-0 z-[900] mx-auto max-w-md bg-white px-4 lg:max-w-3xl lg:rounded-t-3xl lg:shadow-[0_-8px_30px_rgba(0,0,0,.06)] pb-[max(16px,env(safe-area-inset-bottom))] pt-3">
        <button className="btn-black" disabled={!bill || !!blockers.length || hotel?.open === false} onClick={() => router.push("/checkout")}>
          {hotel?.open === false ? "Closed now" : "Continue Order"}
        </button>
      </div>
    </main>
  );
}
