"use client";
/**
 * Real street map (Leaflet). Tiles, routing and geocoding are configured in lib/geo.ts.
 *
 * - The delivery boy's marker glides between GPS fixes and rotates to the direction of travel.
 * - Optional accuracy ring shows how precise his GPS fix is.
 * - `follow` keeps one marker centred; dragging the map pauses following and shows a Recenter button.
 * - `lines` draws road routes, delivery boy trails, etc.
 */
import { useEffect, useRef, useState } from "react";
import type * as L from "leaflet";
import { TILE_ATTRIBUTION, TILE_URL, type LL } from "@/lib/geo";

export interface MapPoint {
  id: string;
  lat: number;
  lng: number;
  kind: "hotel" | "home" | "boy" | "boy-idle" | "boy-off" | "me" | "person";
  /** For kind "person": initials shown in an avatar pin (admin map of delivery boys). */
  initials?: string;
  /** For kind "person": ring colour (status). */
  tone?: string;
  label?: string;
  heading?: number | null;
  accuracy?: number | null;
  onClick?: () => void;
}
export interface MapLine { id: string; points: LL[]; kind: "route" | "done" | "trail" | "zone" }

interface Props {
  points: MapPoint[];
  lines?: MapLine[];
  /** @deprecated use lines */
  route?: LL[];
  follow?: string | null;
  fitKey?: string;
  className?: string;
  overlay?: React.ReactNode;
}

const STYLE: Record<MapLine["kind"], L.PolylineOptions> = {
  route: { color: "#1E1B18", weight: 5, opacity: 0.8, lineCap: "round", lineJoin: "round" },
  done: { color: "#9A928A", weight: 4, opacity: 0.45, dashArray: "4 8" },
  trail: { color: "#F26B1D", weight: 3, opacity: 0.75 },
  zone: { color: "#F26B1D", weight: 2, opacity: 0.6, fillOpacity: 0.05, dashArray: "6 6" },
};

function iconHtml(p: MapPoint) {
  if (p.kind === "hotel") return `<div class="vg-pin vg-hotel">🍽️</div>`;
  if (p.kind === "home") return `<div class="vg-pin vg-home">🏠</div>`;
  if (p.kind === "me") return `<div class="vg-me"></div>`;
  if (p.kind === "person") return `<div class="vg-person" style="--tone:${p.tone ?? "#F4511E"}"><span>${(p.initials ?? "?").replace(/[<>&"]/g, "")}</span></div>`;
  const cls = p.kind === "boy-idle" ? "vg-rider-idle" : p.kind === "boy-off" ? "vg-rider-off" : "";
  return `<div class="vg-rider ${cls}"><span class="vg-arrow"${p.heading == null ? ' style="display:none"' : ""}></span><span class="vg-scooter">🛵</span></div>`;
}

export function LiveMap({ points, lines, route, follow, fitKey, className, overlay }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const lib = useRef<typeof L | null>(null);
  const markers = useRef(new Map<string, { m: L.Marker; kind: string; anim?: number; ring?: L.Circle }>());
  const polys = useRef(new Map<string, L.Polyline<any, any>>());
  const fitted = useRef<string | undefined>();
  const userMoved = useRef(false);
  const [ready, setReady] = useState(false);
  const [detached, setDetached] = useState(false);

  useEffect(() => {
    let dead = false;
    import("leaflet").then((Lm) => {
      if (dead || !el.current || map.current) return;
      lib.current = Lm;
      const m = Lm.map(el.current, { zoomControl: false, attributionControl: true, zoomSnap: 0.5 }).setView([10.78, 79.13], 14);
      Lm.tileLayer(TILE_URL, { maxZoom: 19, attribution: TILE_ATTRIBUTION, detectRetina: true }).addTo(m);
      Lm.control.zoom({ position: "bottomright" }).addTo(m);
      m.on("dragstart", () => { userMoved.current = true; setDetached(true); });
      map.current = m;
      setReady(true);
    });
    return () => {
      dead = true;
      map.current?.remove();
      map.current = null;
      markers.current.clear();
      polys.current.clear();
    };
  }, []);

  useEffect(() => {
    const Lm = lib.current, m = map.current;
    if (!Lm || !m) return;

    // ---- markers
    const seen = new Set<string>();
    for (const p of points) {
      seen.add(p.id);
      let rec = markers.current.get(p.id);
      if (!rec || rec.kind !== p.kind) {
        rec?.m.remove(); rec?.ring?.remove();
        const size: [number, number] = p.kind === "me" ? [18, 18] : p.kind === "person" ? [44, 54] : [40, 40];
        const anchor: [number, number] = p.kind === "person" ? [22, 54] : [size[0] / 2, size[1] / 2];
        const mk = Lm.marker([p.lat, p.lng], {
          icon: Lm.divIcon({ html: iconHtml(p), className: "", iconSize: size, iconAnchor: anchor }),
          zIndexOffset: p.kind.startsWith("boy") || p.kind === "me" || p.kind === "person" ? 1000 : 0,
          keyboard: false,
        }).addTo(m);
        if (p.label) mk.bindTooltip(p.label, { direction: "top", offset: [0, -18] });
        if (p.onClick) mk.on("click", p.onClick);
        rec = { m: mk, kind: p.kind };
        markers.current.set(p.id, rec);
      } else {
        glide(rec, p.lat, p.lng);
        if (p.label) rec.m.setTooltipContent(p.label);
      }
      // heading arrow
      const arrow = rec.m.getElement()?.querySelector<HTMLElement>(".vg-arrow");
      if (arrow) {
        arrow.style.display = p.heading == null ? "none" : "";
        if (p.heading != null) arrow.style.transform = `rotate(${p.heading}deg)`;
      }
      // accuracy ring
      if (p.accuracy && p.accuracy > 15) {
        if (!rec.ring) rec.ring = Lm.circle([p.lat, p.lng], { radius: p.accuracy, color: "#F26B1D", weight: 1, opacity: 0.4, fillOpacity: 0.08 }).addTo(m);
        else rec.ring.setLatLng([p.lat, p.lng]).setRadius(p.accuracy);
      } else if (rec.ring) { rec.ring.remove(); rec.ring = undefined; }
    }
    for (const [id, v] of markers.current) {
      if (!seen.has(id)) { v.m.remove(); v.ring?.remove(); markers.current.delete(id); }
    }

    // ---- lines
    const all: MapLine[] = [...(lines ?? []), ...(route && route.length > 1 ? [{ id: "__route", points: route, kind: "route" as const }] : [])];
    const lineIds = new Set<string>();
    for (const ln of all) {
      if (ln.points.length < 2) continue;
      lineIds.add(ln.id);
      const ex = polys.current.get(ln.id);
      if (ex) ex.setLatLngs(ln.points);
      else polys.current.set(ln.id, (ln.kind === "zone" ? Lm.polygon(ln.points, STYLE.zone) : Lm.polyline(ln.points, STYLE[ln.kind])).addTo(m));
    }
    for (const [id, pl] of polys.current) if (!lineIds.has(id)) { pl.remove(); polys.current.delete(id); }

    // ---- camera
    const key = fitKey ?? "x";
    if (points.length && fitted.current !== key) {
      fitted.current = key;
      userMoved.current = false;
      setDetached(false);
      const pts: LL[] = [...points.map((p) => [p.lat, p.lng] as LL), ...all.flatMap((l) => (l.kind === "zone" ? l.points : []))];
      if (pts.length === 1) m.setView(pts[0], 16);
      else m.fitBounds(Lm.latLngBounds(pts).pad(0.25), { maxZoom: 17 });
    } else if (follow && !userMoved.current) {
      const f = points.find((p) => p.id === follow);
      if (f) m.panTo([f.lat, f.lng], { animate: true, duration: 1 });
    }
  });

  function glide(rec: { m: L.Marker; anim?: number; ring?: L.Circle }, lat: number, lng: number) {
    const from = rec.m.getLatLng();
    if (Math.abs(from.lat - lat) < 1e-7 && Math.abs(from.lng - lng) < 1e-7) return;
    if (rec.anim) cancelAnimationFrame(rec.anim);
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now(), dur = reduce ? 1 : 1400;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / dur);
      const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2; // ease in-out
      const ll: LL = [from.lat + (lat - from.lat) * e, from.lng + (lng - from.lng) * e];
      rec.m.setLatLng(ll);
      rec.ring?.setLatLng(ll);
      if (k < 1) rec.anim = requestAnimationFrame(step);
    };
    rec.anim = requestAnimationFrame(step);
  }

  function recenter() {
    const Lm = lib.current, m = map.current;
    if (!Lm || !m) return;
    userMoved.current = false;
    setDetached(false);
    const f = follow ? points.find((p) => p.id === follow) : null;
    if (f) m.setView([f.lat, f.lng], Math.max(m.getZoom(), 16));
    else if (points.length) m.fitBounds(Lm.latLngBounds(points.map((p) => [p.lat, p.lng] as LL)).pad(0.25), { maxZoom: 17 });
  }

  return (
    <div className={`relative overflow-hidden ${className ?? "h-64 w-full rounded-2xl border border-line"}`}>
      <div ref={el} className="absolute inset-0" />
      {!ready && <div className="absolute inset-0 animate-pulse bg-tint" />}
      {overlay && <div className="pointer-events-none absolute inset-x-0 top-0 z-[500] p-3">{overlay}</div>}
      {detached && (
        <button onClick={recenter} className="absolute bottom-3 left-3 z-[500] rounded-full bg-white px-3.5 py-2 text-[13px] font-bold text-ink shadow-card">
          ◎ Recenter
        </button>
      )}
    </div>
  );
}
