"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PageTop } from "@/components/PageTop";
import { BottomNav } from "@/components/BottomNav";
import { OtpLogin } from "@/components/OtpLogin";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { useCart } from "@/lib/cart";
import { useToast } from "@/components/Toast";
import { rupee } from "@/lib/format";
import { useRouter } from "next/navigation";
import type { MenuSection, OrderStatus } from "@/lib/types";

interface Row { id: string; number: string; status: OrderStatus; label: string; total: number; createdAt: string; items: { name: string; qty: number; isVeg: boolean; menuItemId: string | null }[] }
const DONE: OrderStatus[] = ["DELIVERED"];
const BAD: OrderStatus[] = ["CANCELLED", "REJECTED", "PAYMENT_FAILED"];

export default function OrdersPage() {
  const { user, ready } = useSession();
  const { add } = useCart();
  const toast = useToast();
  const router = useRouter();
  const [orders, setOrders] = useState<Row[] | null>(null);
  useEffect(() => { if (user) api<Row[]>("/orders").then(setOrders).catch(() => setOrders([])); }, [user]);

  if (ready && !user) return <main className="mx-auto min-h-screen max-w-md bg-white lg:max-w-3xl lg:pt-4"><PageTop title="My orders" /><div className="p-5"><OtpLogin title="Log in to see your orders" /></div></main>;

  return (
    <main className="mx-auto min-h-screen max-w-md bg-white lg:max-w-3xl lg:pt-4 pb-32">
      <PageTop title="My orders" />
      {!orders && <div className="m-3 h-40 animate-pulse rounded-3xl bg-line/60" />}
      {orders?.length === 0 && <div className="py-16 text-center"><p className="text-5xl">🧾</p><p className="mt-3 font-bold">No orders yet</p><Link href="/" className="btn btn-sm mt-4">Order now</Link></div>}
      {orders?.map((o) => (
        <div key={o.id} className="soft m-3 p-4">
          <Link href={`/orders/${o.id}`} className="block">
            <div className="flex items-center justify-between">
              <b className="num text-[14px]">#{o.number}</b>
              <span className={`text-[12px] font-bold ${DONE.includes(o.status) ? "text-ok" : BAD.includes(o.status) ? "text-coral-ink" : "text-deep"}`}>{o.label}</span>
            </div>
            <p className="muted mt-1 line-clamp-2">{o.items.map((i) => `${i.qty} × ${i.name}`).join(", ")}</p>
            <p className="muted mt-1 num">{new Date(o.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })} · {rupee(o.total)}</p>
          </Link>
          {DONE.includes(o.status) && (
            <button className="mt-3 text-[13px] font-bold text-deep" onClick={async () => {
              // Reorder: same dishes at today's prices; anything off the menu or unavailable is skipped.
              const menu = await api<MenuSection[]>("/menu").catch(() => [] as MenuSection[]);
              const byId = new Map(menu.flatMap((c) => c.items).map((d) => [d.id, d]));
              let added = 0;
              o.items.forEach((i) => {
                const d = i.menuItemId ? byId.get(i.menuItemId) : undefined;
                if (d?.isAvailable) for (let k = 0; k < i.qty; k++) { add(d); added++; }
              });
              toast(added ? "Added to cart" : "These dishes aren't available right now");
              if (added) router.push("/cart");
            }}>↻ Reorder</button>
          )}
        </div>
      ))}
      <BottomNav />
    </main>
  );
}
