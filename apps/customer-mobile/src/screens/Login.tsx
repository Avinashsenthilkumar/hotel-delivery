import { useNavigation } from "@react-navigation/native";
import { ScrollView, View } from "react-native";
import { OtpLogin } from "../components/OtpLogin";
import { PageTop } from "../components/UI";
import { useHotel } from "../lib/hotel";
import { C } from "../lib/theme";
import type { Nav } from "../nav";

export function LoginScreen() {
  const nav = useNavigation<Nav>();
  const { hotel } = useHotel();
  return (
    <View style={{ flex: 1, backgroundColor: C.white }}>
      <PageTop title="" cart={false} />
      <ScrollView contentContainerStyle={{ padding: 20 }} keyboardShouldPersistTaps="handled">
        <OtpLogin title={`Welcome back${hotel ? ` to ${hotel.name}` : ""}`} onDone={() => (nav.canGoBack() ? nav.goBack() : nav.navigate("Tabs", { screen: "Home" }))} />
      </ScrollView>
    </View>
  );
}
