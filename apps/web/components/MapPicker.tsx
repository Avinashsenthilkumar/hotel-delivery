"use client";
/**
 * Pick an exact location on a real map: the pin stays in the centre and the map moves under it
 * (the pattern delivery apps use, because it's easier than dragging a tiny pin with a thumb).
 * Search box, "Use current location", and reverse geocoding to fill the address.
 */
import { useEffect, useRef, useState } from "react";
import type * as L from "leaflet";
import { currentPosition, reverseGeocode, searchPlaces, TILE_ATTRIBUTION, TILE_URL, type Place } from "@/lib/geo";

interface Props {
  initial?: { lat: number; lng: number } | null;
  onChange: (p: Place) => void;
  /** Optional circle to show a delivery radius (km) around the pin, e.g. when placing the hotel. */
  radiusKm?: number;
  height?: string;
  autoLocate?: boolean;
  /** Text on the pin, e.g. "Deliver here" or "Hotel is here". */
  pinLabel?: string;
}

export function MapPicker({ initial, onChange, radiusKm, height = "h-72", autoLocate, pinLabel = "Deliver here" }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const circle = useRef<L.Circle | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const [place, setPlace] = useState<Place | null>(null);
  const [moving, setMoving] = useState(false);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Place[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const cb = useRef(onChange);
  cb.current = onChange;

  useEffect(() => {
    let dead = false;
    import("leaflet").then((Lm) => {
      if (dead || !el.current || map.current) return;
      const start: [number, number] = initial ? [initial.lat, initial.lng] : [10.787, 79.1378];
      const m = Lm.map(el.current, { zoomControl: false, attributionControl: true }).setView(start, initial ? 17 : 14);
      Lm.tileLayer(TILE_URL, { maxZoom: 19, attribution: TILE_ATTRIBUTION, detectRetina: true }).addTo(m);
      Lm.control.zoom({ position: "bottomright" }).addTo(m);
      m.on("movestart", () => setMoving(true));
      m.on("move", () => circle.current?.setLatLng(m.getCenter()));
      m.on("moveend", () => {
        setMoving(false);
        const c = m.getCenter();
        clearTimeout(timer.current);
        const quick: Place = { lat: c.lat, lng: c.lng, label: "Finding address…" };
        setPlace(quick);
        cb.current(quick);
        timer.current = setTimeout(async () => {
          const p = await reverseGeocode(c.lat, c.lng);
          setPlace(p);
          cb.current(p);
        }, 700); // public geocoder allows 1 request/second
      });
      map.current = m;
      if (radiusKm) circle.current = Lm.circle(start, { radius: radiusKm * 1000, color: "#F26B1D", weight: 2, opacity: 0.6, fillOpacity: 0.06, dashArray: "6 6" }).addTo(m);
      m.fire("moveend");
      if (autoLocate && !initial) locate();
    });
    return () => { dead = true; clearTimeout(timer.current); map.current?.remove(); map.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { if (circle.current && radiusKm) circle.current.setRadius(radiusKm * 1000); }, [radiusKm]);

  useEffect(() => {
    const t = setTimeout(async () => setResults(q.trim().length >= 3 ? await searchPlaces(q) : []), 500);
    return () => clearTimeout(t);
  }, [q]);

  async function locate() {
    setErr(null); setLocating(true);
    try {
      const pos = await currentPosition();
      map.current?.setView([pos.coords.latitude, pos.coords.longitude], 18);
    } catch (e) {
      setErr((e as Error).message);
    } finally { setLocating(false); }
  }

  return (
    <div>
      <div className="relative">
        <input className="input pr-10" placeholder="Search area, street or landmark" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search location" />
        {!!results.length && (
          <ul className="absolute inset-x-0 top-full z-[600] mt-1 max-h-64 overflow-auto rounded-xl border border-line bg-white shadow-card">
            {results.map((r) => (
              <li key={`${r.lat},${r.lng}`}>
                <button className="w-full px-3 py-2.5 text-left text-[13px] hover:bg-tint" onClick={() => { map.current?.setView([r.lat, r.lng], 17); setResults([]); setQ(""); }}>
                  📍 {r.label}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className={`relative mt-2 overflow-hidden rounded-2xl border border-line ${height}`}>
        <div ref={el} className="absolute inset-0" />
        {/* Fixed centre pin */}
        <div className="pointer-events-none absolute left-1/2 top-1/2 z-[500] -translate-x-1/2 -translate-y-full">
          <div className={`flex flex-col items-center transition-transform duration-150 ${moving ? "-translate-y-2" : ""}`}>
            <span className="rounded-full bg-ink px-2.5 py-1 text-[11px] font-bold text-white shadow-card">{moving ? "Release to set" : pinLabel}</span>
            <span className="text-3xl leading-none drop-shadow">📍</span>
          </div>
          <span className={`mx-auto mt-0.5 block h-1.5 w-3 rounded-full bg-black/25 transition-transform ${moving ? "scale-150" : ""}`} />
        </div>
        <button onClick={locate} disabled={locating} className="absolute bottom-3 left-3 z-[500] rounded-full bg-white px-3.5 py-2 text-[13px] font-bold text-deep shadow-card">
          {locating ? "Locating…" : "◎ Use current location"}
        </button>
      </div>
      <p className="mt-2 text-[13px]"><b>{place?.label ?? "Move the map to place the pin"}</b></p>
      {err && <p className="mt-1 text-[13px] font-semibold text-coral-ink">{err}</p>}
    </div>
  );
}
