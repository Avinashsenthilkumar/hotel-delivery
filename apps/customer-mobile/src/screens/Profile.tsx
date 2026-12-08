import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { useCallback, useState } from "react";
import { Alert, Linking, Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AddressSheet } from "../components/AddressSheet";
import { Icon, type IconName } from "../components/Icon";
import { OtpLogin } from "../components/OtpLogin";
import { useToast } from "../components/Toast";
import { Btn, Soft, T, s as ui } from "../components/UI";
import { api, msg } from "../lib/api";
import { useHotel } from "../lib/hotel";
import { useSession } from "../lib/session";
import { telUrl } from "../lib/format";
import { C, alpha } from "../lib/theme";
import type { Address } from "../lib/types";
import type { Nav } from "../nav";

/** Profile: name, saved addresses, orders, call the hotel, log out. */
export function ProfileScreen() {
  const nav = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { user, signOut } = useSession();
  const { hotel, brand } = useHotel();
  const [addrs, setAddrs] = useState<Address[]>([]);
  const [name, setName] = useState("");
  const [sheet, setSheet] = useState(false);
  const load = useCallback(() => {
    if (!user) return;
    api<Address[]>("/addresses").then(setAddrs).catch(() => {});
    api<{ name: string | null }>("/auth/me").then((m) => setName(m.name ?? "")).catch(() => {});
  }, [user]);
  useFocusEffect(load);

  if (!user)
    return (
      <ScrollView style={{ flex: 1, backgroundColor: C.white }} contentContainerStyle={{ padding: 20, paddingTop: insets.top + 24, paddingBottom: 140 }} keyboardShouldPersistTaps="handled">
        <OtpLogin title="Welcome!" subtitle="Log in to order, track deliveries and save addresses." />
      </ScrollView>
    );

  const link = (icon: IconName, label: string, onPress: () => void) => (
    <Pressable onPress={onPress} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 15 }}>
      <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: alpha(brand, 0.1), alignItems: "center", justifyContent: "center" }}><Icon name={icon} color={brand} size={19} /></View>
      <T w={600} size={15} style={{ flex: 1 }}>{label}</T>
      <Icon name="next" size={16} color={C.mute} />
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: C.white }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: 150 }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: "center" }}>
          <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: brand, alignItems: "center", justifyContent: "center" }}>
            <T w={900} size={32} color={C.white}>{(name || "You").trim().slice(0, 1).toUpperCase()}</T>
          </View>
          <T w={800} size={20} style={{ marginTop: 10 }}>{name || "Your profile"}</T>
          <T size={13.5} color={C.mute} num>+91 {user.phone}</T>
        </View>

        <Soft style={{ margin: 16 }}>
          <T style={[ui.label, { marginTop: 0 }]}>Your name</T>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <TextInput style={[ui.input, { flex: 1 }]} value={name} onChangeText={setName} placeholder="Your name" placeholderTextColor={C.mute} maxLength={60} />
            <Pressable disabled={!name.trim()} onPress={async () => { try { await api("/auth/me", { method: "PATCH", body: { name: name.trim() } }); toast("Name saved"); } catch (e) { toast(msg(e, "Couldn't save")); } }}
              style={{ backgroundColor: C.black, borderRadius: 16, paddingHorizontal: 18, justifyContent: "center", opacity: name.trim() ? 1 : 0.4 }}>
              <T w={700} color={C.white}>Save</T>
            </Pressable>
          </View>
        </Soft>

        <Soft style={{ marginHorizontal: 16 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <T w={800} size={15.5}>Saved addresses</T>
            <Pressable onPress={() => setSheet(true)} hitSlop={8}><T w={700} size={13.5} color={brand}>+ Add</T></Pressable>
          </View>
          {!addrs.length && <T size={13} color={C.mute} style={{ marginTop: 6 }}>No saved addresses yet.</T>}
          {addrs.map((a) => (
            <View key={a.id} style={{ flexDirection: "row", gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderColor: C.line }}>
              <View style={{ flex: 1 }}><T w={700} size={14}>{a.label}</T><T size={13} color={C.mute}>{a.house}, {a.area}</T></View>
              <Pressable hitSlop={8} onPress={() => Alert.alert("Delete address?", `${a.house}, ${a.area}`, [{ text: "Keep" }, { text: "Delete", style: "destructive", onPress: async () => { await api(`/addresses/${a.id}`, { method: "DELETE" }).catch(() => {}); setAddrs((l) => l.filter((x) => x.id !== a.id)); } }])}>
                <T w={700} size={13} color={C.coralInk}>Delete</T>
              </Pressable>
            </View>
          ))}
        </Soft>

        <View style={{ marginHorizontal: 16, marginTop: 16, paddingHorizontal: 16, backgroundColor: C.soft, borderRadius: 24 }}>
          {link("receipt", "My orders", () => nav.navigate("Orders"))}
          {link("heart", "Saved dishes", () => nav.navigate("Tabs", { screen: "Saved" }))}
          {!!hotel?.phone && link("phone", `Call ${hotel.name}`, () => Linking.openURL(telUrl(hotel.phone!)))}
        </View>
        {!!hotel && <T size={12} color={C.mute} style={{ textAlign: "center", marginTop: 16, paddingHorizontal: 30 }}>{hotel.name} · {hotel.hours}{"\n"}{hotel.address}</T>}

        <Btn tone="outline" style={{ marginHorizontal: 16, marginTop: 20 }} icon="logout" title="Log out" onPress={() => Alert.alert("Log out?", undefined, [{ text: "Stay" }, { text: "Log out", style: "destructive", onPress: () => { signOut(); } }])} />
      </ScrollView>
      <AddressSheet open={sheet} onClose={() => { setSheet(false); load(); }} needFullAddress />
    </View>
  );
}
