"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { cx, rupee } from "@/lib/format";

interface R {
  days: number;
  byDay: { day: string; orders: number; sales: number }[];
  totals: { orders: number; sales: number; discount: number; deliveryFee: number; gst: number; tips: number; avgOrder: number; avgRating: number | null };
  byMethod: { method: string; orders: number; sales: number }[];
  topItems: { name: string; qty: number }[];
  perBoy: { id: string; name: string; trips: number; pay: number; km: number }[];
  cancelled: Record<string, number>;
  minutes: { prep: number | null; ride: number | null; total: number | null };
}

export default function Reports() {
  const [days, setDays] = useState(7);
  const [r, setR] = useState<R | null>(null);
  useEffect(() => { setR(null); api<R>(`/admin/reports?days=${days}`).then(setR).catch(() => {}); }, [days]);
  const max = Math.max(1, ...(r?.byDay.map((d) => d.sales) ?? [1]));
  const m = (v: number | null) => (v == null ? "—" : `${Math.round(v)} min`);

  return (
    <div className="space-y-4">
      <div className="flex gap-2">{[1, 7, 30, 90].map((d) => <button key={d} className={cx("chip", days === d && "chip-on")} onClick={() => setDays(d)}>{d === 1 ? "Today" : `${d} days`}</button>)}</div>
      {!r ? <div className="h-72 animate-pulse rounded-3xl bg-line/60" /> : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
            {[
              ["Sales", rupee(r.totals.sales)], ["Orders delivered", r.totals.orders], ["Average order", rupee(r.totals.avgOrder)],
              ["GST collected", rupee(r.totals.gst)], ["Avg rating", r.totals.avgRating ? `${r.totals.avgRating.toFixed(1)} ★` : "—"],
              ["Rejected / cancelled", `${r.cancelled.REJECTED ?? 0} / ${r.cancelled.CANCELLED ?? 0}`],
            ].map(([l, v]) => <div key={String(l)} className="rounded-2xl bg-white p-4"><p className="num text-[22px] font-black">{v}</p><p className="muted">{l}</p></div>)}
          </div>

          <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
            <section className="rounded-3xl bg-white p-4">
              <h3 className="text-[15px] font-extrabold">Sales by day</h3>
              {!r.byDay.length ? <p className="muted py-10 text-center">No delivered orders in this period.</p> : (
                <div className="mt-4 flex h-56 items-end gap-1.5">
                  {r.byDay.map((d) => (
                    <div key={d.day} className="group flex flex-1 flex-col items-center justify-end" title={`${d.day}: ${rupee(d.sales)} · ${d.orders} orders`}>
                      <span className="num mb-1 hidden text-[11px] font-bold group-hover:block">{rupee(d.sales)}</span>
                      <div className="w-full rounded-t-md bg-deep" style={{ height: `${Math.max(3, (d.sales / max) * 190)}px` }} />
                      <span className="num mt-1 text-[10.5px] text-mute">{d.day.slice(8)}/{d.day.slice(5, 7)}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>
            <section className="rounded-3xl bg-white p-4">
              <h3 className="text-[15px] font-extrabold">Speed</h3>
              <div className="mt-2 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-2xl bg-paper p-3"><p className="num text-[20px] font-black">{m(r.minutes.prep)}</p><p className="muted">Cooking</p></div>
                <div className="rounded-2xl bg-paper p-3"><p className="num text-[20px] font-black">{m(r.minutes.ride)}</p><p className="muted">Riding</p></div>
                <div className="rounded-2xl bg-paper p-3"><p className="num text-[20px] font-black">{m(r.minutes.total)}</p><p className="muted">Order → door</p></div>
              </div>
              <h3 className="mt-5 text-[15px] font-extrabold">Payments</h3>
              {r.byMethod.map((x) => <div key={x.method} className="flex justify-between border-b border-line py-2 text-[14px]"><span>{x.method === "COD" ? "Cash on delivery" : "Online"} · {x.orders}</span><b className="num">{rupee(x.sales)}</b></div>)}
              <div className="flex justify-between py-2 text-[14px]"><span>Tips (paid to boys)</span><b className="num">{rupee(r.totals.tips)}</b></div>
            </section>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className="rounded-3xl bg-white p-4">
              <h3 className="text-[15px] font-extrabold">Top dishes</h3>
              {r.topItems.map((t, i) => (
                <div key={t.name} className="flex items-center gap-3 border-b border-line py-2 text-[14px] last:border-0">
                  <span className="num w-5 text-mute">{i + 1}</span><span className="flex-1">{t.name}</span><b className="num">{t.qty} sold</b>
                </div>
              ))}
            </section>
            <section className="rounded-3xl bg-white p-4">
              <h3 className="text-[15px] font-extrabold">Delivery boys</h3>
              <table className="mt-2 w-full text-[14px]">
                <thead><tr className="text-left text-[12px] text-mute"><th className="py-1">Name</th><th className="text-right">Trips</th><th className="text-right">Km</th><th className="text-right">Pay + tips</th></tr></thead>
                <tbody>{r.perBoy.map((b) => <tr key={b.id} className="border-t border-line"><td className="py-2">{b.name}</td><td className="num text-right">{b.trips}</td><td className="num text-right">{b.km}</td><td className="num text-right font-semibold">{rupee(b.pay)}</td></tr>)}</tbody>
              </table>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
