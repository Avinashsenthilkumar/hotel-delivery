"use client";
/**
 * Everything about the hotel, editable without code: name, logo, colour, location on the map,
 * hours, delivery radius & charges, GST, payments, kitchen and dispatch rules, delivery boy pay, staff.
 */
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { MapPicker } from "@/components/MapPicker";
import { useToast } from "@/components/Toast";
import { useAdmin } from "@/components/admin/AdminShell";
import { api, ApiError, uploadImage } from "@/lib/api";
import { useHotel } from "@/lib/hotel";
import { cx } from "@/lib/format";
import { mediaSrc } from "@/lib/media";

type S = Record<string, string | number | boolean | null>;
const MONEY = ["minOrder", "packingCharge", "deliveryBaseFee", "deliveryPerKm", "freeDeliveryAbove", "codMaxAmount", "boyPayPerTrip", "boyPayPerKm"];
const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const fromTime = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
const COLORS = ["#E23744", "#D9480F", "#0B7A4B", "#1D4E9E", "#7B2CBF", "#8A5A00", "#1E1B18"];

export default function Settings() {
  const toast = useToast();
  const { isOwner } = useAdmin();
  const { reload } = useHotel();
  const [s, setS] = useState<S | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [staff, setStaff] = useState<{ id: string; name: string | null; phone: string; role: string }[]>([]);
  const [nf, setNf] = useState({ name: "", phone: "", role: "STAFF" });
  const logo = useRef<HTMLInputElement>(null);
  const cover = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api<S>("/admin/settings").then((x) => {
      const v: S = { ...x };
      for (const k of MONEY) v[k] = Number(x[k]) / 100; // paise → rupees for editing
      setS(v);
    }).catch(() => {});
    if (isOwner) api<typeof staff>("/admin/staff").then(setStaff).catch(() => {});
  }, [isOwner]);

  if (!isOwner) return <p className="rounded-3xl bg-white p-6 text-mute">Only the owner can change settings. You can pause or resume orders from the top bar.</p>;
  if (!s) return <div className="h-96 animate-pulse rounded-3xl bg-line/60" />;

  const set = (k: string, v: S[string]) => { setS({ ...s, [k]: v }); setDirty(true); };
  const num = (k: string, step = 1, suffix = "") => (
    <div className="flex items-center gap-2">
      <input className="input num" type="number" step={step} min={0} value={String(s[k] ?? "")} onChange={(e) => set(k, e.target.value === "" ? "" : Number(e.target.value))} />
      {suffix && <span className="shrink-0 text-[13px] text-mute">{suffix}</span>}
    </div>
  );
  const toggle = (k: string, label: string, help?: string) => (
    <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-line p-3">
      <input type="checkbox" className="mt-0.5 h-5 w-5 accent-[rgb(var(--brand))]" checked={!!s[k]} onChange={(e) => set(k, e.target.checked)} />
      <span><b className="text-[14px]">{label}</b>{help && <span className="muted block">{help}</span>}</span>
    </label>
  );
  const field = (label: string, el: React.ReactNode, help?: string) => <div><label className="label">{label}</label>{el}{help && <p className="mt-1 text-[12px] text-mute">{help}</p>}</div>;

  async function save() {
    if (!s) return;
    setBusy(true);
    const body: S = {};
    for (const k of ["hotelName", "tagline", "phone", "email", "address", "lat", "lng", "gstin", "fssai", "themeColor", "opensAt", "closesAt", "acceptingOrders", "pauseMessage",
      "maxDeliveryKm", "deliveryBaseKm", "gstRate", "codEnabled", "onlineEnabled", "prepMinutes", "kitchenCapacity", "autoAccept", "autoAssign", "maxOrdersPerBoy", "acceptAlertMin", "acceptTimeoutMin", ...MONEY]) {
      let v = s[k];
      if (MONEY.includes(k)) v = Math.round(Number(v) * 100);
      if (typeof v === "string" && ["tagline", "phone", "email", "gstin", "fssai", "pauseMessage"].includes(k) && !v.trim()) v = null;
      body[k] = v;
    }
    try { await api("/admin/settings", { method: "PATCH", body }); setDirty(false); toast("Settings saved — customers see the changes now"); reload(); }
    catch (e) { toast(e instanceof ApiError ? e.message : "Couldn't save"); }
    finally { setBusy(false); }
  }
  async function upload(kind: "logo" | "cover", f?: File) {
    if (!f) return;
    try { const r = await uploadImage(`/admin/settings/${kind}`, f); setS((x) => x && { ...x, [`${kind}Url`]: r[`${kind}Url`] }); toast("Uploaded"); reload(); }
    catch (e) { toast(e instanceof ApiError ? e.message : "Upload failed"); }
  }
  async function addStaff(e: React.FormEvent) {
    e.preventDefault();
    try { await api("/admin/staff", { body: nf }); setNf({ name: "", phone: "", role: "STAFF" }); setStaff(await api("/admin/staff")); toast("Added"); }
    catch (er) { toast(er instanceof ApiError ? er.message : "Couldn't add"); }
  }

  const card = "rounded-3xl bg-white p-5";
  return (
    <div className="mx-auto max-w-5xl space-y-4 pb-24">
      <section className={card}>
        <h2 className="text-[17px] font-extrabold">Hotel profile</h2>
        <div className="mt-2 grid gap-3 md:grid-cols-2">
          {field("Hotel name *", <input className="input" value={String(s.hotelName ?? "")} onChange={(e) => set("hotelName", e.target.value)} maxLength={60} />, "Shown on the app, bills, Razorpay and the browser tab.")}
          {field("Tagline", <input className="input" value={String(s.tagline ?? "")} onChange={(e) => set("tagline", e.target.value)} maxLength={100} />)}
          {field("Phone", <input className="input num" value={String(s.phone ?? "")} onChange={(e) => set("phone", e.target.value)} maxLength={20} />)}
          {field("Email", <input className="input" value={String(s.email ?? "")} onChange={(e) => set("email", e.target.value)} />)}
          {field("GSTIN", <input className="input uppercase" value={String(s.gstin ?? "")} onChange={(e) => set("gstin", e.target.value.toUpperCase())} maxLength={20} />)}
          {field("FSSAI licence no.", <input className="input" value={String(s.fssai ?? "")} onChange={(e) => set("fssai", e.target.value)} maxLength={20} />)}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-5">
          <div className="flex items-center gap-3">
            <div className="relative grid h-16 w-16 place-items-center overflow-hidden rounded-2xl bg-paper text-2xl">{s.logoUrl ? <Image src={mediaSrc(String(s.logoUrl))} alt="" fill sizes="64px" className="object-cover" /> : "🍽️"}</div>
            <button className="chip" onClick={() => logo.current?.click()}>Upload logo</button>
            <input ref={logo} type="file" accept="image/*" className="hidden" onChange={(e) => upload("logo", e.target.files?.[0])} />
          </div>
          <div className="flex items-center gap-3">
            <div className="relative h-16 w-28 overflow-hidden rounded-2xl bg-paper">{s.coverUrl && <Image src={mediaSrc(String(s.coverUrl))} alt="" fill sizes="112px" className="object-cover" />}</div>
            <button className="chip" onClick={() => cover.current?.click()}>Upload cover photo</button>
            <input ref={cover} type="file" accept="image/*" className="hidden" onChange={(e) => upload("cover", e.target.files?.[0])} />
          </div>
          <div>
            <p className="text-[12px] font-semibold text-mute">Theme colour</p>
            <div className="mt-1 flex items-center gap-1.5">
              {COLORS.map((c) => <button key={c} onClick={() => set("themeColor", c)} className={cx("h-8 w-8 rounded-full border-2", s.themeColor === c ? "border-ink" : "border-white")} style={{ background: c }} aria-label={c} />)}
              <input type="color" value={String(s.themeColor)} onChange={(e) => set("themeColor", e.target.value.toUpperCase())} className="h-8 w-10 cursor-pointer rounded" aria-label="Custom colour" />
            </div>
          </div>
        </div>
      </section>

      <section className={card}>
        <h2 className="text-[17px] font-extrabold">Location & delivery area</h2>
        <p className="muted">Move the map so the pin is on your hotel&apos;s entrance. Delivery boys must be within 200 m of this pin to pick up.</p>
        <div className="mt-3 grid gap-4 md:grid-cols-[1.4fr_1fr]">
          <MapPicker initial={{ lat: Number(s.lat), lng: Number(s.lng) }} pinLabel="Hotel is here" radiusKm={Number(s.maxDeliveryKm) || 1} height="h-80"
            onChange={(p) => { if (Math.abs(p.lat - Number(s.lat)) > 1e-6 || Math.abs(p.lng - Number(s.lng)) > 1e-6) { setS((x) => x && { ...x, lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6) }); setDirty(true); } }} />
          <div className="space-y-2">
            {field("Address (shown to customers & on bills)", <textarea className="input min-h-[80px]" value={String(s.address ?? "")} onChange={(e) => set("address", e.target.value)} maxLength={200} />)}
            {field("Deliver up to", num("maxDeliveryKm", 0.5, "km"), "Dashed circle on the map. Farther addresses can't order.")}
          </div>
        </div>
      </section>

      <section className={card}>
        <h2 className="text-[17px] font-extrabold">Timings</h2>
        <div className="mt-2 grid gap-3 md:grid-cols-3">
          {field("Opens at", <input type="time" className="input" value={toTime(Number(s.opensAt))} onChange={(e) => set("opensAt", fromTime(e.target.value))} />)}
          {field("Closes at", <input type="time" className="input" value={toTime(Number(s.closesAt))} onChange={(e) => set("closesAt", fromTime(e.target.value))} />, "Same time for both = open 24 hours.")}
          {field("Message when paused", <input className="input" value={String(s.pauseMessage ?? "")} onChange={(e) => set("pauseMessage", e.target.value)} placeholder="Kitchen is busy, back in 30 min" maxLength={120} />)}
        </div>
        <div className="mt-3">{toggle("acceptingOrders", "Taking orders", "Turn off to pause ordering instantly (also on the top bar).")}</div>
      </section>

      <section className={card}>
        <h2 className="text-[17px] font-extrabold">Bill & delivery charges</h2>
        <div className="mt-2 grid gap-3 md:grid-cols-4">
          {field("Minimum order", num("minOrder", 1, "₹"))}
          {field("Packing charge", num("packingCharge", 1, "₹ / order"))}
          {field("Delivery fee", num("deliveryBaseFee", 1, "₹"))}
          {field("…covers first", num("deliveryBaseKm", 0.5, "km"))}
          {field("Then per km", num("deliveryPerKm", 1, "₹"))}
          {field("Free delivery above", num("freeDeliveryAbove", 1, "₹"), "0 = never free")}
          {field("GST", num("gstRate", 0.5, "%"), "5% for restaurants. 0 if not registered.")}
        </div>
      </section>

      <section className={card}>
        <h2 className="text-[17px] font-extrabold">Payments</h2>
        <div className="mt-2 grid gap-3 md:grid-cols-3">
          {toggle("onlineEnabled", "Online payment", "UPI, cards, netbanking via Razorpay")}
          {toggle("codEnabled", "Cash on delivery")}
          {field("Cash on delivery up to", num("codMaxAmount", 1, "₹"), "Bigger orders must pay online. 0 = no limit.")}
        </div>
      </section>

      <section className={card}>
        <h2 className="text-[17px] font-extrabold">Kitchen & dispatch</h2>
        <div className="mt-2 grid gap-3 md:grid-cols-4">
          {field("Usual cooking time", num("prepMinutes", 1, "min"))}
          {field("Orders cooked together", num("kitchenCapacity", 1, "orders"), "Used for the delivery time shown to customers.")}
          {field("Ring again if not accepted in", num("acceptAlertMin", 1, "min"))}
          {field("Auto-reject after", num("acceptTimeoutMin", 1, "min"), "0 = never. Refund is automatic.")}
          {field("Max orders per delivery boy", num("maxOrdersPerBoy", 1, "at a time"))}
        </div>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {toggle("autoAccept", "Auto-accept new orders", "Every order is accepted with the usual cooking time. Leave off if you want to check each order.")}
          {toggle("autoAssign", "Auto-assign delivery boy", "The nearest free boy (fair share by trips today) gets the order as soon as it's accepted.")}
        </div>
      </section>

      <section className={card}>
        <h2 className="text-[17px] font-extrabold">Delivery boy pay</h2>
        <p className="muted">Shown in his app as earnings per trip (plus 100% of tips).</p>
        <div className="mt-2 grid gap-3 md:grid-cols-4">
          {field("Per trip", num("boyPayPerTrip", 1, "₹"))}
          {field("Per km", num("boyPayPerKm", 1, "₹"))}
        </div>
      </section>

      <section className={card}>
        <h2 className="text-[17px] font-extrabold">Staff logins</h2>
        <p className="muted">Owner: everything. Staff: live orders, menu availability, delivery boys, pause orders.</p>
        {staff.map((u) => (
          <div key={u.id} className="flex items-center justify-between border-b border-line py-2.5 text-[14px]">
            <span><b>{u.name ?? "—"}</b> <span className="muted num">{u.phone}</span></span>
            <span className="flex items-center gap-2"><span className="chip">{u.role === "ADMIN" ? "Owner" : "Staff"}</span>
              <button className="chip text-coral-ink" onClick={async () => { try { await api(`/admin/staff/${u.id}`, { method: "DELETE" }); setStaff(await api("/admin/staff")); } catch (e) { toast(e instanceof ApiError ? e.message : "Couldn't remove"); } }}>Remove</button></span>
          </div>
        ))}
        <form onSubmit={addStaff} className="mt-3 grid gap-2 md:grid-cols-[1fr_1fr_auto_auto]">
          <input className="input" placeholder="Name" value={nf.name} onChange={(e) => setNf({ ...nf, name: e.target.value })} required />
          <input className="input num" placeholder="Mobile" maxLength={10} value={nf.phone} onChange={(e) => setNf({ ...nf, phone: e.target.value.replace(/\D/g, "") })} required />
          <select className="input" value={nf.role} onChange={(e) => setNf({ ...nf, role: e.target.value })}><option value="STAFF">Staff</option><option value="ADMIN">Owner</option></select>
          <button className="btn btn-sm" disabled={nf.phone.length !== 10 || nf.name.length < 2}>Add</button>
        </form>
      </section>

      <div className={cx("fixed inset-x-0 bottom-0 z-[950] border-t border-line bg-white/95 px-5 py-3 backdrop-blur transition md:left-60", dirty ? "translate-y-0" : "translate-y-full")}>
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          <span className="text-[14px] font-semibold">You have unsaved changes</span>
          <button className="btn btn-sm" disabled={busy || !String(s.hotelName ?? "").trim()} onClick={save}>{busy ? "Saving…" : "Save settings"}</button>
        </div>
      </div>
    </div>
  );
}
