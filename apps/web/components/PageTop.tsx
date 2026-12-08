"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "./Icon";
import { useCart } from "@/lib/cart";

/** Centered title with round back button and cart badge (like the reference app). */
export function PageTop({ title, sub, back = "/", cart = true }: { title: string; sub?: string; back?: string | null; cart?: boolean }) {
  const router = useRouter();
  const { count } = useCart();
  return (
    <header className="sticky top-0 z-[800] grid grid-cols-[48px_1fr_48px] items-center bg-white/95 px-4 pb-3 pt-[max(14px,env(safe-area-inset-top))] backdrop-blur">
      {back !== null ? (
        <button onClick={() => (history.length > 1 ? router.back() : router.push(back))} className="circle" aria-label="Back"><Icon name="back" /></button>
      ) : <span />}
      <div className="text-center">
        <h1 className="truncate text-[19px] font-extrabold">{title}</h1>
        {sub && <p className="truncate text-[12px] text-mute">{sub}</p>}
      </div>
      {cart ? (
        <Link href="/cart" className="relative justify-self-end p-2" aria-label="Cart">
          <Icon name="cart" size={24} />
          {count > 0 && <span className="absolute right-0 top-0 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-deep px-1 text-[10px] font-black text-white">{count}</span>}
        </Link>
      ) : <span />}
    </header>
  );
}
