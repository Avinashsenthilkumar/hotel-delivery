"use client";
/** The hotel's own delivery boys: add / edit / deactivate, who's on duty, live map with GPS trail, cash to collect. */
import { useCallback, useEffect, useState } from "react";
import { LiveMap, MapPoint } from "@/components/LiveMap";
import { useToast } from "@/components/Toast";
import { useAdmin } from "@/components/admin/AdminShell";
import { api, ApiError } from "@/lib/api";
import { getSocket } from "@/lib/socket";
import { cx, rupee, tel, timeAgo } from "@/lib/format";
import { useHotel } from "@/lib/hotel";
import type { LL } from "@/lib/geo";
import type { BoyLive } from "@/lib/types";

interface Boy { id: string; name: string; phone: string; vehicleNo: string | null; isActive: boolean; isOnline: boolean; live: BoyLive | null; cashToCollect: number }

export default function Boys() {
  const toast = useToast();
  const { isOwner } = useAdmin();
  const { hotel } = useHotel();
  const [list, setList] = useState<Boy[] | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [trail, setTrail] = useState<LL[]>([]);
  const [form, setForm] = useState({ name: "", phone: "", vehicleNo: "" });
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api<Boy[]>("/admin/boys").then(setList).catch(() => setList([])), []);
  useEffect(() => { load(); const t = setInterval(load, 30_000); return () => clearInterval(t); }, [load]);
  useEffect(() => {
    let off = () => {};
    getSocket().then((s) => {
      if (!s) return;
      const onMoved = (m: { boyId: string; lat: number; lng: number; heading: number | null; at: number }) => {
        setList((l) => l && l.map((b) => (b.id === m.boyId && b.live ? { ...b, live: { ...b.live, lat: m.lat, lng: m.lng, heading: m.heading, lastPingAt: m.at } } : b)));
        if (m.boyId === sel) setTrail((t) => [...t, [m.lat, m.lng]]);
      };
      s.on("boy:moved", onMoved); s.on("boy:status", load);
      off = () => { s.off("boy:moved", onMoved); s.off("boy:status", load); };
    });
    return () => off();
  }, [sel, load]);
  useEffect(() => {
    if (!sel) { setTrail([]); return; }
    api<{ lat: number; lng: number }[]>(`/admin/boys/${sel}/trail?minutes=120`).then((p) => setTrail(p.map((x) => [x.lat, x.lng]))).catch(() => setTrail([]));
  }, [sel]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try { await api("/admin/boys", { body: { ...form, vehicleNo: form.vehicleNo || null } }); setForm({ name: "", phone: "", vehicleNo: "" }); toast("Added — he can log in to the delivery app with this number"); load(); }
    catch (er) { toast(er instanceof ApiError ? er.message : "Couldn't add"); }
    finally { setBusy(false); }
  }
  async function patch(id: string, body: unknown, ok: string) {
    try { await api(`/admin/boys/${id}`, { method: "PATCH", body }); toast(ok); load(); } catch (er) { toast(er instanceof ApiError ? er.message : "Couldn't update"); }
  }
  async function settle(b: Boy) {
    try { const r = await api<{ settledOrders: number }>(`/admin/boys/${b.id}/settle-cash`, { method: "POST" }); toast(`Cash received for ${r.settledOrders} orders`); load(); }
    catch (er) { toast(er instanceof ApiError ? er.message : "Couldn't settle"); }
  }

  const points: MapPoint[] = [
    ...(hotel ? [{ id: "hotel", lat: hotel.lat, lng: hotel.lng, kind: "hotel" as const, label: hotel.name }] : []),
    ...(list ?? []).filter((b) => b.live?.lat != null).map((b) => ({
      id: b.id, lat: b.live!.lat!, lng: b.live!.lng!, heading: b.live!.heading, label: b.name,
      kind: (!b.isOnline ? "boy-off" : b.live!.activeOrders ? "boy" : "boy-idle") as MapPoint["kind"], onClick: () => setSel(b.id),
    })),
  ];

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_460px]">
      <div className="space-y-4">
        <div className="rounded-3xl bg-white p-4">
          <table className="w-full text-[13.5px]">
            <thead><tr className="border-b border-line text-left text-[12px] text-mute"><th className="py-2">Name</th><th>Status</th><th>Today</th><th>Last GPS</th><th className="text-right">Cash to collect</th><th /></tr></thead>
            <tbody>
              {list?.map((b) => (
                <tr key={b.id} className={cx("border-b border-line", sel === b.id && "bg-tint", !b.isActive && "opacity-50")}>
                  <td className="py-2.5"><button className="text-left" onClick={() => setSel(b.id)}><b>{b.name}</b><span className="muted block num">{b.phone} · {b.vehicleNo ?? "—"}</span></button></td>
                  <td>{!b.isActive ? "Removed" : !b.isOnline ? <span className="text-mute">Off duty</span> : b.live?.activeOrders ? <span className="font-bold text-coral-ink">On delivery ({b.live.activeOrders})</span> : <span className="font-bold text-ok">Free</span>}</td>
                  <td className="num">{b.live?.deliveredToday ?? 0} trips</td>
                  <td className="num">{b.live?.lastPingAt ? timeAgo(new Date(b.live.lastPingAt)) : "—"}</td>
                  <td className="num text-right">{b.cashToCollect ? <button className="font-bold text-deep underline" onClick={() => settle(b)} title="Mark cash received">{rupee(b.cashToCollect)} ✓</button> : "—"}</td>
                  <td className="text-right">
                    <a href={tel(b.phone)} className="chip mr-1">📞</a>
                    {isOwner && <button className="chip" onClick={() => patch(b.id, { isActive: !b.isActive }, b.isActive ? "Removed — he's logged out" : "Re-activated")}>{b.isActive ? "Remove" : "Restore"}</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {list && !list.length && <p className="py-8 text-center text-mute">No delivery boys yet.</p>}
          <p className="muted mt-3">Cash to collect = cash-on-delivery money he has collected and not handed over at the counter yet. Click the amount when he pays it in.</p>
        </div>

        {isOwner && (
          <form onSubmit={add} className="rounded-3xl bg-white p-4">
            <h3 className="text-[15px] font-extrabold">Add a delivery boy</h3>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              <input className="input" placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required minLength={2} />
              <input className="input num" placeholder="Mobile (10 digits)" inputMode="numeric" maxLength={10} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value.replace(/\D/g, "") })} required />
              <input className="input" placeholder="Bike number (optional)" value={form.vehicleNo} onChange={(e) => setForm({ ...form, vehicleNo: e.target.value.toUpperCase() })} />
            </div>
            <button className="btn btn-sm mt-3" disabled={busy || form.phone.length !== 10}>Add</button>
            <p className="muted mt-2">He opens <b>/delivery</b> on his phone (or the delivery app), logs in with this number and taps “Start duty”.</p>
          </form>
        )}
      </div>

      <aside>
        <LiveMap points={points} lines={trail.length > 1 ? [{ id: "trail", points: trail, kind: "trail" }] : []} fitKey={`${sel}-${points.length}`} follow={sel} className="h-[560px] w-full rounded-3xl border border-line" />
        <p className="muted mt-2">{sel ? `Orange line: ${list?.find((b) => b.id === sel)?.name}'s route in the last 2 hours.` : "Click a delivery boy to see his route."}</p>
      </aside>
    </div>
  );
}
