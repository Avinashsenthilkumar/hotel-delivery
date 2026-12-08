import * as Location from "expo-location";
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Keyboard, Pressable, TextInput, View } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import { Icon } from "./Icon";
import { mapHtml } from "./mapHtml";
import { T, s as ui } from "./UI";
import { useHotel } from "../lib/hotel";
import { reverseGeocode, searchPlaces, type Place } from "../lib/geo";
import { C, shadow } from "../lib/theme";

export interface MapPickerHandle { locate: () => void }

/**
 * Pick the exact door on a real map: the pin stays in the centre and the map moves under it
 * (easier than dragging a tiny pin). Search box, "Use current location", reverse geocoding.
 */
export const MapPicker = forwardRef<MapPickerHandle, { initial?: { lat: number; lng: number } | null; onChange: (p: Place | null) => void; autoLocate?: boolean; height?: number; onInteract?: (active: boolean) => void }>(
  function MapPicker({ initial, onChange, autoLocate, height = 260, onInteract }, handle) {
    const { brand } = useHotel();
    const ref = useRef<WebView>(null);
    const [ready, setReady] = useState(false);
    const [moving, setMoving] = useState(false);
    const [place, setPlace] = useState<Place | null>(null);
    const [q, setQ] = useState("");
    const [results, setResults] = useState<Place[]>([]);
    const [err, setErr] = useState<string | null>(null);
    const [locating, setLocating] = useState(false);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const cb = useRef(onChange);
    cb.current = onChange;
    const start = initial ?? { lat: 10.787, lng: 79.1378 };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const html = useMemo(() => mapHtml({ lat: start.lat, lng: start.lng, zoom: initial ? 17 : 14, picker: true, brand }), []);

    const goTo = (lat: number, lng: number) => ref.current?.injectJavaScript(`window.goTo(${lat},${lng},17); true;`);

    async function locate() {
      setErr(null); setLocating(true);
      try {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (perm.status !== "granted") throw new Error("Location permission was denied. Allow it in phone settings, or move the map to your door.");
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
        goTo(pos.coords.latitude, pos.coords.longitude);
      } catch (e) {
        setErr(e instanceof Error ? e.message : "Couldn't get your location. Move the map to your door instead.");
      } finally { setLocating(false); }
    }
    useImperativeHandle(handle, () => ({ locate }));
    useEffect(() => { if (ready && autoLocate) locate(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [ready]);

    useEffect(() => {
      if (q.trim().length < 3) { setResults([]); return; }
      const t = setTimeout(() => searchPlaces(q).then(setResults), 600);
      return () => clearTimeout(t);
    }, [q]);

    function onMessage(e: WebViewMessageEvent) {
      let m: { type: string; lat?: number; lng?: number };
      try { m = JSON.parse(e.nativeEvent.data); } catch { return; }
      if (m.type === "ready") setReady(true);
      if (m.type === "moving") { setMoving(true); }
      if (m.type === "center" && m.lat != null && m.lng != null) {
        setMoving(false);
        const quick: Place = { lat: m.lat, lng: m.lng, label: "Finding address…" };
        setPlace(quick); cb.current(quick);
        if (timer.current) clearTimeout(timer.current);
        const { lat, lng } = m;
        timer.current = setTimeout(async () => { const p = await reverseGeocode(lat, lng); setPlace(p); cb.current(p); }, 700); // public geocoder: 1 request / second
      }
    }

    return (
      <View>
        <View style={{ zIndex: 2 }}>
          <View style={[ui.input, { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 0, borderRadius: 999 }]}>
            <Icon name="search" size={18} color={C.mute} />
            <TextInput value={q} onChangeText={setQ} placeholder="Search area, street, landmark" placeholderTextColor={C.mute} style={[ui.input, { flex: 1, borderWidth: 0, paddingHorizontal: 0, backgroundColor: "transparent" }]} returnKeyType="search" />
          </View>
          {!!results.length && (
            <View style={[{ position: "absolute", top: 54, left: 0, right: 0, backgroundColor: C.white, borderRadius: 18, paddingVertical: 4 }, shadow(8, 24, 0.15)]}>
              {results.map((r) => (
                <Pressable key={`${r.lat},${r.lng}`} onPress={() => { goTo(r.lat, r.lng); setResults([]); setQ(""); Keyboard.dismiss(); }} style={{ paddingHorizontal: 16, paddingVertical: 11 }}>
                  <T w={600} size={14} numberOfLines={2}>{r.label}</T>
                </Pressable>
              ))}
            </View>
          )}
        </View>

        <View style={{ height, borderRadius: 22, overflow: "hidden", marginTop: 10, backgroundColor: "#EFEBE4" }}
          onTouchStart={() => onInteract?.(true)} onTouchEnd={() => onInteract?.(false)} onTouchCancel={() => onInteract?.(false)}>
          <WebView ref={ref} source={{ html, baseUrl: "https://hotel-app.local/" }} originWhitelist={["*"]} onMessage={onMessage} javaScriptEnabled domStorageEnabled style={{ flex: 1 }} nestedScrollEnabled />
          {/* centre pin */}
          <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center" }}>
            <View style={{ alignItems: "center", marginTop: -46, transform: [{ translateY: moving ? -8 : 0 }] }}>
              <View style={{ backgroundColor: C.black, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, marginBottom: 4 }}><T w={700} size={11.5} color={C.white}>Deliver here</T></View>
              <Icon name="pin" size={40} color={brand} fill={brand} stroke={1.2} />
            </View>
          </View>
          <Pressable onPress={locate} style={[{ position: "absolute", right: 10, bottom: 10, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: C.white, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 9 }, shadow(3, 10, 0.18)]}>
            {locating ? <ActivityIndicator size="small" color={brand} /> : <Icon name="pin" size={16} color={brand} />}
            <T w={700} size={13} color={brand}>Use current location</T>
          </Pressable>
          {!ready && <View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center" }}><ActivityIndicator color={brand} /></View>}
        </View>
        {place && <T w={600} size={13.5} color={C.ink2} style={{ marginTop: 10 }} numberOfLines={2}>📍 {place.label}</T>}
        {err && <T w={600} size={13} color={C.coralInk} style={{ marginTop: 6 }}>{err}</T>}
      </View>
    );
  },
);
