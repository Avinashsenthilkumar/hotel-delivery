import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DishImage } from "../components/Dish";
import { Icon } from "../components/Icon";
import { useToast } from "../components/Toast";
import { Btn, Circle, Empty, T, VegMark } from "../components/UI";
import { useCart } from "../lib/cart";
import { useFavs } from "../lib/favs";
import { useHotel } from "../lib/hotel";
import { useMenu } from "../lib/menu";
import { rupee } from "../lib/format";
import { C, shadow } from "../lib/theme";
import type { Nav, RootParams } from "../nav";

/** Dish details: big round photo on the brand colour, rating, price + quantity, description, "Add more food", Add To Cart. */
export function DishScreen() {
  const nav = useNavigation<Nav>();
  const { id } = useRoute<RouteProp<RootParams, "Dish">>().params;
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const toast = useToast();
  const { menu, byId } = useMenu();
  const { hotel, brand } = useHotel();
  const { qty, setQty, add } = useCart();
  const { isFav, toggle } = useFavs();
  const d = byId(id);
  const inCart = qty(id);
  const [n, setN] = useState(1);
  useEffect(() => { setN(inCart || 1); }, [inCart, id]);
  const cat = menu?.find((c) => c.items.some((x) => x.id === id));
  const more = (cat?.items ?? []).filter((x) => x.id !== id && x.isAvailable).slice(0, 8);
  const open = hotel?.open ?? true;
  const photo = Math.min(width * 0.68, 290);

  if (menu && !d) return <View style={{ flex: 1, backgroundColor: C.white, justifyContent: "center" }}><Empty emoji="🍽️" title="This dish isn't on the menu any more" action="Back to menu" onAction={() => nav.goBack()} /></View>;
  if (!d) return <View style={{ flex: 1, backgroundColor: C.white }}><View style={{ height: 340, backgroundColor: brand, borderBottomLeftRadius: 44, borderBottomRightRadius: 44, opacity: 0.6 }} /></View>;

  function addToCart() {
    if (!d) return;
    if (inCart) setQty(d.id, n);
    else add(d, n);
    toast(`${d.name} added`);
    nav.navigate("Tabs", { screen: "Cart" });
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.white }}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={{ paddingBottom: 130 }} showsVerticalScrollIndicator={false}>
        <View style={{ height: 300 + insets.top * 0.3, backgroundColor: brand, borderBottomLeftRadius: 44, borderBottomRightRadius: 44 }}>
          <LinearGradient colors={["rgba(255,255,255,.22)", "rgba(255,255,255,0)"]} start={{ x: 0.8, y: 0 }} end={{ x: 0.2, y: 1 }} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, borderBottomLeftRadius: 44, borderBottomRightRadius: 44 }} />
          <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingTop: insets.top + 10 }}>
            <Circle icon="back" label="Back" bg="rgba(255,255,255,.2)" color={C.white} onPress={() => nav.goBack()} />
            <T w={800} size={19} color={C.white} style={{ flex: 1, textAlign: "center" }}>Details</T>
            <Circle icon="heart" label="Save" bg="rgba(255,255,255,.2)" color={C.white} fill={isFav(d.id) ? C.white : "none"} onPress={() => toggle(d.id)} />
          </View>
          <View style={[{ position: "absolute", alignSelf: "center", top: insets.top + 82, width: photo, height: photo, borderRadius: photo / 2, borderWidth: 6, borderColor: C.white, backgroundColor: C.white }, shadow(24, 50, 0.3)]}>
            <DishImage dish={d} round style={{ width: "100%", height: "100%" }} emojiSize={90} />
          </View>
        </View>

        <View style={{ paddingHorizontal: 20, paddingTop: Math.max(24, insets.top + 82 + photo - (300 + insets.top * 0.3) + 22) }}>
          <T w={900} size={26} style={{ textAlign: "center", lineHeight: 30 }}>{d.name}</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", alignItems: "center", columnGap: 16, rowGap: 4, marginTop: 8 }}>
            {d.rating ? <T w={600} size={14}><Text style={{ color: C.star }}>★</Text> {d.rating.toFixed(1)} <T size={14} color={C.mute}>({d.ratingCount}+ reviews)</T></T> : null}
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><VegMark veg={d.isVeg} /><T size={14} color={C.ink2}>{d.isVeg ? "Veg" : "Non-veg"}</T></View>
            {d.isBestseller && <T w={600} size={14} color={C.gold}>★ Bestseller</T>}
            {open && <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}><Icon name="clock" size={16} color={C.ok} /><T size={14} color={C.ink2}>Delivery in {hotel?.etaMinutes ?? 30} min</T></View>}
          </View>

          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 20, paddingTop: 16, borderTopWidth: 1, borderColor: C.line }}>
            <T w={900} size={30} num>{rupee(d.price)}</T>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 16, borderWidth: 1, borderColor: C.line, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 }}>
              <Pressable hitSlop={10} onPress={() => setN((x) => Math.max(1, x - 1))} accessibilityLabel="Less"><Icon name="minus" size={18} /></Pressable>
              <T w={700} size={17} num style={{ width: 26, textAlign: "center" }}>{String(n).padStart(2, "0")}</T>
              <Pressable hitSlop={10} onPress={() => setN((x) => Math.min(20, x + 1))} accessibilityLabel="More"><Icon name="plus" size={18} /></Pressable>
            </View>
          </View>
          {!!d.imageCredit && <T size={11} color={C.mute} style={{ textAlign: "center", marginTop: 8 }}>{d.imageCredit}</T>}
          {!!d.description && (<><T w={800} size={18} style={{ marginTop: 20 }}>About this dish</T><T size={14.5} color={C.mute} style={{ marginTop: 6, lineHeight: 22 }}>{d.description}</T></>)}
        </View>

        {!!more.length && (
          <>
            <T w={800} size={18} style={{ marginTop: 24, paddingHorizontal: 20 }}>Add more food</T>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: 20, paddingTop: 12 }}>
              {more.map((m) => (
                <Pressable key={m.id} onPress={() => nav.push("Dish", { id: m.id })} style={{ width: 130 }}>
                  <DishImage dish={m} style={{ height: 100, borderRadius: 18 }} />
                  <T w={600} size={13} numberOfLines={1} style={{ marginTop: 6 }}>{m.name}</T>
                  <T w={700} size={13} num>{rupee(m.price)}</T>
                </Pressable>
              ))}
            </ScrollView>
          </>
        )}
      </ScrollView>

      <LinearGradient colors={["rgba(255,255,255,0)", C.white, C.white]} locations={[0, 0.35, 1]} style={{ position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 26, paddingBottom: insets.bottom + 14 }}>
        <Btn disabled={!open || !d.isAvailable} onPress={addToCart}
          title={!d.isAvailable ? "Not available now" : !open ? "Closed now" : inCart ? `Update cart · ${rupee(d.price * n)}` : `Add To Cart · ${rupee(d.price * n)}`} />
      </LinearGradient>
    </View>
  );
}
