"use client";
import { useEffect, useRef, useState } from "react";
import { offRouteMetres, roadRoute, type LL, type RoadRoute } from "./geo";

/**
 * Keeps a road route from the delivery boy to the destination(s).
 * Re-routes only when the leg changes or he strays > 60 m from the line,
 * so a moving bike doesn't hammer the routing server.
 */
export function useRoadRoute(from: LL | null, stops: LL[], legKey: string): RoadRoute | null {
  const [route, setRoute] = useState<RoadRoute | null>(null);
  const lastKey = useRef<string>("");
  const busy = useRef(false);

  useEffect(() => {
    if (!from || !stops.length) { setRoute(null); return; }
    const stray = route ? offRouteMetres(from, route.line) > 60 : true;
    if (legKey === lastKey.current && !stray) return;
    if (busy.current) return;
    busy.current = true;
    lastKey.current = legKey;
    roadRoute([from, ...stops]).then(setRoute).finally(() => { busy.current = false; });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from?.[0], from?.[1], legKey, stops.map((s) => s.join(",")).join("|")]);

  // Trim the part already travelled: start the drawn line at the closest point to him.
  if (route && from && !route.straight) {
    let best = 0, bestD = Infinity;
    for (let i = 0; i < route.line.length; i++) {
      const d = Math.abs(route.line[i][0] - from[0]) + Math.abs(route.line[i][1] - from[1]);
      if (d < bestD) { bestD = d; best = i; }
    }
    return { ...route, line: [from, ...route.line.slice(best + 1)] };
  }
  return route;
}
