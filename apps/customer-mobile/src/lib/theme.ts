import { Platform, type ViewStyle } from "react-native";

export const C = {
  ink: "#1E1B18",
  ink2: "#4A4440",
  mute: "#6B635C",
  line: "#ECE5DC",
  paper: "#FBF8F3",
  soft: "#F6F4F2",
  ok: "#0F8A4B",
  veg: "#0F8A4B",
  nonveg: "#B3261E",
  gold: "#F0A500",
  star: "#F59E0B",
  night: "#141414",
  coralInk: "#B4470B",
  white: "#FFFFFF",
  black: "#000000",
};

export const DEFAULT_BRAND = "#E23744";

/** "#E23744" + 0.1 → "rgba(226,55,68,0.1)" */
export function alpha(hex: string, a: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return `rgba(226,55,68,${a})`;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Soft drop shadow that looks the same on iOS and Android. */
export function shadow(y = 4, blur = 18, opacity = 0.07): ViewStyle {
  return Platform.select<ViewStyle>({
    ios: { shadowColor: "#000", shadowOffset: { width: 0, height: y }, shadowOpacity: opacity, shadowRadius: blur / 2 },
    default: { elevation: Math.max(1, Math.round(y + blur / 6)), shadowColor: "#000" },
  })!;
}

/** Urbanist families by weight (Android ignores fontWeight for custom fonts, so each weight is its own family). */
export const F = {
  400: "Urbanist_400Regular",
  500: "Urbanist_500Medium",
  600: "Urbanist_600SemiBold",
  700: "Urbanist_700Bold",
  800: "Urbanist_800ExtraBold",
  900: "Urbanist_900Black",
} as const;
export type Weight = keyof typeof F;

/** Soft background for dishes without a photo, stable per dish. */
const TINTS = ["#FBEAE3", "#F6EFDF", "#EEF3E6", "#F8EBDD", "#F3E9F0", "#EAF0F5", "#FBF0DA"];
export function tintFor(key: string): string {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return TINTS[h % TINTS.length];
}
