import { useNavigation } from "@react-navigation/native";
import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type PressableProps, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "./Icon";
import { useCart } from "../lib/cart";
import { useHotel } from "../lib/hotel";
import { C, F, alpha, shadow, type Weight } from "../lib/theme";
import type { Nav } from "../nav";

/** Text in Urbanist at a given weight. */
export function T({ w = 500, size = 15, color = C.ink, num, style, ...p }: TextProps & { w?: Weight; size?: number; color?: string; num?: boolean; style?: StyleProp<TextStyle> }) {
  return <Text {...p} style={[{ fontFamily: F[w], fontSize: size, color }, num && { fontVariant: ["tabular-nums"] }, style]} />;
}

/** Big black pill button (the main action on every screen in the reference app). */
export function Btn({ title, onPress, disabled, busy, tone = "black", style, icon }: { title: string; onPress?: () => void; disabled?: boolean; busy?: boolean; tone?: "black" | "brand" | "light" | "outline"; style?: StyleProp<ViewStyle>; icon?: IconName }) {
  const { brand } = useHotel();
  const bg = tone === "black" ? C.black : tone === "brand" ? brand : tone === "light" ? "rgba(255,255,255,.92)" : "transparent";
  const fg = tone === "light" ? brand : tone === "outline" ? C.ink : C.white;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      style={({ pressed }) => [
        s.btn, { backgroundColor: bg, opacity: disabled ? 0.38 : pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.985 : 1 }] },
        tone === "outline" && { borderWidth: 1.5, borderColor: C.line },
        style,
      ]}
      accessibilityRole="button"
    >
      {busy ? <ActivityIndicator color={fg} /> : (
        <View style={s.row}>
          {icon && <Icon name={icon} color={fg} size={19} />}
          <T w={700} size={16.5} color={fg}>{title}</T>
        </View>
      )}
    </Pressable>
  );
}

/** Round icon button. */
export function Circle({ icon, onPress, bg = C.white, color = C.ink, size = 44, label, style, fill }: { icon: IconName; onPress?: () => void; bg?: string; color?: string; size?: number; label: string; style?: StyleProp<ViewStyle>; fill?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityLabel={label} hitSlop={6}
      style={({ pressed }) => [{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 }, bg === C.white && { borderWidth: 1, borderColor: C.line }, style]}>
      <Icon name={icon} color={color} size={size * 0.46} fill={fill} />
    </Pressable>
  );
}

export function VegMark({ veg, size = 15 }: { veg: boolean; size?: number }) {
  const c = veg ? C.veg : C.nonveg;
  return (
    <View accessibilityLabel={veg ? "Veg" : "Non-veg"} style={{ width: size, height: size, borderWidth: 1.5, borderColor: c, borderRadius: 3, alignItems: "center", justifyContent: "center" }}>
      {veg ? <View style={{ width: size * 0.48, height: size * 0.48, borderRadius: size, backgroundColor: c }} />
        : <View style={{ width: 0, height: 0, borderLeftWidth: size * 0.28, borderRightWidth: size * 0.28, borderBottomWidth: size * 0.46, borderLeftColor: "transparent", borderRightColor: "transparent", borderBottomColor: c }} />}
    </View>
  );
}

export function Chip({ label, on, onPress, style }: { label: string; on?: boolean; onPress?: () => void; style?: StyleProp<ViewStyle> }) {
  const { brand } = useHotel();
  return (
    <Pressable onPress={onPress} style={[s.chip, on ? { backgroundColor: brand, borderColor: brand } : null, style]}>
      <T w={700} size={13.5} color={on ? C.white : C.ink2}>{label}</T>
    </Pressable>
  );
}

/** Centered title, round back button, cart badge (like the reference app). */
export function PageTop({ title, sub, back = true, cart = true, right }: { title: string; sub?: string | null; back?: boolean; cart?: boolean; right?: ReactNode }) {
  const nav = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const { count } = useCart();
  const { brand } = useHotel();
  return (
    <View style={[s.top, { paddingTop: insets.top + 10 }]}>
      <View style={{ width: 48 }}>
        {back && <Circle icon="back" label="Back" onPress={() => (nav.canGoBack() ? nav.goBack() : nav.navigate("Tabs", { screen: "Home" }))} />}
      </View>
      <View style={{ flex: 1, alignItems: "center" }}>
        <T w={800} size={19} numberOfLines={1}>{title}</T>
        {!!sub && <T size={12} color={C.mute} numberOfLines={1}>{sub}</T>}
      </View>
      <View style={{ width: 48, alignItems: "flex-end" }}>
        {right ?? (cart ? (
          <Pressable onPress={() => nav.navigate("Tabs", { screen: "Cart" })} accessibilityLabel="Cart" hitSlop={8} style={{ padding: 8 }}>
            <Icon name="cart" size={24} />
            {count > 0 && <View style={[s.badge, { backgroundColor: brand }]}><T w={900} size={10} color={C.white}>{count}</T></View>}
          </Pressable>
        ) : null)}
      </View>
    </View>
  );
}

/** Rounded light-grey panel used for bill, address and order sections. */
export function Soft({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.soft, style]}>{children}</View>;
}

export function Card({ children, style, ...p }: PressableProps & { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <Pressable {...p} style={({ pressed }) => [s.card, { opacity: pressed ? 0.92 : 1 }, style]}>{children}</Pressable>;
}

export function Skeleton({ h, style }: { h: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ height: h, borderRadius: 24, backgroundColor: alpha(C.line, 0.7) }, style]} />;
}

export function Note({ text, tone = "brand" }: { text: string; tone?: "brand" | "ok" }) {
  const { brand } = useHotel();
  const c = tone === "ok" ? C.ok : brand;
  return <View style={{ backgroundColor: alpha(c, 0.1), borderRadius: 14, paddingHorizontal: 12, paddingVertical: 9 }}><T w={600} size={13} color={c}>{text}</T></View>;
}

export function Empty({ emoji, title, sub, action, onAction }: { emoji: string; title: string; sub?: string; action?: string; onAction?: () => void }) {
  return (
    <View style={{ alignItems: "center", paddingHorizontal: 32, paddingVertical: 70 }}>
      <Text style={{ fontSize: 58 }}>{emoji}</Text>
      <T w={800} size={18} style={{ marginTop: 10, textAlign: "center" }}>{title}</T>
      {!!sub && <T color={C.mute} style={{ marginTop: 4, textAlign: "center" }}>{sub}</T>}
      {!!action && <Btn title={action} onPress={onAction} style={{ marginTop: 22, alignSelf: "stretch" }} />}
    </View>
  );
}

export const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  btn: { height: 58, borderRadius: 999, alignItems: "center", justifyContent: "center", paddingHorizontal: 20 },
  chip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, borderWidth: 1, borderColor: C.line, backgroundColor: C.white },
  top: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingBottom: 12, backgroundColor: C.white },
  badge: { position: "absolute", right: 0, top: 0, minWidth: 18, height: 18, borderRadius: 9, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  soft: { backgroundColor: C.soft, borderRadius: 24, padding: 18 },
  card: { backgroundColor: C.white, borderRadius: 22, padding: 8, ...shadow(4, 18, 0.07) },
  input: { fontFamily: F[500], fontSize: 15.5, color: C.ink, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 13 },
  label: { fontFamily: F[700], fontSize: 13, color: C.ink2, marginTop: 14, marginBottom: 6 },
});
