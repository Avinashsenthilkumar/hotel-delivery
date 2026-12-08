import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Linking, Pressable, ScrollView, Text, Vibration, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BillDetails } from "../components/BillDetails";
import { ChoiceSheet } from "../components/ChoiceSheet";
import { Icon } from "../components/Icon";
import { LiveMap, type MapPoint } from "../components/LiveMap";
import { OrderConfirmed } from "../components/OrderConfirmed";
import { OtpLogin } from "../components/OtpLogin";
import { usePay, type PaymentInit } from "../components/Pay";
import { useToast } from "../components/Toast";
import { Btn, Circle, Empty, Skeleton, Soft, T, VegMark } from "../components/UI";
import { api, msg } from "../lib/api";
import { success } from "../lib/haptics";
import { getSocket } from "../lib/socket";
import { useSession } from "../lib/session";
import { useHotel } from "../lib/hotel";
import { roadRoute, type LL, type RoadRoute } from "../lib/geo";
import { clock, rupee, telUrl } from "../lib/format";
import { C, alpha, shadow } from "../lib/theme";
import type { BoyLocationEvent, Order, OrderStatus } from "../lib/types";
import type { Nav, RootParams } from "../nav";

const STEPS: { status: OrderStatus; label: string; at: (o: Order) => string | null }[] = [
  { status: "PLACED", label: "Order placed", at: (o) => o.placedAt },
  { status: "PREPARING", label: "Hotel accepted · preparing", at: (o) => o.acceptedAt },
  { status: "READY", label: "Food ready", at: (o) => o.readyAt },
  { status: "OUT_FOR_DELIVERY", label: "On the way", at: (o) => o.pickedUpAt },
  { status: "DELIVERED", label: "Delivered", at: (o) => o.deliveredAt },
];
const ORDER: OrderStatus[] = ["PLACED", "PREPARING", "READY", "OUT_FOR_DELIVERY", "DELIVERED"];
const LIVE: OrderStatus[] = ["PLACED", "PREPARING", "READY", "OUT_FOR_DELIVERY"];

/**
 * Live tracking. Socket room order:<id> → status changes, the delivery boy's GPS every few seconds,
 * live ETA, "arrived". Map shows the hotel, your door and the boy on the road route. Polls if the socket drops.
 */
export function TrackScreen() {
  const nav = useNavigation<Nav>();
  const { id, placed } = useRoute<RouteProp<RootParams, "Track">>().params;
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { user } = useSession();
  const { hotel, brand } = useHotel();
  const toast = useToast();
  const payOnline = usePay();
  const [o, setO] = useState<Order | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [boy, setBoy] = useState<BoyLocationEvent | null>(null);
  const [arrived, setArrived] = useState(false);
  const [cancel, setCancel] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [rated, setRated] = useState(0);
  const [showPlaced, setShowPlaced] = useState(!!placed);
  const [road, setRoad] = useState<RoadRoute | null>(null);
  const routeKey = useRef("");
  const [panning, setPanning] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await api<Order>(`/orders/${id}`);
      setO(d); setErr(null);
      if (d.boyLocation) setBoy((b) => b ?? { orderId: d.id, ...d.boyLocation! });
      if (d.rating) setRated(d.rating);
    } catch (e) { setErr(msg(e, "Couldn't load the order")); }
  }, [id]);

  useEffect(() => { if (user) load(); }, [user, load]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 15_000); return () => clearInterval(t); }, []);
  useEffect(() => {
    if (!user) return;
    let off = () => {};
    let poll: ReturnType<typeof setInterval> | null = null;
    let dead = false;
    getSocket().then((s) => {
      if (!s || dead) { poll ??= setInterval(load, 20_000); return; }
      const join = () => s.emit("order:join", id);
      const onStatus = (p: { orderId: string; label?: string }) => { if (p.orderId === id) { load(); success(); if (p.label) toast(p.label); } };
      const onBoy = (p: BoyLocationEvent) => { if (p.orderId === id) setBoy((prev) => ({ ...(prev ?? {}), ...p })); };
      const onArrived = (p: { orderId: string }) => { if (p.orderId === id) { setArrived(true); Vibration.vibrate([0, 200, 100, 200]); } };
      const onRefund = (p: { orderId: string; done?: boolean }) => { if (p.orderId === id) { toast(p.done ? "Refund credited" : "Refund started"); load(); } };
      const onDown = () => { poll ??= setInterval(load, 20_000); };
      const onUp = () => { if (poll) { clearInterval(poll); poll = null; } join(); load(); };
      join();
      s.on("order:status", onStatus); s.on("boy:location", onBoy); s.on("boy:arrived", onArrived); s.on("order:refund", onRefund);
      s.on("disconnect", onDown); s.on("connect", onUp);
      off = () => {
        s.emit("order:leave", id);
        s.off("order:status", onStatus); s.off("boy:location", onBoy); s.off("boy:arrived", onArrived); s.off("order:refund", onRefund);
        s.off("disconnect", onDown); s.off("connect", onUp);
      };
    });
    return () => { dead = true; off(); if (poll) clearInterval(poll); };
  }, [id, user, load, toast]);

  // Road route from the boy to the hotel (before pickup) or to the door (on the way). Re-routed when the leg changes.
  const onRoad = o?.status === "OUT_FOR_DELIVERY";
  const live = !!o && LIVE.includes(o.status);
  useEffect(() => {
    if (!o || !boy || !o.deliveryBoyId || !live || !hotel) { setRoad(null); return; }
    const to: LL = onRoad ? [o.lat, o.lng] : [hotel.lat, hotel.lng];
    const key = `${o.status}|${to.join(",")}|${Math.round(boy.lat * 500)},${Math.round(boy.lng * 500)}`; // ~200 m buckets
    if (key === routeKey.current) return;
    routeKey.current = key;
    roadRoute([[boy.lat, boy.lng], to]).then(setRoad);
  }, [o, boy, live, onRoad, hotel]);

  const points = useMemo<MapPoint[]>(() => !o ? [] : [
    ...(hotel ? [{ id: "hotel", lat: hotel.lat, lng: hotel.lng, kind: "hotel" as const, label: hotel.name }] : []),
    { id: "home", lat: o.lat, lng: o.lng, kind: "home" as const, label: "You" },
    ...(boy && live && o.deliveryBoyId ? [{ id: "boy", lat: boy.lat, lng: boy.lng, kind: "boy" as const, heading: boy.heading, label: o.deliveryBoy?.name ?? null }] : []),
  ], [o, hotel, boy, live]);
  const line = useMemo<LL[] | null>(() => (road && boy ? [[boy.lat, boy.lng] as LL, ...road.line.slice(1)] : null), [road, boy]);

  if (!user) return <ScrollView style={{ flex: 1, backgroundColor: C.white }} contentContainerStyle={{ padding: 20, paddingTop: insets.top + 20 }}><OtpLogin title="Log in to track your order" /></ScrollView>;
  if (err && !o) return <View style={{ flex: 1, backgroundColor: C.white, justifyContent: "center" }}><Empty emoji="🧾" title={err} action="My orders" onAction={() => nav.navigate("Orders")} /></View>;
  if (!o) return <View style={{ flex: 1, backgroundColor: C.white }}><Skeleton h={height * 0.44} style={{ borderRadius: 0 }} /><Skeleton h={180} style={{ margin: 12 }} /></View>;

  const idx = ORDER.indexOf(o.status);
  const readyBy = o.acceptedAt && o.prepMinutes ? new Date(o.acceptedAt).getTime() + o.prepMinutes * 60_000 : null;
  const cookLeft = readyBy ? Math.max(1, Math.round((readyBy - now) / 60_000)) : null;
  const eta = onRoad ? boy?.etaMinutes ?? null : null;
  const bad = ["REJECTED", "CANCELLED", "PAYMENT_FAILED"].includes(o.status);
  const headline: Record<OrderStatus, string> = {
    PAYMENT_PENDING: "Complete your payment",
    PAYMENT_FAILED: "Payment not completed",
    PLACED: `Waiting for ${hotel?.name ?? "the hotel"} to accept`,
    PREPARING: cookLeft ? `Preparing your food · ready in ~${cookLeft} min` : "Preparing your food",
    READY: o.deliveryBoy ? `Food is ready · ${o.deliveryBoy.name} is picking it up` : "Food is ready · assigning a delivery partner",
    OUT_FOR_DELIVERY: arrived ? `${o.deliveryBoy?.name ?? "Delivery partner"} has arrived!` : eta ? `Arriving in ${eta} min` : "On the way to you",
    DELIVERED: `Delivered at ${o.deliveredAt ? clock(o.deliveredAt) : ""}`,
    REJECTED: "The hotel couldn't take this order",
    CANCELLED: "Order cancelled",
  };

  async function retryPay() {
    try {
      const p = await api<PaymentInit & { status: string }>(`/payments/order/${o!.id}`);
      if (p.status === "CAPTURED") { load(); return; }
      await payOnline(o!.id, p);
      load();
    } catch (e) { toast(msg(e, "Couldn't open payment")); }
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.white }}>
      <StatusBar style="dark" />
      <ScrollView scrollEnabled={!panning} contentContainerStyle={{ paddingBottom: insets.bottom + 30 }} showsVerticalScrollIndicator={false}>
        <View>
          <LiveMap points={points} line={line} follow={onRoad ? "boy" : null} fitKey={`${o.status}-${!!boy}`} style={{ height: height * 0.44 }} onInteract={setPanning} />
          <Circle icon="back" label="Back" onPress={() => (nav.canGoBack() ? nav.goBack() : nav.navigate("Tabs", { screen: "Home" }))} style={[{ position: "absolute", left: 16, top: insets.top + 10 }, shadow(4, 12, 0.15)]} />
        </View>

        {/* status card */}
        <View style={[{ marginTop: -32, marginHorizontal: 12, backgroundColor: C.white, borderRadius: 28, padding: 20 }, shadow(8, 30, 0.1)]}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            {live && <Pulse color={o.status === "PLACED" ? C.gold : C.ok} />}
            <T w={600} size={12} color={C.mute} num>Order #{o.number}</T>
          </View>
          <T w={900} size={21} color={bad ? C.coralInk : C.ink} style={{ marginTop: 2, lineHeight: 26 }}>{headline[o.status]}</T>
          {idx >= 0 && (
            <View style={{ flexDirection: "row", gap: 4, marginTop: 12 }}>
              {[0, 1, 2, 3].map((i) => (
                <View key={i} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i < idx ? C.ok : i === idx && live ? alpha(C.ok, 0.45) : C.line }} />
              ))}
            </View>
          )}
          {onRoad && boy?.distanceKm != null && !arrived && <T size={13} color={C.mute} num style={{ marginTop: 2 }}>{boy.distanceKm.toFixed(1)} km away{boy.stopsBefore ? " · 1 delivery before yours" : ""}</T>}
          {o.status === "PLACED" && <T size={13} color={C.mute} style={{ marginTop: 4 }}>Hotels usually accept within 2 minutes. You can cancel until then.</T>}
          {(o.status === "REJECTED" || o.status === "CANCELLED") && (
            <T size={13} color={C.mute} style={{ marginTop: 4 }}>{o.rejectReason ?? o.cancelReason}{o.paymentMethod === "ONLINE" && o.payments.some((p) => p.status === "REFUNDED" || p.status === "REFUND_PENDING") ? " · Full refund started, it reaches your account in 3–5 working days." : ""}</T>
          )}
          {o.status === "PAYMENT_PENDING" && <Btn style={{ marginTop: 12 }} title={`Pay ${rupee(o.total)}`} onPress={retryPay} />}

          {!!o.deliveryOtp && ["READY", "OUT_FOR_DELIVERY", "PREPARING"].includes(o.status) && !!o.deliveryBoyId && (
            <View style={{ marginTop: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: alpha(brand, 0.08), borderRadius: 18, paddingHorizontal: 14, paddingVertical: 12 }}>
              <T w={600} size={13} color={C.ink2} style={{ flex: 1 }}>Share this OTP with the delivery partner</T>
              <T w={900} size={24} color={brand} num style={{ letterSpacing: 5 }}>{o.deliveryOtp}</T>
            </View>
          )}

          {o.deliveryBoy && live && (
            <View style={{ marginTop: 12, flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1, borderColor: C.line, borderRadius: 18, padding: 12 }}>
              <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: C.paper, alignItems: "center", justifyContent: "center" }}><Text style={{ fontSize: 24 }}>🛵</Text></View>
              <View style={{ flex: 1 }}>
                <T w={700} size={15}>{o.deliveryBoy.name}</T>
                <T size={12.5} color={C.mute} numberOfLines={1}>{o.deliveryBoy.vehicleNo ?? "Delivery partner"} · {hotel?.name}'s own delivery</T>
              </View>
              <Circle icon="phone" label={`Call ${o.deliveryBoy.name}`} bg={C.ok} color={C.white} onPress={() => Linking.openURL(telUrl(o.deliveryBoy!.user.phone))} />
            </View>
          )}

          {idx >= 0 && (
            <View style={{ marginTop: 16 }}>
              {STEPS.map((s, i) => {
                const done = i <= idx;
                const t = s.at(o);
                return (
                  <View key={s.status} style={{ flexDirection: "row", gap: 12, paddingBottom: i < STEPS.length - 1 ? 14 : 0 }}>
                    {i < STEPS.length - 1 && <View style={{ position: "absolute", left: 10, top: 22, bottom: 0, width: 2, backgroundColor: i < idx ? C.ok : C.line }} />}
                    <View style={{ width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: done ? C.ok : C.white, borderWidth: done ? 0 : 2, borderColor: C.line }}>
                      {done && <Icon name="check" size={13} color={C.white} stroke={3} />}
                    </View>
                    <T w={done ? 600 : 500} size={14} color={done ? C.ink : C.mute}>{s.label}{t ? <T size={12} color={C.mute} num>{"  "}{clock(t)}</T> : null}</T>
                  </View>
                );
              })}
            </View>
          )}

          {o.status === "PLACED" && <Btn tone="outline" style={{ marginTop: 16, height: 50 }} title="Cancel order" onPress={() => setCancel(true)} />}

          {o.status === "DELIVERED" && (
            <View style={{ marginTop: 16, backgroundColor: C.paper, borderRadius: 18, padding: 14, alignItems: "center" }}>
              <T w={700} size={14}>{rated ? "Thanks for rating!" : "How was your food?"}</T>
              <View style={{ flexDirection: "row", gap: 6, marginTop: 4 }}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Pressable key={n} disabled={!!o.rating} hitSlop={4} accessibilityLabel={`${n} stars`}
                    onPress={async () => { setRated(n); await api(`/orders/${o.id}/rate`, { body: { rating: n } }).catch(() => {}); }}>
                    <Text style={{ fontSize: 32, color: n <= rated ? C.gold : C.line }}>★</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}
        </View>

        <Soft style={{ margin: 12, marginTop: 14 }}>
          <T w={800} size={15.5}>Your order</T>
          {o.items.map((i) => (
            <View key={i.id} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6 }}>
              <VegMark veg={i.isVeg} size={13} /><T size={14} style={{ flex: 1 }}>{i.qty} × {i.name}</T><T size={14} num>{rupee(i.price * i.qty)}</T>
            </View>
          ))}
          {!!o.instructions && <View style={{ marginTop: 8, backgroundColor: C.white, borderRadius: 12, padding: 10 }}><T size={13}>📝 {o.instructions}</T></View>}
          <View style={{ marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderColor: C.line }}><BillDetails b={o} gstRate={hotel?.gstRate} /></View>
          <T size={13} color={C.mute} style={{ marginTop: 8 }}>{o.paymentMethod === "COD" ? `💵 Cash on delivery — pay ${rupee(o.total)} to the delivery partner` : "💳 Paid online"}</T>
        </Soft>
        <Soft style={{ marginHorizontal: 12 }}>
          <T w={800} size={15.5}>Delivery address</T>
          <T size={13.5} color={C.mute} style={{ marginTop: 4 }}>{o.addressText}</T>
          {!!hotel?.phone && <Btn tone="outline" icon="phone" style={{ marginTop: 14, height: 50, backgroundColor: C.white }} title={`Call ${hotel.name}`} onPress={() => Linking.openURL(telUrl(hotel.phone!))} />}
        </Soft>
      </ScrollView>

      <ChoiceSheet open={cancel} onClose={() => setCancel(false)} title="Cancel this order?" subtitle={o.paymentMethod === "ONLINE" ? "You'll get a full refund." : undefined}
        reasons={["Ordered by mistake", "Want to change items", "Delivery is taking too long", "Changed my mind"]} confirmLabel="Cancel order"
        onConfirm={async (reason) => {
          try { await api(`/orders/${o.id}/cancel`, { body: { reason } }); }
          catch (e) { toast(msg(e, "Couldn't cancel")); }
          setCancel(false); load();
        }} />
      <OrderConfirmed open={showPlaced} number={o.number} cod={o.paymentMethod === "COD"} onTrack={() => setShowPlaced(false)}
        onHome={() => { setShowPlaced(false); nav.navigate("Tabs", { screen: "Home" }); }} />
    </View>
  );
}

/** Softly pulsing dot = "this is live". */
function Pulse({ color }: { color: string }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(a, { toValue: 1, duration: 1400, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [a]);
  return (
    <View style={{ width: 12, height: 12, alignItems: "center", justifyContent: "center" }}>
      <Animated.View style={{ position: "absolute", width: 12, height: 12, borderRadius: 6, backgroundColor: color, opacity: a.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }), transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [1, 2.4] }) }] }} />
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
    </View>
  );
}
