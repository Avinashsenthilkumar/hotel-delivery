/**
 * Delivery app (native, Android/iOS) for the hotel's own delivery boys.
 * Same API as the web delivery app (/delivery); the difference is background GPS (src/locationTask.ts),
 * which keeps tracking alive with the screen off and the phone in his pocket.
 */
import { useCallback, useEffect, useState } from "react";
import { Alert, Linking, Pressable, RefreshControl, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import * as SecureStore from "expo-secure-store";
import { API_URL, startTracking, stopTracking } from "./src/locationTask";

const C = { brand: "#E23744", night: "#171513", paper: "#FBF8F3", ink: "#1E1B18", mute: "#6B635C", line: "#ECE5DC", ok: "#0F8A4B", gold: "#8A5A00" };
const rupee = (p: number) => `₹${(p / 100).toFixed(p % 100 ? 2 : 0)}`;
const maps = (lat: number, lng: number) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=two-wheeler`;

async function api<T = any>(path: string, body?: unknown, method?: string, retry = true): Promise<T> {
  const t = await SecureStore.getItemAsync("accessToken");
  const r = await fetch(`${API_URL}/v1${path}`, {
    method: method ?? (body ? "POST" : "GET"),
    headers: { "Content-Type": "application/json", ...(t ? { Authorization: `Bearer ${t}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (r.status === 401 && retry) {
    const rt = await SecureStore.getItemAsync("refreshToken");
    const rr = rt ? await fetch(`${API_URL}/v1/auth/refresh`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refreshToken: rt }) }) : null;
    if (rr?.ok) {
      const j = await rr.json();
      await SecureStore.setItemAsync("accessToken", j.accessToken);
      await SecureStore.setItemAsync("refreshToken", j.refreshToken);
      return api<T>(path, body, method, false);
    }
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error?.message ?? "Request failed");
  return j;
}

export default function App() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  useEffect(() => { SecureStore.getItemAsync("accessToken").then((t) => setAuthed(!!t)); }, []);
  if (authed === null) return null;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.paper }}>
      <StatusBar style="light" backgroundColor={C.night} />
      {authed ? <Home onLogout={() => setAuthed(false)} /> : <Login onDone={() => setAuthed(true)} />}
    </SafeAreaView>
  );
}

function Login({ onDone }: { onDone: () => void }) {
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  async function go() {
    try {
      if (!sent) {
        const r = await api<{ devOtp?: string }>("/auth/otp/send", { phone });
        setSent(true);
        if (r.devOtp) setCode(r.devOtp);
        return;
      }
      const t = await api<{ accessToken: string; refreshToken: string; user: { role: string } }>("/auth/otp/verify", { phone, code });
      if (t.user.role !== "DELIVERY") return Alert.alert("Not a delivery account", "Ask the owner to add your number in Admin → Delivery boys.");
      await SecureStore.setItemAsync("accessToken", t.accessToken);
      await SecureStore.setItemAsync("refreshToken", t.refreshToken);
      onDone();
    } catch (e) { Alert.alert("Login failed", (e as Error).message); }
  }
  return (
    <View style={{ padding: 24, marginTop: 60 }}>
      <Text style={{ fontSize: 32, fontWeight: "900", color: C.brand, letterSpacing: -1 }}>Delivery login</Text>
      <Text style={s.label}>Mobile number</Text>
      <TextInput style={s.input} keyboardType="number-pad" maxLength={10} value={phone} onChangeText={(v) => { setPhone(v.replace(/\D/g, "")); setSent(false); }} />
      {sent && (<><Text style={s.label}>OTP</Text><TextInput style={s.input} keyboardType="number-pad" maxLength={6} value={code} onChangeText={setCode} /></>)}
      <Pressable style={s.btn} onPress={go}><Text style={s.btnText}>{sent ? "Verify" : "Send OTP"}</Text></Pressable>
    </View>
  );
}

function Home({ onLogout }: { onLogout: () => void }) {
  const [me, setMe] = useState<any>(null);
  const [orders, setOrders] = useState<any[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [m, o] = await Promise.all([api("/delivery/me"), api<any[]>("/delivery/orders")]);
      setMe(m); setOrders(o);
    } catch (e) { Alert.alert("Couldn't load", (e as Error).message); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 15_000); return () => clearInterval(t); }, [load]);
  useEffect(() => { if (me?.isOnline) startTracking(); }, [me?.isOnline]);

  async function act(fn: () => Promise<unknown>, ok?: string) {
    setBusy(true);
    try { await fn(); if (ok) Alert.alert(ok); await load(); } catch (e) { Alert.alert("Couldn't do that", (e as Error).message); }
    finally { setBusy(false); }
  }
  async function toggleDuty() {
    if (!me.isOnline) {
      const ok = await startTracking();
      if (!ok) return Alert.alert("Location needed", "Allow location \"All the time\" so the hotel and customers can track deliveries.");
    } else await stopTracking();
    await act(() => api("/delivery/online", { online: !me.isOnline }));
  }

  if (!me) return <ScrollView refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}><Text style={{ padding: 24, color: C.mute }}>Loading…</Text></ScrollView>;
  const active = orders.find((o) => o.id === sel) ?? orders.find((o) => o.status === "OUT_FOR_DELIVERY") ?? orders.find((o) => o.status === "READY") ?? orders[0];
  const onRoad = active?.status === "OUT_FOR_DELIVERY";

  return (
    <ScrollView refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />} contentContainerStyle={{ paddingBottom: 40 }}>
      <View style={{ backgroundColor: C.night, padding: 16, paddingTop: 20 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <View>
            <Text style={{ color: "#fff", fontSize: 18, fontWeight: "800" }}>{me.name}</Text>
            <Text style={{ color: "#ffffff99", fontSize: 12 }}>{me.vehicleNo ?? "—"} · {me.hotel.name}</Text>
          </View>
          <Pressable onPress={toggleDuty} disabled={busy} style={{ backgroundColor: me.isOnline ? C.ok : "#fff", borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10 }}>
            <Text style={{ fontWeight: "800", color: me.isOnline ? "#fff" : C.ink }}>{me.isOnline ? "● On duty" : "Start duty"}</Text>
          </Pressable>
        </View>
        <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
          {[[me.today.trips, "Trips today"], [rupee(me.today.earnings), "Earned"], [rupee(me.cashToHandOver), "Cash to hand over"]].map(([v, l]) => (
            <View key={String(l)} style={{ flex: 1, backgroundColor: "#ffffff1a", borderRadius: 14, padding: 8, alignItems: "center" }}>
              <Text style={{ color: "#fff", fontWeight: "800", fontSize: 16 }}>{v}</Text><Text style={{ color: "#ffffff99", fontSize: 11 }}>{l}</Text>
            </View>
          ))}
        </View>
      </View>

      {orders.length > 1 && (
        <ScrollView horizontal style={{ paddingHorizontal: 12, marginTop: 12 }} showsHorizontalScrollIndicator={false}>
          {orders.map((o) => (
            <Pressable key={o.id} onPress={() => { setSel(o.id); setOtp(""); }} style={[s.chip, active?.id === o.id && { backgroundColor: C.ink }]}>
              <Text style={{ fontWeight: "700", color: active?.id === o.id ? "#fff" : C.ink }}>#{o.number.slice(-4)}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}

      {active ? (
        <View style={s.card}>
          <Text style={{ fontSize: 18, fontWeight: "900" }}>#{active.number.slice(-4)} · {active.status === "PREPARING" ? "Cooking" : active.status === "READY" ? "Ready — pick up" : "On the way"}</Text>
          <Text style={[s.mute, { marginTop: 8, fontWeight: "700" }]}>{onRoad ? "DELIVER TO" : "PICK UP FROM"}</Text>
          <Text style={{ fontWeight: "700", fontSize: 15 }}>{onRoad ? active.customerName ?? "Customer" : me.hotel.name}</Text>
          <Text>{onRoad ? active.addressText : me.hotel.address}</Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Pressable style={[s.btn, s.ghost, { flex: 1 }]} onPress={() => Linking.openURL(onRoad ? maps(active.lat, active.lng) : maps(me.hotel.lat, me.hotel.lng))}><Text style={[s.btnText, { color: C.ink }]}>🧭 Navigate</Text></Pressable>
            <Pressable style={[s.btn, s.ghost, { flex: 1 }]} onPress={() => Linking.openURL(`tel:+91${onRoad ? active.customerPhone : me.hotel.phone ?? ""}`)}><Text style={[s.btnText, { color: C.ink }]}>📞 {onRoad ? "Customer" : "Hotel"}</Text></Pressable>
          </View>
          <View style={{ marginTop: 10 }}>{active.items.map((i: any) => <Text key={i.id}><Text style={{ fontWeight: "800" }}>{i.qty}×</Text> {i.name}</Text>)}</View>
          {!!active.instructions && <Text style={{ marginTop: 8, backgroundColor: "#F0A50026", padding: 8, borderRadius: 10, fontWeight: "600" }}>📝 {active.instructions}</Text>}
          <Text style={{ marginTop: 10, fontWeight: "900", fontSize: 15, color: active.paymentMethod === "COD" ? C.brand : C.ok }}>
            {active.paymentMethod === "COD" ? `💵 Collect ${rupee(active.total)}` : "✓ Paid online — collect nothing"}
          </Text>

          {active.status === "PREPARING" && <View style={[s.btn, { opacity: 0.4 }]}><Text style={s.btnText}>Waiting for the kitchen</Text></View>}
          {active.status === "READY" && (
            <Pressable style={s.btn} disabled={busy} onPress={() => act(() => api(`/delivery/orders/${active.id}/pickup`, {}), "Picked up — ride safe!")}><Text style={s.btnText}>I've picked up the food</Text></Pressable>
          )}
          {onRoad && (
            <>
              <Pressable style={[s.btn, s.ghost]} disabled={busy} onPress={() => act(() => api(`/delivery/orders/${active.id}/arrived`, {}), "Customer told you've arrived")}><Text style={[s.btnText, { color: C.ink }]}>📍 I've arrived</Text></Pressable>
              <Text style={s.label}>Customer’s 4-digit OTP</Text>
              <TextInput style={[s.input, { textAlign: "center", fontSize: 22, letterSpacing: 10 }]} keyboardType="number-pad" maxLength={4} value={otp} onChangeText={(v) => setOtp(v.replace(/\D/g, ""))} />
              <Pressable style={[s.btn, { backgroundColor: C.brand }, otp.length !== 4 && { opacity: 0.4 }]} disabled={busy || otp.length !== 4}
                onPress={() => act(() => api(`/delivery/orders/${active.id}/deliver`, { otp }).then(() => { setOtp(""); setSel(null); }), "Delivered! 🎉")}>
                <Text style={s.btnText}>Complete delivery</Text>
              </Pressable>
            </>
          )}
        </View>
      ) : (
        <View style={[s.card, { alignItems: "center" }]}>
          <Text style={{ fontSize: 30 }}>{me.isOnline ? "🛵" : "😴"}</Text>
          <Text style={{ fontWeight: "800" }}>{me.isOnline ? "No orders right now" : "You're off duty"}</Text>
          <Text style={s.mute}>{me.isOnline ? "Pull down to refresh. New orders appear here." : "Tap Start duty at the hotel."}</Text>
        </View>
      )}

      <Pressable onPress={async () => {
        if (me.isOnline) return Alert.alert("End duty first");
        await stopTracking(); await SecureStore.deleteItemAsync("accessToken"); await SecureStore.deleteItemAsync("refreshToken"); onLogout();
      }}>
        <Text style={{ textAlign: "center", color: C.mute, padding: 24 }}>Log out</Text>
      </Pressable>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  label: { marginTop: 14, marginBottom: 6, fontSize: 12, fontWeight: "600", color: C.mute },
  input: { borderWidth: 1, borderColor: C.line, borderRadius: 12, padding: 12, fontSize: 16, backgroundColor: "#fff" },
  btn: { backgroundColor: C.ink, borderRadius: 12, padding: 14, alignItems: "center", marginTop: 12 },
  ghost: { backgroundColor: C.paper, borderWidth: 1, borderColor: C.line },
  btnText: { color: "#fff", fontWeight: "800", fontSize: 15 },
  chip: { borderWidth: 1, borderColor: C.line, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, marginRight: 8, backgroundColor: "#fff" },
  card: { backgroundColor: "#fff", borderRadius: 18, borderWidth: 1, borderColor: C.line, padding: 16, margin: 12, marginBottom: 0 },
  mute: { color: C.mute, fontSize: 13 },
});
