import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, View, type StyleProp, type ViewStyle } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import { mapHtml } from "./mapHtml";
import { T } from "./UI";
import { useHotel } from "../lib/hotel";
import { C } from "../lib/theme";
import type { LL } from "../lib/geo";

export interface MapPoint { id: string; lat: number; lng: number; kind: "hotel" | "home" | "boy"; heading?: number | null; label?: string | null }

/** Read-only map with markers and an optional road line; `fitKey` change → zoom to fit, `follow` → keep a marker centred. */
export function LiveMap({ points, line, follow, fitKey, style, onInteract }: { points: MapPoint[]; line?: LL[] | null; follow?: string | null; fitKey: string; style?: StyleProp<ViewStyle>; onInteract?: (active: boolean) => void }) {
  const { brand, hotel } = useHotel();
  const ref = useRef<WebView>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const first = points[0] ?? (hotel ? { lat: hotel.lat, lng: hotel.lng } : { lat: 10.787, lng: 79.1378 });
  // Built once: the page keeps its own state; later changes go through window.update().
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const html = useMemo(() => mapHtml({ lat: first.lat, lng: first.lng, zoom: 15, brand }), [brand]);

  useEffect(() => {
    if (!ready) return;
    const state = { points, line: line ?? null, follow: follow ?? null, fitKey };
    ref.current?.injectJavaScript(`window.update && window.update(${JSON.stringify(state)}); true;`);
  }, [ready, points, line, follow, fitKey]);

  function onMessage(e: WebViewMessageEvent) {
    try {
      const m = JSON.parse(e.nativeEvent.data) as { type: string };
      if (m.type === "ready") setReady(true);
      if (m.type === "error") setFailed(true);
    } catch { /* ignore */ }
  }

  return (
    <View style={[{ overflow: "hidden", backgroundColor: "#EFEBE4" }, style]} onTouchStart={() => onInteract?.(true)} onTouchEnd={() => onInteract?.(false)} onTouchCancel={() => onInteract?.(false)}>
      <WebView ref={ref} source={{ html, baseUrl: "https://hotel-app.local/" }} originWhitelist={["*"]} onMessage={onMessage}
        javaScriptEnabled domStorageEnabled scrollEnabled={false} style={{ flex: 1, backgroundColor: "transparent" }}
        setSupportMultipleWindows={false} onError={() => setFailed(true)} />
      {!ready && !failed && <View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center" }}><ActivityIndicator color={brand} /></View>}
      {failed && <View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center", padding: 16 }}><T w={600} color={C.mute} style={{ textAlign: "center" }}>Map couldn't load — check your internet.</T></View>}
    </View>
  );
}
