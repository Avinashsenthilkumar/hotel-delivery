"use client";
import { useEffect, useState } from "react";
import { useAdmin } from "@/components/admin/AdminShell";
import { api } from "@/lib/api";
import { rupee, tel } from "@/lib/format";

interface C { id: string; name: string | null; phone: string; isBlocked: boolean; createdAt: string; orders: number; spent: number; lastOrderAt: string | null }

export default function Customers() {
  const { isOwner } = useAdmin();
  const [list, setList] = useState<C[] | null>(null);
  const [q, setQ] = useState("");
  useEffect(() => {
    const t = setTimeout(() => api<C[]>(`/admin/customers${q ? `?search=${encodeURIComponent(q)}` : ""}`).then(setList).catch(() => setList([])), 250);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <div className="rounded-3xl bg-white p-4">
      <input className="input w-72" placeholder="Search name or phone" value={q} onChange={(e) => setQ(e.target.value)} />
      <table className="mt-4 w-full text-[13.5px]">
        <thead><tr className="border-b border-line text-left text-[12px] text-mute"><th className="py-2">Customer</th><th>Joined</th><th className="text-right">Orders</th><th className="text-right">Spent</th><th>Last order</th><th /></tr></thead>
        <tbody>
          {list?.map((c) => (
            <tr key={c.id} className="border-b border-line">
              <td className="py-2.5"><b>{c.name ?? "—"}</b><span className="muted block num">{c.phone}</span></td>
              <td className="num">{new Date(c.createdAt).toLocaleDateString("en-IN")}</td>
              <td className="num text-right">{c.orders}</td>
              <td className="num text-right font-semibold">{rupee(c.spent)}</td>
              <td className="num">{c.lastOrderAt ? new Date(c.lastOrderAt).toLocaleDateString("en-IN") : "—"}</td>
              <td className="text-right">
                <a className="chip mr-1" href={tel(c.phone)}>📞</a>
                {isOwner && <button className="chip" onClick={() => api(`/admin/customers/${c.id}`, { method: "PATCH", body: { isBlocked: !c.isBlocked } }).then(() => setList((l) => l && l.map((x) => (x.id === c.id ? { ...x, isBlocked: !x.isBlocked } : x))))}>{c.isBlocked ? "Unblock" : "Block"}</button>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {list && !list.length && <p className="py-10 text-center text-mute">No customers yet.</p>}
    </div>
  );
}
