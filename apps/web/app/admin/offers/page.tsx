"use client";
import { useEffect, useState } from "react";
import { useToast } from "@/components/Toast";
import { api, ApiError } from "@/lib/api";
import { cx, rupee } from "@/lib/format";

interface Coupon { id: string; code: string; description: string | null; type: "FLAT" | "PERCENT"; value: number; maxDiscount: number | null; minOrder: number | null; usageLimit: number | null; usedCount: number; perUserLimit: number; firstOrderOnly: boolean; isActive: boolean; validTill: string | null }
const blank = { code: "", description: "", type: "FLAT" as "FLAT" | "PERCENT", value: "", maxDiscount: "", minOrder: "", usageLimit: "", perUserLimit: "1", firstOrderOnly: false, validTill: "" };

export default function Offers() {
  const toast = useToast();
  const [list, setList] = useState<Coupon[]>([]);
  const [f, setF] = useState(blank);
  const load = () => api<Coupon[]>("/admin/coupons").then(setList).catch(() => {});
  useEffect(() => { load(); }, []);
  const rs = (v: string) => (v ? Math.round(Number(v) * 100) : null);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api("/admin/coupons", { body: {
        code: f.code.toUpperCase(), description: f.description || null, type: f.type,
        value: f.type === "FLAT" ? rs(f.value) : Number(f.value), maxDiscount: rs(f.maxDiscount), minOrder: rs(f.minOrder),
        usageLimit: f.usageLimit ? Number(f.usageLimit) : null, perUserLimit: Number(f.perUserLimit) || 1, firstOrderOnly: f.firstOrderOnly,
        validTill: f.validTill ? new Date(`${f.validTill}T23:59:59`).toISOString() : null,
      } });
      setF(blank); toast("Offer created"); load();
    } catch (er) { toast(er instanceof ApiError ? er.message : "Couldn't create"); }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
      <div className="rounded-3xl bg-white p-4">
        <table className="w-full text-[13.5px]">
          <thead><tr className="border-b border-line text-left text-[12px] text-mute"><th className="py-2">Code</th><th>Offer</th><th>Min order</th><th>Used</th><th>Valid till</th><th /></tr></thead>
          <tbody>
            {list.map((c) => (
              <tr key={c.id} className={cx("border-b border-line", !c.isActive && "opacity-50")}>
                <td className="py-2.5 font-bold">{c.code}<span className="muted block font-normal">{c.description}</span></td>
                <td>{c.type === "FLAT" ? `${rupee(c.value)} off` : `${c.value}% off${c.maxDiscount ? ` up to ${rupee(c.maxDiscount)}` : ""}`}{c.firstOrderOnly && <span className="muted block">first order only</span>}</td>
                <td className="num">{c.minOrder ? rupee(c.minOrder) : "—"}</td>
                <td className="num">{c.usedCount}{c.usageLimit ? ` / ${c.usageLimit}` : ""}</td>
                <td className="num">{c.validTill ? new Date(c.validTill).toLocaleDateString("en-IN") : "No end"}</td>
                <td><button className="chip" onClick={() => api(`/admin/coupons/${c.id}`, { method: "PATCH", body: { isActive: !c.isActive } }).then(load)}>{c.isActive ? "Turn off" : "Turn on"}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <form onSubmit={create} className="rounded-3xl bg-white p-4">
        <h3 className="text-[15px] font-extrabold">New offer</h3>
        <label className="label">Code</label><input className="input uppercase" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "") })} maxLength={15} required />
        <label className="label">Shown to customers</label><input className="input" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="₹50 off on orders above ₹299" />
        <div className="mt-3 flex gap-2">{(["FLAT", "PERCENT"] as const).map((t) => <button type="button" key={t} className={cx("chip", f.type === t && "chip-on")} onClick={() => setF({ ...f, type: t })}>{t === "FLAT" ? "₹ off" : "% off"}</button>)}</div>
        <div className="grid grid-cols-2 gap-2">
          <div><label className="label">{f.type === "FLAT" ? "Amount (₹)" : "Percent"}</label><input className="input num" inputMode="decimal" value={f.value} onChange={(e) => setF({ ...f, value: e.target.value })} required /></div>
          {f.type === "PERCENT" && <div><label className="label">Max discount (₹)</label><input className="input num" value={f.maxDiscount} onChange={(e) => setF({ ...f, maxDiscount: e.target.value })} /></div>}
          <div><label className="label">Min order (₹)</label><input className="input num" value={f.minOrder} onChange={(e) => setF({ ...f, minOrder: e.target.value })} /></div>
          <div><label className="label">Total uses (blank = no limit)</label><input className="input num" value={f.usageLimit} onChange={(e) => setF({ ...f, usageLimit: e.target.value })} /></div>
          <div><label className="label">Uses per customer</label><input className="input num" value={f.perUserLimit} onChange={(e) => setF({ ...f, perUserLimit: e.target.value })} /></div>
          <div><label className="label">Valid till</label><input type="date" className="input" value={f.validTill} onChange={(e) => setF({ ...f, validTill: e.target.value })} /></div>
        </div>
        <label className="mt-3 flex items-center gap-2 text-[13px] font-semibold"><input type="checkbox" checked={f.firstOrderOnly} onChange={(e) => setF({ ...f, firstOrderOnly: e.target.checked })} /> First order only</label>
        <button className="btn mt-4" disabled={f.code.length < 3 || !f.value}>Create offer</button>
      </form>
    </div>
  );
}
