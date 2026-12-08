"use client";
import { useCallback, useEffect, useState } from "react";
import { OrderDrawer } from "@/components/admin/OrderDrawer";
import { StatusPill, STATUS_LABEL } from "@/components/admin/common";
import { api } from "@/lib/api";
import { rupee } from "@/lib/format";
import type { BoyLive, OrderStatus, Suggestion } from "@/lib/types";

interface Row {
  id: string; number: string; status: OrderStatus; total: number; paymentMethod: string; createdAt: string; deliveredAt: string | null;
  customerName: string | null; customerPhone: string; distanceKm: number; rating: number | null; deliveryBoy: { name: string } | null; _count: { items: number };
}

export default function AllOrders() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => { const q = new URLSearchParams(window.location.search).get("search"); if (q) setSearch(q); }, []);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [boys, setBoys] = useState<{ boys: BoyLive[]; suggestions: Suggestion[] }>({ boys: [], suggestions: [] });

  const load = useCallback(() => {
    const q = new URLSearchParams({ page: String(page), ...(status ? { status } : {}), ...(search ? { search } : {}), ...(from ? { from: new Date(from).toISOString() } : {}), ...(to ? { to: new Date(`${to}T23:59:59`).toISOString() } : {}) });
    api<{ rows: Row[]; total: number; pages: number }>(`/admin/orders?${q}`).then((r) => { setRows(r.rows); setPages(r.pages); setTotal(r.total); }).catch(() => setRows([]));
  }, [page, status, search, from, to]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);
  useEffect(() => { api<{ boys: BoyLive[]; suggestions: Suggestion[] }>("/admin/board").then((b) => setBoys({ boys: b.boys, suggestions: b.suggestions })).catch(() => {}); }, []);

  function exportCsv() {
    if (!rows) return;
    const csv = ["Order,Date,Customer,Phone,Items,Total,Payment,Status,Delivery boy,Km,Rating"].concat(rows.map((r) =>
      [r.number, new Date(r.createdAt).toLocaleString("en-IN"), r.customerName ?? "", r.customerPhone, r._count.items, (r.total / 100).toFixed(2), r.paymentMethod, STATUS_LABEL[r.status], r.deliveryBoy?.name ?? "", r.distanceKm, r.rating ?? ""]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = `orders-page-${page}.csv`;
    a.click();
  }

  return (
    <div className="rounded-3xl bg-white p-4">
      <div className="flex flex-wrap items-end gap-2">
        <input className="input w-60" placeholder="Search order no, name, phone" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
        <select className="input w-48" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">All statuses</option>
          {(Object.keys(STATUS_LABEL) as OrderStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
        <label className="text-[12px] text-mute">From<input type="date" className="input" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} /></label>
        <label className="text-[12px] text-mute">To<input type="date" className="input" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} /></label>
        <span className="muted ml-auto">{total} orders</span>
        <button className="btn btn-ghost btn-sm" onClick={exportCsv}>⬇ Export CSV</button>
      </div>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-[13.5px]">
          <thead><tr className="border-b border-line text-left text-[12px] text-mute">
            <th className="py-2">Order</th><th>Date</th><th>Customer</th><th>Items</th><th className="text-right">Total</th><th>Pay</th><th>Status</th><th>Delivery boy</th><th>Rating</th>
          </tr></thead>
          <tbody>
            {rows?.map((r) => (
              <tr key={r.id} onClick={() => setOpen(r.id)} className="cursor-pointer border-b border-line hover:bg-paper">
                <td className="num py-2.5 font-bold">#{r.number}</td>
                <td className="num">{new Date(r.createdAt).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })}</td>
                <td>{r.customerName ?? "—"}<span className="muted block num">{r.customerPhone}</span></td>
                <td className="num">{r._count.items}</td>
                <td className="num text-right font-semibold">{rupee(r.total)}</td>
                <td>{r.paymentMethod}</td>
                <td><StatusPill s={r.status} /></td>
                <td>{r.deliveryBoy?.name ?? "—"}</td>
                <td className="text-gold">{r.rating ? "★".repeat(r.rating) : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows && !rows.length && <p className="py-10 text-center text-mute">No orders match.</p>}
      </div>
      <div className="mt-3 flex items-center justify-end gap-2">
        <button className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>‹ Prev</button>
        <span className="num text-[13px]">Page {page} of {Math.max(1, pages)}</span>
        <button className="btn btn-ghost btn-sm" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Next ›</button>
      </div>
      {open && <OrderDrawer id={open} onClose={() => setOpen(null)} boys={boys.boys} suggestions={boys.suggestions} onChanged={load} />}
    </div>
  );
}
