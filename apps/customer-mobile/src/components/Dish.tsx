import { useNavigation } from "@react-navigation/native";
import { Image } from "expo-image";
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { Icon } from "./Icon";
import { T, VegMark } from "./UI";
import { useCart } from "../lib/cart";
import { useFavs } from "../lib/favs";
import { useHotel } from "../lib/hotel";
import { mediaSrc } from "../lib/media";
import { rupee } from "../lib/format";
import { C, shadow, tintFor } from "../lib/theme";
import type { Dish } from "../lib/types";
import type { Nav } from "../nav";

/** Dish photo, or a soft tile with an emoji while the owner hasn't uploaded one. */
export function DishImage({ dish, style, round, emojiSize = 42 }: { dish: Pick<Dish, "id" | "imageUrl" | "isVeg">; style: StyleProp<ViewStyle>; round?: boolean; emojiSize?: number }) {
  const img = mediaSrc(dish.imageUrl);
  return (
    <View style={[{ overflow: "hidden", backgroundColor: img ? C.soft : tintFor(dish.id), alignItems: "center", justifyContent: "center" }, round && { borderRadius: 999 }, style]}>
      {img ? <Image source={{ uri: img }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} cachePolicy="memory-disk" recyclingKey={dish.id} />
        : <Text style={{ fontSize: emojiSize }}>{dish.isVeg ? "🍛" : "🍗"}</Text>}
    </View>
  );
}

/** ADD → − 1 + stepper. */
export function AddButton({ dish, disabled, small }: { dish: Pick<Dish, "id" | "name" | "price" | "isVeg">; disabled?: boolean; small?: boolean }) {
  const { qty, add, setQty } = useCart();
  const { brand } = useHotel();
  const q = qty(dish.id);
  const h = small ? 32 : 36, w = small ? 76 : 92;
  if (disabled) return null;
  if (!q)
    return (
      <Pressable onPress={() => add(dish)} hitSlop={6} accessibilityLabel={`Add ${dish.name}`}
        style={({ pressed }) => [{ height: h, minWidth: w, borderRadius: 10, borderWidth: 1, borderColor: C.line, backgroundColor: C.white, alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.95 : 1 }] }, shadow(2, 8, 0.08)]}>
        <T w={800} size={small ? 13 : 14} color={brand}>ADD</T>
      </Pressable>
    );
  return (
    <View style={{ height: h, minWidth: w, borderRadius: 10, backgroundColor: brand, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 4 }}>
      <Pressable hitSlop={6} onPress={() => setQty(dish.id, q - 1)} style={{ width: 26, alignItems: "center" }} accessibilityLabel={`Remove one ${dish.name}`}><T w={800} size={18} color={C.white}>−</T></Pressable>
      <T w={800} size={14} color={C.white} num>{q}</T>
      <Pressable hitSlop={6} onPress={() => add(dish)} style={{ width: 26, alignItems: "center" }} accessibilityLabel={`Add one more ${dish.name}`}><T w={800} size={18} color={C.white}>+</T></Pressable>
    </View>
  );
}

/** Round + on the photo; turns into a count once added. */
function PlusButton({ dish, disabled }: { dish: Dish; disabled?: boolean }) {
  const { qty, add } = useCart();
  const { brand } = useHotel();
  const q = qty(dish.id);
  return (
    <Pressable disabled={disabled} onPress={() => add(dish)} hitSlop={8} accessibilityLabel={`Add ${dish.name}`}
      style={[{ position: "absolute", right: 8, top: 8, height: 32, minWidth: 32, borderRadius: 16, paddingHorizontal: 6, alignItems: "center", justifyContent: "center", backgroundColor: q ? brand : "rgba(255,255,255,.92)", opacity: disabled ? 0.4 : 1 }, shadow(2, 6, 0.15)]}>
      {q ? <T w={900} size={13} color={C.white}>{q}</T> : <Icon name="plus" size={16} stroke={2.6} />}
    </Pressable>
  );
}

function Rating({ dish }: { dish: Dish }) {
  if (dish.rating) return <T w={700} size={12}><Text style={{ color: C.star }}>★</Text> {dish.rating.toFixed(1)}</T>;
  if (dish.isBestseller) return <T w={700} size={11} color={C.gold}>★ Best</T>;
  return <VegMark veg={dish.isVeg} size={13} />;
}

/** Grid card (home, category, saved): photo with +, name, rating, price. Tap opens the dish. */
export function DishCard({ dish, open, sub, width }: { dish: Dish; open: boolean; sub?: string; width: number }) {
  const nav = useNavigation<Nav>();
  const off = !dish.isAvailable || !open;
  return (
    <Pressable onPress={() => nav.navigate("Dish", { id: dish.id })} style={({ pressed }) => [st.card, { width, opacity: !dish.isAvailable ? 0.55 : pressed ? 0.92 : 1 }]}>
      <View>
        <DishImage dish={dish} style={{ height: width * 0.72, borderRadius: 18 }} />
        <PlusButton dish={dish} disabled={off} />
        {!dish.isAvailable && <View style={st.na}><T w={700} size={11} color={C.white}>Not available now</T></View>}
      </View>
      <View style={{ paddingHorizontal: 6, paddingTop: 8, paddingBottom: 4 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 6 }}>
          <T w={700} size={14} numberOfLines={2} style={{ flex: 1, lineHeight: 18 }}>{dish.name}</T>
          <Rating dish={dish} />
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 4, gap: 6 }}>
          <T size={11.5} color={C.mute} numberOfLines={1} style={{ flex: 1 }}>{sub ?? (dish.isVeg ? "Veg" : "Non-veg")}</T>
          <T w={800} size={15} num>{rupee(dish.price)}</T>
        </View>
      </View>
    </Pressable>
  );
}

/** Wide "popular" card for the home rail: big photo, badge, heart, ADD. */
export function PopularCard({ dish, open }: { dish: Dish; open: boolean }) {
  const nav = useNavigation<Nav>();
  const { isFav, toggle } = useFavs();
  const { brand } = useHotel();
  const fav = isFav(dish.id);
  return (
    <Pressable onPress={() => nav.navigate("Dish", { id: dish.id })} style={({ pressed }) => [st.card, { width: 272, borderRadius: 26, opacity: pressed ? 0.94 : 1 }]}>
      <View>
        <DishImage dish={dish} style={{ height: 152, borderRadius: 20 }} emojiSize={56} />
        {dish.isBestseller && <View style={[st.badge, { backgroundColor: brand }]}><T w={700} size={11} color={C.white}>Bestseller</T></View>}
        <Pressable onPress={() => toggle(dish.id)} hitSlop={10} style={{ position: "absolute", right: 12, top: 12 }} accessibilityLabel="Save">
          <Icon name="heart" size={25} color={fav ? brand : C.white} fill={fav ? brand : "rgba(0,0,0,.18)"} />
        </Pressable>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, paddingHorizontal: 8, paddingTop: 10, paddingBottom: 6 }}>
        <View style={{ flex: 1 }}>
          <T w={700} size={15} numberOfLines={1}>{dish.name}</T>
          <T size={12} color={C.mute} numberOfLines={1}>
            {dish.rating ? <T w={700} size={12}><Text style={{ color: C.star }}>★</Text> {dish.rating.toFixed(1)} </T> : null}
            {dish.rating ? `(${dish.ratingCount}+) · ` : ""}{dish.isVeg ? "Veg" : "Non-veg"}
          </T>
        </View>
        <T w={800} size={15} num>{rupee(dish.price)}</T>
        {open && dish.isAvailable && <AddButton dish={dish} small />}
      </View>
    </Pressable>
  );
}

/** List row (search): name, price, description; photo with ADD. */
export function DishRow({ dish, open }: { dish: Dish; open: boolean }) {
  const nav = useNavigation<Nav>();
  const off = !dish.isAvailable || !open;
  return (
    <Pressable onPress={() => nav.navigate("Dish", { id: dish.id })} style={{ flexDirection: "row", gap: 12, paddingVertical: 18, borderBottomWidth: 1, borderColor: C.line, borderStyle: "dashed", opacity: dish.isAvailable ? 1 : 0.6 }}>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <VegMark veg={dish.isVeg} />
          {dish.isBestseller && <T w={700} size={11} color={C.coralInk}>★ Bestseller</T>}
        </View>
        <T w={700} size={16} style={{ marginTop: 6 }}>{dish.name}</T>
        <T w={600} size={15} num style={{ marginTop: 2 }}>{rupee(dish.price)}</T>
        {!!dish.description && <T size={13} color={C.mute} numberOfLines={2} style={{ marginTop: 6, lineHeight: 19 }}>{dish.description}</T>}
      </View>
      <View style={{ width: 118, alignItems: "center" }}>
        <DishImage dish={dish} style={{ width: 118, height: 106, borderRadius: 18 }} />
        <View style={{ marginTop: -18 }}>{off ? <View style={st.naSmall}><T w={700} size={11} color={C.mute}>Not available</T></View> : <AddButton dish={dish} />}</View>
      </View>
    </Pressable>
  );
}

const st = StyleSheet.create({
  card: { backgroundColor: C.white, borderRadius: 22, padding: 8, ...shadow(4, 18, 0.07) },
  na: { position: "absolute", left: 8, right: 8, bottom: 8, borderRadius: 999, backgroundColor: "rgba(0,0,0,.7)", paddingVertical: 4, alignItems: "center" },
  naSmall: { height: 36, paddingHorizontal: 10, borderRadius: 10, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, justifyContent: "center" },
  badge: { position: "absolute", left: 12, top: 12, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
});
