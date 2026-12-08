"use client";
/**
 * Where should we deliver? Saved addresses (when logged in), or pick a new spot on the real map.
 * Logged out: just a map pin (enough for distance, delivery fee and ETA on the menu).
 * Logged in: the pin + house / flat no + landmark is saved as an address for checkout.
 */
import { useEffect, useState } from "react";
import { MapPicker } from "./MapPicker";
import { api, ApiError } from "@/lib/api";
import { useCart } from "@/lib/cart";
import { useHotel } from "@/lib/hotel";
import { useSession } from "@/lib/session";
import { cx } from "@/lib/format";
import { metres, type Place } from "@/lib/geo";
import type { Address } from "@/lib/types";

export function AddressSheet({ open, onClose, needFullAddress }: { open: boolean; onClose: () => void; needFullAddress?: boolean }) {
  const { user } = useSession();
  const { hotel } = useHotel();
  const { spot, setSpot } = useCart();
  const [list, setList] = useState<Address[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [place, setPlace] = useState<Place | null>(null);
  const [house, setHouse] = useState("");
  const [landmark, setLandmark] = useState("");
  const [label, setLabel] = useState("Home");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErr(null);
    if (user) api<Address[]>("/addresses").then((a) => { setList(a); setAdding(!a.length); }).catch(() => setList([]));
    else { setList([]); setAdding(true); }
  }, [open, user]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);
  if (!open) return null;

  const km = (p: { lat: number; lng: number }) => (hotel ? (metres([hotel.lat, hotel.lng], [p.lat, p.lng]) / 1000) * 1.35 : 0);
  const tooFar = place && hotel ? km(place) > hotel.maxDeliveryKm : false;
  const saveNeeded = !!user || needFullAddress;

  function choose(a: Address) {
    setSpot({ lat: a.lat, lng: a.lng, label: `${a.label} · ${a.house}, ${a.area}`, addressId: a.id });
    onClose();
  }

  async function confirm() {
    if (!place) return;
    if (!saveNeeded) { setSpot({ lat: place.lat, lng: place.lng, label: place.label }); onClose(); return; }
    setBusy(true); setErr(null);
    try {
      const area = [place.line1, place.area, place.city].filter(Boolean).join(", ") || place.label;
      const a = await api<Address>("/addresses", { body: { label, house: house.trim(), area, landmark: landmark.trim() || null, lat: place.lat, lng: place.lng } });
      choose(a);
    } catch (e) { setErr(e instanceof ApiError ? e.message : "Couldn't save the address"); }
    finally { setBusy(false); }
  }

  return (
    <div className="fixed inset-0 z-[2000] flex items-end justify-center bg-ink/50 sm:items-center" onClick={(e) => e.target === e.currentTarget && onClose()} role="dialog" aria-modal="true" aria-label="Delivery location">
      <div className="max-h-[92vh] w-full max-w-md animate-rise overflow-y-auto rounded-t-3xl bg-white p-5 pb-[max(20px,env(safe-area-inset-bottom))] sm:rounded-3xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-extrabold">{adding ? "Set delivery location" : "Choose a delivery address"}</h2>
          <button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full bg-paper text-lg" aria-label="Close">✕</button>
        </div>

        {!adding && (
          <div className="grid gap-2">
            {list?.map((a) => {
              const far = hotel ? km(a) > hotel.maxDeliveryKm : false;
              return (
                <button key={a.id} onClick={() => !far && choose(a)} disabled={far}
                  className={cx("rounded-2xl border p-3.5 text-left", spot?.addressId === a.id ? "border-deep bg-tint" : "border-line", far && "opacity-50")}>
                  <p className="text-[14px] font-bold">{a.label === "Home" ? "🏠" : a.label === "Work" ? "💼" : "📍"} {a.label}</p>
                  <p className="muted mt-0.5">{a.house}, {a.area}{a.landmark ? ` · near ${a.landmark}` : ""}</p>
                  {far && <p className="mt-1 text-[12px] font-semibold text-coral-ink">Too far · we deliver up to {hotel?.maxDeliveryKm} km</p>}
                </button>
              );
            })}
            <button onClick={() => setAdding(true)} className="rounded-2xl border border-dashed border-deep p-3.5 text-left text-[14px] font-bold text-deep">+ Add a new address</button>
          </div>
        )}

        {adding && (
          <>
            <MapPicker initial={spot ?? (hotel ? { lat: hotel.lat, lng: hotel.lng } : null)} onChange={setPlace} autoLocate={!spot} height="h-64" />
            {tooFar && <p className="mt-2 rounded-xl bg-coral/10 px-3 py-2 text-[13px] font-semibold text-coral-ink">This spot is {km(place!).toFixed(1)} km away. {hotel?.name} delivers up to {hotel?.maxDeliveryKm} km.</p>}
            {saveNeeded && (
              <>
                <label className="label" htmlFor="house">House / flat / floor *</label>
                <input id="house" className="input" value={house} onChange={(e) => setHouse(e.target.value)} placeholder="e.g. 12, 2nd floor, Lakshmi Apartments" maxLength={120} />
                <label className="label" htmlFor="landmark">Landmark (helps the delivery boy)</label>
                <input id="landmark" className="input" value={landmark} onChange={(e) => setLandmark(e.target.value)} placeholder="e.g. Opposite SBI ATM" maxLength={80} />
                <div className="mt-3 flex gap-2">
                  {["Home", "Work", "Other"].map((l) => <button key={l} type="button" onClick={() => setLabel(l)} className={cx("chip", label === l && "chip-on")}>{l}</button>)}
                </div>
              </>
            )}
            {err && <p className="mt-3 text-[13px] font-semibold text-coral-ink">{err}</p>}
            <button className="btn mt-4" disabled={!place || tooFar || busy || (saveNeeded && house.trim().length < 1)} onClick={confirm}>
              {busy ? "Saving…" : saveNeeded ? "Save address & continue" : "Confirm location"}
            </button>
            {!!list?.length && <button className="mt-3 w-full text-sm font-semibold text-deep" onClick={() => setAdding(false)}>← Saved addresses</button>}
          </>
        )}
      </div>
    </div>
  );
}
