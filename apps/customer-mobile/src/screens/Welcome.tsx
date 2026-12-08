import { useNavigation } from "@react-navigation/native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { Pressable, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Btn, T } from "../components/UI";
import { useHotel } from "../lib/hotel";
import { useMenu } from "../lib/menu";
import { mediaSrc } from "../lib/media";
import { setJSON } from "../lib/store";
import { C, shadow } from "../lib/theme";
import type { Nav } from "../nav";

export const WELCOMED = "hotel.welcomed";

/** First-run welcome (red, big headline, round hero food photo, Get Started). Headline + photo come from Admin → Settings. */
export function WelcomeScreen() {
  const nav = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { hotel, brand } = useHotel();
  const { dishes } = useMenu();
  const hero = mediaSrc(dishes.find((d) => d.isBestseller && d.imageUrl)?.imageUrl ?? dishes.find((d) => d.imageUrl)?.imageUrl ?? hotel?.coverUrl);
  const name = hotel?.name ?? "";
  const headline = hotel?.tagline && hotel.tagline.length < 36 ? hotel.tagline : `Step into ${name || "great food"}`;
  const size = Math.min(width * 0.86, 380);

  function start(login: boolean) {
    setJSON(WELCOMED, true);
    nav.replace("Tabs", { screen: "Home" });
    if (login) nav.navigate("Login");
  }

  return (
    <View style={{ flex: 1, backgroundColor: brand }}>
      <StatusBar style="light" />
      <LinearGradient colors={["rgba(255,255,255,.18)", "rgba(255,255,255,0)", "rgba(0,0,0,.22)"]} locations={[0, 0.45, 1]} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }} />
      <T w={900} size={44} color={C.white} style={{ marginTop: insets.top + 40, paddingHorizontal: 24, textAlign: "center", lineHeight: 46, letterSpacing: -0.8 }}>{headline}</T>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <View style={[{ width: size, height: size, borderRadius: size / 2, overflow: "hidden", alignItems: "center", justifyContent: "center" }, hero ? shadow(30, 60, 0.35) : null]}>
          {hero ? <Image source={{ uri: hero }} style={{ width: "100%", height: "100%" }} contentFit="cover" transition={300} /> : <Text style={{ fontSize: 150 }}>🍔</Text>}
        </View>
      </View>
      <View style={{ paddingHorizontal: 24, paddingBottom: insets.bottom + 22, gap: 12 }}>
        <Btn tone="light" title="Get Started" onPress={() => start(false)} />
        <Pressable onPress={() => start(true)} style={{ height: 58, borderRadius: 999, borderWidth: 2, borderColor: "rgba(255,255,255,.85)", alignItems: "center", justifyContent: "center" }}>
          <T w={700} size={16.5} color={C.white}>I already have an account</T>
        </Pressable>
        <T size={12.5} color="rgba(255,255,255,.88)" style={{ textAlign: "center", lineHeight: 18, marginTop: 6 }}>
          By continuing you accept {name ? `${name}'s` : "our"} <T w={800} size={12.5} color={C.white}>Terms of Service</T> and <T w={800} size={12.5} color={C.white}>Privacy Policy</T>, to enjoy safe food delivery.
        </T>
      </View>
    </View>
  );
}
