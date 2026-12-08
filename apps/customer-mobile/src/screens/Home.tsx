import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { Image } from "expo-image";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Pressable, RefreshControl, ScrollView, Text, TextInput, View, useWindowDimensions, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AddressSheet } from "../components/AddressSheet";
import { DishCard, PopularCard } from "../components/Dish";
import { Icon } from "../components/Icon";
import { useToast } from "../components/Toast";
import { Skeleton, T } from "../components/UI";
import { api } from "../lib/api";
import { useCart } from "../lib/cart";
import { useHotel } from "../lib/hotel";
import { catIcon, loadMenu, useMenu } from "../lib/menu";
import { mediaSrc } from "../lib/media";
import { rupee } from "../lib/format";
import { useSession } from "../lib/session";
import { C, alpha, shadow } from "../lib/theme";
import type { Dish, OrderStatus } from "../lib/types";
import type { Nav } from "../nav";

interface Coupon { code: string; description: string | null; type: "FLAT" | "PERCENT"; value: number }
interface MyOrder { id: string; number: string; status: OrderStatus; label: string; items: { menuItemId: string | null }[] }
const LIVE: OrderStatus[] = ["PLACED", "PREPARING", "READY", "OUT_FOR_DELIVERY"];

/**
 * Home: dark header with the delivery location, the best running offer and a big round food photo,
 * search + veg filter, status chips, live-order bar, round categories, popular rail, the menu as 2-column grids.
 */
export function HomeScreen() {
  const nav = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { hotel, brand, reload, error } = useHotel();
  const { user } = useSession();
  const { spot, count, estTotal, coupon, setCoupon } = useCart();
  const { menu, failed, byId } = useMenu();
  const toast = useToast();
  const scroll = useRef<ScrollView>(null);
  const menuY = useRef(0);
  const sectionY = useRef<Record<string, number>>({});
  const [stuck, setStuck] = useState(false);
  const [activeCat, setActiveCat] = useState<string | null>(null);
  const [orders, setOrders] = useState<MyOrder[]>([]);
  const pop = useRef(new Animated.Value(1)).current;
  const [vegOnly, setVegOnly] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [live, setLive] = useState<MyOrder | null>(null);
  const [q, setQ] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => { api<Coupon[]>("/coupons").then(setCoupons).catch(() => {}); }, []);
  useFocusEffect(useCallback(() => {
    if (!user) { setLive(null); return; }
    api<MyOrder[]>("/orders").then((l) => { setOrders(l); setLive(l.find((o) => LIVE.includes(o.status)) ?? null); }).catch(() => {});
  }, [user]));

  const sections = useMemo(() => (menu ?? []).map((c) => ({ ...c, items: c.items.filter((d) => !vegOnly || d.isVeg) })).filter((c) => c.items.length), [menu, vegOnly]);
  const all = sections.flatMap((c) => c.items);
  const best = all.filter((d) => d.isBestseller);
  const popular = (best.length ? best : all).slice(0, 8);
  const heroDish = all.find((d) => d.isBestseller && d.imageUrl) ?? all.find((d) => d.imageUrl);
  const offer = coupons.find((c) => c.type === "PERCENT") ?? coupons[0];
  const open = hotel?.open ?? true;
  const cover = mediaSrc(hotel?.coverUrl);
  const heroImg = mediaSrc(heroDish?.imageUrl);
  const cardW = (width - 40 - 12) / 2;

  // "Order again": dishes from delivered orders that are on the menu today, most recent first.
  const again = useMemo(() => {
    const seen = new Set<string>(), out: Dish[] = [];
    for (const o of orders) if (o.status === "DELIVERED") for (const i of o.items) {
      const d = i.menuItemId ? byId(i.menuItemId) : undefined;
      if (d && d.isAvailable && !seen.has(d.id) && (!vegOnly || d.isVeg)) { seen.add(d.id); out.push(d); }
    }
    return out.slice(0, 8);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orders, menu, vegOnly]);

  // Cart pill gives a little bounce whenever something is added.
  useEffect(() => {
    if (!count) return;
    pop.setValue(0.92);
    Animated.spring(pop, { toValue: 1, friction: 4, tension: 160, useNativeDriver: true }).start();
  }, [count, pop]);

  function onScroll(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const y = e.nativeEvent.contentOffset.y;
    const isStuck = menuY.current > 0 && y > menuY.current - insets.top - 64;
    if (isStuck !== stuck) setStuck(isStuck);
    let cur: string | null = null;
    for (const c of sections) if ((sectionY.current[c.id] ?? Infinity) + menuY.current - insets.top - 120 <= y) cur = c.id;
    if (cur !== activeCat) setActiveCat(cur);
  }
  function jump(id: string) {
    const y = sectionY.current[id];
    if (y == null) return;
    scroll.current?.scrollTo({ y: menuY.current + y - insets.top - 64, animated: true });
  }
  function applyOffer(code: string) {
    setCoupon(code);
    toast(`${code} applied — it'll show in your cart`);
  }

  async function refresh() {
    setRefreshing(true);
    await Promise.all([reload(), loadMenu(true).catch(() => {}), api<Coupon[]>("/coupons").then(setCoupons).catch(() => {})]);
    setRefreshing(false);
  }
  const search = () => nav.navigate("Tabs", { screen: "Search", params: { q, t: Date.now() } });

  return (
    <View style={{ flex: 1, backgroundColor: C.white }}>
      <StatusBar style="light" />
      <ScrollView ref={scroll} onScroll={onScroll} scrollEventThrottle={32} contentContainerStyle={{ paddingBottom: 170 }} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.white} progressViewOffset={insets.top} />}>
        {/* ---- dark header */}
        <View style={{ backgroundColor: C.night, borderBottomLeftRadius: 34, borderBottomRightRadius: 34, overflow: "hidden", paddingTop: insets.top + 10, paddingHorizontal: 20, paddingBottom: 24 }}>
          {cover && <Image source={{ uri: cover }} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, opacity: 0.35 }} contentFit="cover" />}
          {heroImg && (
            <View style={[{ position: "absolute", right: -40, top: insets.top + 64, width: 196, height: 196, borderRadius: 98, overflow: "hidden" }, shadow(20, 50, 0.5)]}>
              <Image source={{ uri: heroImg }} style={{ width: "100%", height: "100%" }} contentFit="cover" transition={300} />
            </View>
          )}
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Pressable onPress={() => nav.navigate("Tabs", { screen: "Profile" })} style={hb} accessibilityLabel="Account"><Icon name="menu" color={C.white} /></Pressable>
            <Pressable onPress={() => setSheet(true)} style={{ flex: 1, alignItems: "center", paddingHorizontal: 10 }} accessibilityLabel="Change delivery location">
              <T size={12.5} color="rgba(255,255,255,.7)">Delivery location</T>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4, maxWidth: 210 }}>
                <Icon name="pin" size={16} color={brand} />
                <T w={600} size={13.5} color={C.white} numberOfLines={1}>{spot ? spot.label.split("·").pop()!.trim() : "Set your location"}</T>
                <Icon name="down" size={14} color={C.white} />
              </View>
            </Pressable>
            <Pressable onPress={() => nav.navigate("Orders")} style={hb} accessibilityLabel="My orders"><Icon name="bell" color={C.white} /></Pressable>
          </View>

          <View style={{ marginTop: 28, maxWidth: "64%" }}>
            {offer ? (
              <>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <T w={900} size={52} color={brand} style={{ lineHeight: 56 }} num>{offer.type === "PERCENT" ? `${offer.value}%` : rupee(offer.value)}</T>
                  <T w={600} size={17} color={C.white} style={{ lineHeight: 20, textTransform: "uppercase" }}>{offer.type === "PERCENT" ? "Extra\ndiscount" : "Flat\noff"}</T>
                </View>
                <T size={14} color="rgba(255,255,255,.9)" style={{ marginTop: 8, lineHeight: 20 }}>
                  {offer.description ?? `Use code ${offer.code}`} <T w={800} size={14} color={C.white}>· {offer.code}</T>
                </T>
              </>
            ) : (
              <>
                <T w={900} size={30} color={C.white} style={{ lineHeight: 34 }}>{hotel?.name ?? ""}</T>
                {!!hotel?.tagline && <T size={14} color="rgba(255,255,255,.85)" style={{ marginTop: 4 }}>{hotel.tagline}</T>}
              </>
            )}
          </View>

          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 24 }}>
            <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: C.white, borderRadius: 999, paddingHorizontal: 18, height: 52 }}>
              <Icon name="search" color={C.ink2} />
              <TextInput value={q} onChangeText={setQ} onSubmitEditing={search} returnKeyType="search" placeholder="Search dishes" placeholderTextColor={C.mute}
                style={{ flex: 1, fontFamily: "Urbanist_500Medium", fontSize: 15, color: C.ink }} />
            </View>
            <Pressable onPress={() => setVegOnly((v) => !v)} accessibilityLabel="Veg only" accessibilityState={{ selected: vegOnly }}
              style={{ width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", backgroundColor: vegOnly ? C.veg : C.white }}>
              {vegOnly ? <T w={900} size={11} color={C.white}>VEG</T> : <Icon name="filter" color={brand} />}
            </Pressable>
          </View>
        </View>

        {/* ---- status */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 20, paddingTop: 16 }}>
          <Pill bg={alpha(open ? C.ok : brand, 0.1)} color={open ? C.ok : brand} text={open ? "● Open now" : "● Closed"} />
          {open && <Pill text={`⏱ ${hotel?.etaMinutes ?? "–"} min`} />}
          {hotel?.distanceKm != null && <Pill text={`${hotel.distanceKm} km`} />}
          {hotel && hotel.freeDeliveryAbove > 0 && <Pill text={`Free delivery above ${rupee(hotel.freeDeliveryAbove)}`} />}
        </ScrollView>
        {!open && !!hotel?.reason && <Banner text={hotel.reason} color={brand} />}
        {hotel?.deliverable === false && <Banner color={brand} text={`Your location is ${hotel.distanceKm} km away. We deliver up to ${hotel.maxDeliveryKm} km.`} />}
        {(error || failed) && !menu && <Banner color={brand} text="Can't reach the hotel. Pull down to try again." />}

        {live && (
          <Pressable onPress={() => nav.navigate("Track", { id: live.id })} style={{ marginHorizontal: 20, marginTop: 16, backgroundColor: C.black, borderRadius: 24, padding: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <View><T size={12} color="rgba(255,255,255,.6)">Order #{live.number.slice(-4)}</T><T w={700} size={15} color={C.white}>{live.label}</T></View>
            <View style={{ backgroundColor: C.white, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8 }}><T w={700} size={13}>Track</T></View>
          </Pressable>
        )}

        {/* ---- offers */}
        {coupons.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={width * 0.78 + 12} decelerationRate="fast" contentContainerStyle={{ gap: 12, paddingHorizontal: 20, paddingTop: 18 }}>
            {coupons.map((c, i) => {
              const on = coupon === c.code;
              const bg = i % 3 === 0 ? brand : i % 3 === 1 ? C.night : C.ok;
              return (
                <Pressable key={c.code} onPress={() => applyOffer(c.code)} style={({ pressed }) => [{ width: width * 0.78, borderRadius: 24, backgroundColor: bg, padding: 18, overflow: "hidden", opacity: pressed ? 0.92 : 1 }, shadow(8, 20, 0.15)]}>
                  <View style={{ position: "absolute", right: -30, top: -30, width: 120, height: 120, borderRadius: 60, backgroundColor: "rgba(255,255,255,.12)" }} />
                  <View style={{ position: "absolute", right: 30, bottom: -50, width: 100, height: 100, borderRadius: 50, backgroundColor: "rgba(255,255,255,.08)" }} />
                  <T w={900} size={26} color={C.white} num>{c.type === "PERCENT" ? `${c.value}% OFF` : `${rupee(c.value)} OFF`}</T>
                  <T size={13.5} color="rgba(255,255,255,.88)" numberOfLines={2} style={{ marginTop: 4, maxWidth: "85%" }}>{c.description ?? "On your order"}</T>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 14 }}>
                    <View style={{ borderWidth: 1.5, borderStyle: "dashed", borderColor: "rgba(255,255,255,.7)", borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5 }}>
                      <T w={800} size={13} color={C.white} style={{ letterSpacing: 1 }}>{c.code}</T>
                    </View>
                    <T w={700} size={13} color={C.white}>{on ? "✓ Applied" : "Tap to apply"}</T>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        {/* ---- order again */}
        {again.length > 0 && (
          <View style={{ marginTop: 24 }}>
            <Header title="Order again" />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: 20, paddingVertical: 12 }}>
              {again.map((d) => <DishCard key={d.id} dish={d} open={open} width={150} />)}
            </ScrollView>
          </View>
        )}

        {/* ---- categories */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingHorizontal: 20, paddingTop: 20 }}>
          {sections.map((c) => {
            const pic = c.items.find((d) => d.imageUrl);
            return (
              <Pressable key={c.id} onPress={() => nav.navigate("Category", { id: c.id })} style={{ width: 74, alignItems: "center", gap: 8 }}>
                <View style={[{ width: 66, height: 66, borderRadius: 33, borderWidth: 2, borderColor: C.white, overflow: "hidden", backgroundColor: C.white, alignItems: "center", justifyContent: "center" }, shadow(4, 14, 0.12)]}>
                  {pic ? <Image source={{ uri: mediaSrc(pic.imageUrl)! }} style={{ width: "100%", height: "100%" }} contentFit="cover" /> : <Text style={{ fontSize: 30 }}>{catIcon(c.name)}</Text>}
                </View>
                <T w={600} size={12.5} numberOfLines={2} style={{ textAlign: "center", lineHeight: 15 }}>{c.name}</T>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* ---- popular */}
        {!!popular.length && (
          <View style={{ marginTop: 24 }}>
            <Header title="Popular dishes" action="See all" onAction={() => nav.navigate("Tabs", { screen: "Search", params: { q: "", t: Date.now() } })} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingHorizontal: 20, paddingVertical: 12 }}>
              {popular.map((d) => <PopularCard key={d.id} dish={d} open={open} />)}
            </ScrollView>
          </View>
        )}

        {/* ---- whole menu */}
        {!menu && !failed && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12, padding: 20 }}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} h={210} style={{ width: cardW }} />)}</View>}
        <View onLayout={(e: LayoutChangeEvent) => { menuY.current = e.nativeEvent.layout.y; }}>
        {sections.map((c) => (
          <View key={c.id} style={{ marginTop: 18 }} onLayout={(e: LayoutChangeEvent) => { sectionY.current[c.id] = e.nativeEvent.layout.y; }}>
            <Header title={c.name} action="See all" onAction={() => nav.navigate("Category", { id: c.id })} />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12, paddingHorizontal: 20, paddingTop: 12 }}>
              {c.items.slice(0, 4).map((d) => <DishCard key={d.id} dish={d} open={open} sub={c.name} width={cardW} />)}
            </View>
            {c.items.length > 4 && (
              <Pressable onPress={() => nav.navigate("Category", { id: c.id })} style={{ marginHorizontal: 20, marginTop: 12, borderRadius: 999, borderWidth: 1, borderColor: C.line, paddingVertical: 12, alignItems: "center" }}>
                <T w={700} size={14}>See all {c.items.length} {c.name.toLowerCase()} ›</T>
              </Pressable>
            )}
          </View>
        ))}
        </View>

        {hotel && (
          <View style={{ marginTop: 30, paddingHorizontal: 24 }}>
            <T w={600} size={12} color={C.ink2}>{hotel.name}</T>
            <T size={12} color={C.mute}>{hotel.address}</T>
            {!!hotel.fssai && <T size={12} color={C.mute}>FSSAI Lic. No. {hotel.fssai}</T>}
            {!!hotel.gstin && <T size={12} color={C.mute}>GSTIN {hotel.gstin}</T>}
          </View>
        )}
      </ScrollView>

      {stuck && (
        <View style={[{ position: "absolute", left: 0, right: 0, top: 0, backgroundColor: C.white, paddingTop: insets.top + 6, paddingBottom: 10 }, shadow(4, 16, 0.08)]}>
          <StatusBar style="dark" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
            {sections.map((c) => {
              const on = activeCat === c.id;
              return (
                <Pressable key={c.id} onPress={() => jump(c.id)} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: on ? C.black : C.soft }}>
                  <T w={700} size={13} color={on ? C.white : C.ink2}>{c.name}</T>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}

      {count > 0 && (
        <Animated.View style={{ position: "absolute", left: 16, right: 16, bottom: Math.max(14, insets.bottom + 6) + 74, transform: [{ scale: pop }] }}>
          <Pressable onPress={() => nav.navigate("Tabs", { screen: "Cart" })}
            style={[{ backgroundColor: C.black, borderRadius: 999, paddingHorizontal: 20, paddingVertical: 14, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, shadow(10, 26, 0.3)]}>
            <T w={600} size={14} color={C.white}>{count} item{count > 1 ? "s" : ""} · <T w={800} size={14} color={C.white} num>{rupee(estTotal)}</T></T>
            <T w={700} size={14} color={C.white}>View cart ›</T>
          </Pressable>
        </Animated.View>
      )}
      <AddressSheet open={sheet} onClose={() => setSheet(false)} />
    </View>
  );
}

const hb = { width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(255,255,255,.15)", alignItems: "center" as const, justifyContent: "center" as const };

function Pill({ text, bg = C.soft, color = C.ink }: { text: string; bg?: string; color?: string }) {
  return <View style={{ backgroundColor: bg, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 }}><T w={600} size={12.5} color={color}>{text}</T></View>;
}
function Banner({ text, color }: { text: string; color: string }) {
  return <View style={{ marginHorizontal: 20, marginTop: 12, backgroundColor: alpha(color, 0.1), borderRadius: 18, padding: 12 }}><T w={600} size={14} color={color} style={{ textAlign: "center" }}>{text}</T></View>;
}
export function Header({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20 }}>
      <T w={800} size={19}>{title}</T>
      {!!action && <Pressable onPress={onAction} hitSlop={8}><T w={600} size={13} color={C.mute}>{action}</T></Pressable>}
    </View>
  );
}
