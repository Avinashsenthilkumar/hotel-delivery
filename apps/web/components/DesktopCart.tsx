"use client";
import Link from "next/link";
import { AddButton, DishImage } from "./Dish";
import { useCart } from "@/lib/cart";
import { useHotel } from "@/lib/hotel";
import { useMenu } from "@/lib/useMenu";
import { rupee } from "@/lib/format";

/** Sticky cart beside the menu on wide screens — add, change quantities and check out without leaving the menu. */
export function DesktopCart() {
  const { lines, count, estTotal } = useCart();
  const { hotel } = useHotel();
  const { byId } = useMenu();
  const items = Object.values(lines);
  const freeAt = hotel?.freeDeliveryAbove ?? 0;
  const left = freeAt - estTotal;
  return (
    <div className="sticky top-[96px] rounded-[28px] border border-line bg-white p-5 shadow-[0_10px_40px_rgba(0,0,0,.06)]">
      <div className="flex items-baseline justify-between">
        <h2 className="text-[19px] font-extrabold">Your cart</h2>
        {count > 0 && <span className="text-[13px] font-semibold text-mute">{count} item{count > 1 ? "s" : ""}</span>}
      </div>
      {!items.length ? (
        <div className="py-10 text-center">
          <p className="text-[44px]">🛒</p>
          <p className="mt-2 font-bold">Your cart is empty</p>
          <p className="muted mt-1 text-[13px]">Add dishes from the menu — they show up here.</p>
        </div>
      ) : (
        <>
          <ul className="mt-4 max-h-[46vh] space-y-3 overflow-y-auto pr-1">
            {items.map((l) => {
              const d = byId(l.dish.id);
              return (
                <li key={l.dish.id} className="flex items-center gap-3">
                  <DishImage dish={d ?? { id: l.dish.id, name: l.dish.name, imageUrl: null, isVeg: l.dish.isVeg }} sizes="56px" className="h-14 w-14 shrink-0 rounded-2xl" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-bold">{l.dish.name}</p>
                    <p className="num text-[13px] text-mute">{rupee(l.dish.price * l.qty)}</p>
                  </div>
                  <AddButton dish={l.dish} size="sm" />
                </li>
              );
            })}
          </ul>
          {freeAt > 0 && (
            <div className="mt-4 rounded-2xl bg-[#F6F4F2] p-3">
              <p className="text-[12.5px] font-semibold">{left > 0 ? <>Add <span className="num">{rupee(left)}</span> more for FREE delivery</> : "🎉 FREE delivery unlocked"}</p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white"><div className={`h-full rounded-full ${left > 0 ? "bg-deep" : "bg-ok"}`} style={{ width: `${Math.min(100, (estTotal / freeAt) * 100)}%` }} /></div>
            </div>
          )}
          <div className="mt-4 flex items-center justify-between border-t border-line pt-4">
            <span className="text-[14px] text-mute">Item total</span>
            <span className="num text-[18px] font-extrabold">{rupee(estTotal)}</span>
          </div>
          <Link href="/cart" className="btn-black mt-4 w-full">Continue Order</Link>
          <p className="mt-2 text-center text-[11.5px] text-mute">Delivery fee, coupon and GST are added on the next step.</p>
        </>
      )}
    </div>
  );
}
