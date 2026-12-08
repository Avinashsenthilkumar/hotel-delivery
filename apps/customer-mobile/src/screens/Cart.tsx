import { useNavigation } from "@react-navigation/native";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DishImage } from "../components/Dish";
import { Icon } from "../components/Icon";
import { Btn, Empty, Note, PageTop, Skeleton, Soft, T, VegMark } from "../components/UI";
import { api } from "../lib/api";
import { useBill } from "../lib/bill";
import { useCart } from "../lib/cart";
import { useHotel } from "../lib/hotel";
import { useMenu } from "../lib/menu";
import { rupee } from "../lib/format";
import { C, F, alpha, shadow } from "../lib/theme";
import type { Nav } from "../nav";

interface Coupon { code: string; description: string | null }

/** My Cart: dishes with steppers, promo code, bill details, Continue Order → Payment. The bill always comes from the server. */
export function CartScreen() {
  const nav = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const { hotel, brand } = useHotel();
  const { lines, count, add, setQty, coupon, setCoupon, ready } = useCart();
  const { byId } = useMenu();
  const { bill, err, couponErr, setCouponErr } = useBill();
  const [code, setCode] = useState("");
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  useEffect(() => { api<Coupon[]>("/coupons").then(setCoupons).catch(() => {}); }, []);
  const tabSpace = Math.max(14, insets.bottom + 6) + 70;

  if (ready && !count)
    return (
      <View style={{ flex: 1, backgroundColor: C.white }}>
        <PageTop title="My Cart" back={false} cart={false} />
        <Empty emoji="🛒" title="Your cart is empty" sub="Add something delicious from the menu." action="Browse the menu" onAction={() => nav.navigate("Tabs", { screen: "Home" })} />
      </View>
    );

  const blockers = bill?.blockers.filter((b) => !/delivery|km/i.test(b) || bill.hasAddress) ?? [];
  const apply = (c: string) => { setCouponErr(null); setCoupon(c.trim().toUpperCase()); };

  return (
    <View style={{ flex: 1, backgroundColor: C.white }}>
      <PageTop title="My Cart" sub={hotel?.name} back={false} cart={false} />
      <ScrollView contentContainerStyle={{ paddingBottom: tabSpace + 90 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={{ gap: 12, paddingHorizontal: 16 }}>
          {Object.values(lines).map((l) => {
            const d = byId(l.dish.id);
            const line = bill?.lines.find((x) => x.itemId === l.dish.id);
            const unavailable = line?.available === false;
            const price = line?.price ?? l.dish.price;
            return (
              <View key={l.dish.id} style={[{ flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: C.white, borderRadius: 24, padding: 10, opacity: unavailable ? 0.6 : 1 }, shadow(4, 18, 0.07)]}>
                <Pressable onPress={() => nav.navigate("Dish", { id: l.dish.id })}>
                  <DishImage dish={d ?? { id: l.dish.id, imageUrl: null, isVeg: l.dish.isVeg }} style={{ width: 96, height: 86, borderRadius: 18 }} />
                </Pressable>
                <View style={{ flex: 1 }}>
                  <T w={700} size={16} numberOfLines={1}>{l.dish.name}</T>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 }}>
                    <VegMark veg={l.dish.isVeg} size={13} />
                    {unavailable ? <T w={600} size={12.5} color={brand}>Not available now — remove it</T> : <T size={12.5} color={C.mute}>{rupee(price)} each</T>}
                  </View>
                  <T w={800} size={18} num style={{ marginTop: 4 }}>{rupee(price * l.qty)}</T>
                </View>
                <View style={{ alignItems: "center", gap: 4, backgroundColor: C.soft, borderRadius: 999, padding: 6 }}>
                  <Pressable onPress={() => add(l.dish)} hitSlop={6} style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: C.black, alignItems: "center", justifyContent: "center" }} accessibilityLabel="More"><Icon name="plus" size={14} stroke={2.6} color={C.white} /></Pressable>
                  <T w={700} size={14} num>{l.qty}</T>
                  <Pressable onPress={() => setQty(l.dish.id, l.qty - 1)} hitSlop={6} style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: C.white, alignItems: "center", justifyContent: "center" }} accessibilityLabel="Less"><Icon name="minus" size={14} stroke={2.6} /></Pressable>
                </View>
              </View>
            );
          })}
          <Pressable onPress={() => nav.navigate("Tabs", { screen: "Home" })} style={{ paddingVertical: 6, alignItems: "center" }}><T w={700} size={14} color={brand}>+ Add more items</T></Pressable>
        </View>

        {/* free delivery progress + savings */}
        {bill && hotel && hotel.freeDeliveryAbove > 0 && (() => {
          const left = hotel.freeDeliveryAbove - bill.itemTotal;
          const pct = Math.min(1, bill.itemTotal / hotel.freeDeliveryAbove);
          return (
            <View style={{ marginHorizontal: 16, marginTop: 8, marginBottom: 12, backgroundColor: left > 0 ? alpha(brand, 0.07) : alpha(C.ok, 0.08), borderRadius: 20, padding: 14 }}>
              <T w={700} size={14} color={left > 0 ? C.ink : C.ok}>{left > 0 ? `Add ${rupee(left)} more for FREE delivery` : "🎉 You've unlocked FREE delivery"}</T>
              <View style={{ height: 6, borderRadius: 3, backgroundColor: C.white, marginTop: 10, overflow: "hidden" }}>
                <View style={{ width: `${pct * 100}%`, height: 6, borderRadius: 3, backgroundColor: left > 0 ? brand : C.ok }} />
              </View>
            </View>
          );
        })()}
        {bill && bill.discount > 0 && (
          <View style={{ marginHorizontal: 16, marginBottom: 12, flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: alpha(C.ok, 0.08), borderRadius: 20, paddingHorizontal: 14, paddingVertical: 12 }}>
            <T size={20}>💰</T>
            <T w={700} size={14} color={C.ok}>You save {rupee(bill.discount)} on this order</T>
          </View>
        )}

        {/* promo code */}
        <View style={{ marginHorizontal: 16, marginTop: 8, borderWidth: 1, borderColor: C.line, borderRadius: 999, padding: 6, paddingLeft: 16 }}>
          {coupon && bill?.couponCode ? (
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}><Icon name="ticket" color={C.ok} /><T w={700} size={14} color={C.ok} numberOfLines={1}>{bill.couponCode} · you save {rupee(bill.discount)}</T></View>
              <Pressable onPress={() => setCoupon(null)} style={{ backgroundColor: C.soft, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 11 }}><T w={700} size={13}>Remove</T></Pressable>
            </View>
          ) : (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Icon name="ticket" color={brand} />
              <TextInput value={code} onChangeText={setCode} placeholder="Promo code" placeholderTextColor={C.mute} autoCapitalize="characters" maxLength={15}
                onSubmitEditing={() => code.trim() && apply(code)} style={{ flex: 1, fontFamily: F[600], fontSize: 15, color: C.ink }} />
              <Pressable disabled={!code.trim()} onPress={() => apply(code)} style={{ backgroundColor: C.black, borderRadius: 999, paddingHorizontal: 18, paddingVertical: 12, opacity: code.trim() ? 1 : 0.4 }}>
                <T w={700} size={14} color={C.white}>Apply Code</T>
              </Pressable>
            </View>
          )}
        </View>
        {!!couponErr && <T w={600} size={13} color={brand} style={{ marginHorizontal: 24, marginTop: 8 }}>{couponErr}</T>}
        {!coupon && !!coupons.length && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 16, paddingTop: 12 }}>
            {coupons.map((c) => (
              <Pressable key={c.code} onPress={() => apply(c.code)} style={{ width: 220, borderRadius: 18, borderWidth: 1.5, borderStyle: "dashed", borderColor: brand, paddingHorizontal: 12, paddingVertical: 10 }}>
                <T w={800} size={13.5} color={brand}>{c.code}</T>
                <T size={12.5} color={C.mute} numberOfLines={2}>{c.description}</T>
              </Pressable>
            ))}
          </ScrollView>
        )}

        {/* bill */}
        <Soft style={{ marginHorizontal: 16, marginTop: 16 }}>
          <T w={800} size={17}>Bill Details</T>
          {!bill ? <Skeleton h={110} style={{ marginTop: 12 }} /> : (
            <View style={{ marginTop: 8, gap: 8 }}>
              <Row l="Item total" r={rupee(bill.itemTotal)} />
              {bill.discount > 0 && <Row l={`Discount (${bill.couponCode})`} r={`− ${rupee(bill.discount)}`} color={C.ok} />}
              {bill.packing > 0 && <Row l="Packing charge" r={rupee(bill.packing)} />}
              <Row l={`Delivery charge${bill.hasAddress ? ` · ${bill.distanceKm.toFixed(1)} km` : ""}`} r={!bill.hasAddress ? "at checkout" : bill.deliveryFee ? rupee(bill.deliveryFee) : "FREE"} />
              {bill.gst > 0 && <Row l={`GST (${hotel?.gstRate ?? 5}%)`} r={rupee(bill.gst)} />}
              {hotel?.open && <Row l="Delivery time" r={`~${hotel.etaMinutes} min`} />}
              <View style={{ flexDirection: "row", justifyContent: "space-between", borderTopWidth: 1, borderColor: C.line, paddingTop: 12, marginTop: 2 }}>
                <T w={800} size={16}>Total amount</T><T w={800} size={16} num>{rupee(bill.total)}</T>
              </View>
            </View>
          )}
          {!!blockers.length && <View style={{ marginTop: 12, gap: 6 }}>{blockers.map((b) => <Note key={b} text={b} />)}</View>}
          {!!err && <View style={{ marginTop: 10 }}><Note text={err} /></View>}
        </Soft>
      </ScrollView>

      <View style={{ position: "absolute", left: 0, right: 0, bottom: tabSpace, paddingHorizontal: 16, paddingTop: 8, backgroundColor: C.white }}>
        <Btn disabled={!bill || !!blockers.length || hotel?.open === false} onPress={() => nav.navigate("Checkout")} title={hotel?.open === false ? "Closed now" : "Continue Order"} />
      </View>
    </View>
  );
}

function Row({ l, r, color = C.ink2 }: { l: string; r: string; color?: string }) {
  return <View style={{ flexDirection: "row", justifyContent: "space-between" }}><T size={14.5} color={color}>{l}</T><T size={14.5} color={color} num>{r}</T></View>;
}
