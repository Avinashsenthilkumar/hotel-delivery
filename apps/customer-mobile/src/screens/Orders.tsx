import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { useCallback, useState } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { OtpLogin } from "../components/OtpLogin";
import { useToast } from "../components/Toast";
import { Empty, PageTop, Skeleton, Soft, T } from "../components/UI";
import { api } from "../lib/api";
import { useCart } from "../lib/cart";
import { useHotel } from "../lib/hotel";
import { loadMenu } from "../lib/menu";
import { useSession } from "../lib/session";
import { dateTime, rupee } from "../lib/format";
import { C } from "../lib/theme";
import type { OrderStatus } from "../lib/types";
import type { Nav } from "../nav";

interface Row { id: string; number: string; status: OrderStatus; label: string; total: number; createdAt: string; items: { name: string; qty: number; isVeg: boolean; menuItemId: string | null }[] }
const BAD: OrderStatus[] = ["CANCELLED", "REJECTED", "PAYMENT_FAILED"];

/** Past and live orders, with Reorder (today's prices; anything off the menu is skipped). */
export function OrdersScreen() {
  const nav = useNavigation<Nav>();
  const { user } = useSession();
  const { brand } = useHotel();
  const { add } = useCart();
  const toast = useToast();
  const [orders, setOrders] = useState<Row[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(() => api<Row[]>("/orders").then(setOrders).catch(() => setOrders((o) => o ?? [])), []);
  useFocusEffect(useCallback(() => { if (user) load(); }, [user, load]));

  if (!user) return <View style={{ flex: 1, backgroundColor: C.white }}><PageTop title="My orders" /><ScrollView contentContainerStyle={{ padding: 20 }} keyboardShouldPersistTaps="handled"><OtpLogin title="Log in to see your orders" /></ScrollView></View>;

  async function reorder(o: Row) {
    const menu = await loadMenu().catch(() => []);
    const byId = new Map(menu.flatMap((c) => c.items).map((d) => [d.id, d]));
    let added = 0;
    o.items.forEach((i) => {
      const d = i.menuItemId ? byId.get(i.menuItemId) : undefined;
      if (d?.isAvailable) { add(d, i.qty); added += i.qty; }
    });
    toast(added ? "Added to cart" : "These dishes aren't available right now");
    if (added) nav.navigate("Tabs", { screen: "Cart" });
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.white }}>
      <PageTop title="My orders" />
      {!orders ? <View style={{ padding: 12, gap: 12 }}><Skeleton h={120} /><Skeleton h={120} /></View> : (
        <FlatList
          data={orders}
          keyExtractor={(o) => o.id}
          contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 40 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
          ListEmptyComponent={<Empty emoji="🧾" title="No orders yet" action="Order now" onAction={() => nav.navigate("Tabs", { screen: "Home" })} />}
          renderItem={({ item: o }) => (
            <Soft style={{ padding: 16 }}>
              <Pressable onPress={() => nav.navigate("Track", { id: o.id })}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <T w={800} size={14} num>#{o.number}</T>
                  <T w={700} size={12} color={o.status === "DELIVERED" ? C.ok : BAD.includes(o.status) ? C.coralInk : brand}>{o.label}</T>
                </View>
                <T size={13} color={C.mute} numberOfLines={2} style={{ marginTop: 4 }}>{o.items.map((i) => `${i.qty} × ${i.name}`).join(", ")}</T>
                <T size={13} color={C.mute} num style={{ marginTop: 4 }}>{dateTime(o.createdAt)} · {rupee(o.total)}</T>
              </Pressable>
              {o.status === "DELIVERED" && <Pressable onPress={() => reorder(o)} hitSlop={6} style={{ marginTop: 10 }}><T w={700} size={13.5} color={brand}>↻ Reorder</T></Pressable>}
            </Soft>
          )}
        />
      )}
    </View>
  );
}
