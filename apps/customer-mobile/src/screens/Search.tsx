import { useRoute, type RouteProp } from "@react-navigation/native";
import { useEffect, useMemo, useState } from "react";
import { FlatList, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DishRow } from "../components/Dish";
import { Icon } from "../components/Icon";
import { Chip, Empty, T } from "../components/UI";
import { useHotel } from "../lib/hotel";
import { useMenu } from "../lib/menu";
import { getJSON, setJSON } from "../lib/store";
import { C, F } from "../lib/theme";
import type { TabParams } from "../nav";

/** Search the whole menu by dish name, description or category. */
export function SearchScreen() {
  const route = useRoute<RouteProp<TabParams, "Search">>();
  const insets = useSafeAreaInsets();
  const { menu } = useMenu();
  const { hotel } = useHotel();
  const [q, setQ] = useState(route.params?.q ?? "");
  const [veg, setVeg] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => { getJSON<string[]>("hotel.recentSearches", []).then(setRecent); }, []);
  function remember(term: string) {
    const t = term.trim();
    if (t.length < 2) return;
    const next = [t, ...recent.filter((r) => r.toLowerCase() !== t.toLowerCase())].slice(0, 6);
    setRecent(next); setJSON("hotel.recentSearches", next);
  }
  // A search the user paused on (with results) counts as a recent search.
  useEffect(() => {
    if (q.trim().length < 3) return;
    const t = setTimeout(() => remember(q), 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);
  const popular = useMemo(() => (menu ?? []).flatMap((c) => c.items).filter((d) => d.isBestseller && d.isAvailable).slice(0, 8).map((d) => d.name), [menu]);
  useEffect(() => { if (route.params?.t) setQ(route.params.q ?? ""); }, [route.params?.t, route.params?.q]);

  const results = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return (menu ?? []).flatMap((c) => c.items.map((d) => ({ d, hay: `${d.name} ${d.description ?? ""} ${c.name}`.toLowerCase() })))
      .filter(({ d, hay }) => (!veg || d.isVeg) && words.every((w) => hay.includes(w)))
      .map(({ d }) => d)
      .sort((a, b) => Number(b.isAvailable) - Number(a.isAvailable) || Number(b.isBestseller) - Number(a.isBestseller));
  }, [menu, q, veg]);

  return (
    <View style={{ flex: 1, backgroundColor: C.white, paddingTop: insets.top + 10 }}>
      <T w={900} size={26} style={{ paddingHorizontal: 20 }}>Search</T>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginHorizontal: 20, marginTop: 12, backgroundColor: C.soft, borderRadius: 999, paddingHorizontal: 18, height: 52 }}>
        <Icon name="search" color={C.ink2} />
        <TextInput value={q} onChangeText={setQ} onSubmitEditing={() => remember(q)} placeholder="Biryani, dosa, parotta…" placeholderTextColor={C.mute} autoFocus={!!route.params?.t && !route.params?.q} returnKeyType="search"
          style={{ flex: 1, fontFamily: F[500], fontSize: 15.5, color: C.ink }} />
        {!!q && <T w={700} color={C.mute} onPress={() => setQ("")}>Clear</T>}
      </View>
      <View style={{ flexDirection: "row", gap: 8, paddingHorizontal: 20, paddingTop: 12 }}>
        <Chip label="Veg only" on={veg} onPress={() => setVeg((v) => !v)} />
        <T size={13} color={C.mute} style={{ alignSelf: "center", marginLeft: 4 }}>{results.length} dishes</T>
      </View>
      <FlatList
        data={results}
        keyExtractor={(d) => d.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 140 }}
        ListHeaderComponent={!q.trim() ? (
          <View style={{ paddingTop: 16 }}>
            {!!recent.length && (
              <>
                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <T w={800} size={15}>Recent searches</T>
                  <T w={600} size={13} color={C.mute} onPress={() => { setRecent([]); setJSON("hotel.recentSearches", []); }}>Clear</T>
                </View>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10, marginBottom: 18 }}>
                  {recent.map((r) => <Chip key={r} label={`↺ ${r}`} onPress={() => setQ(r)} />)}
                </View>
              </>
            )}
            {!!popular.length && (
              <>
                <T w={800} size={15}>Popular right now</T>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10, marginBottom: 8 }}>
                  {popular.map((n) => <Chip key={n} label={`🔥 ${n}`} onPress={() => { setQ(n); remember(n); }} />)}
                </View>
              </>
            )}
            <T w={800} size={15} style={{ marginTop: 14 }}>All dishes</T>
          </View>
        ) : null}
        ListEmptyComponent={menu ? <Empty emoji="🔍" title={`Nothing found for "${q}"`} sub="Try another dish name." /> : null}
        renderItem={({ item }) => <DishRow dish={item} open={hotel?.open ?? true} />}
      />
    </View>
  );
}
