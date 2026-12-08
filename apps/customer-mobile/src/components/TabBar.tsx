import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "./Icon";
import { T } from "./UI";
import { useCart } from "../lib/cart";
import { tap } from "../lib/haptics";
import { useHotel } from "../lib/hotel";
import { C, alpha, shadow } from "../lib/theme";

const ICONS: Record<string, { icon: IconName; label: string }> = {
  Home: { icon: "home", label: "Home" },
  Cart: { icon: "cart", label: "Cart" },
  Search: { icon: "search", label: "Search" },
  Saved: { icon: "heart", label: "Saved" },
  Profile: { icon: "user", label: "Profile" },
};

/** Floating pill tab bar — the active tab grows into an icon + label pill in the brand colour. */
export function TabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { count } = useCart();
  const { brand } = useHotel();
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingBottom: Math.max(14, insets.bottom + 6) }}>
      <View style={[{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: C.white, borderRadius: 999, padding: 8 }, shadow(10, 30, 0.14)]}>
        {state.routes.map((r, i) => {
          const on = state.index === i;
          const t = ICONS[r.name];
          const badge = r.name === "Cart" && count > 0 && !on;
          return (
            <Pressable key={r.key} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={t.label}
              onPress={() => {
                const e = navigation.emit({ type: "tabPress", target: r.key, canPreventDefault: true });
                if (!on && !e.defaultPrevented) { tap(); navigation.navigate(r.name); }
              }}
              style={{ height: 46, borderRadius: 999, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: on ? 16 : 0, width: on ? undefined : 46, backgroundColor: on ? alpha(brand, 0.1) : "transparent" }}>
              <Icon name={t.icon} size={21} color={on ? brand : C.ink2} />
              {on && <T w={700} size={14} color={brand}>{t.label}</T>}
              {badge && (
                <View style={{ position: "absolute", right: 2, top: 2, minWidth: 17, height: 17, borderRadius: 9, backgroundColor: brand, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 }}>
                  <T w={900} size={10} color={C.white}>{count}</T>
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
