import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import { useMemo, useState } from "react";
import { FlatList, View, useWindowDimensions } from "react-native";
import { DishCard } from "../components/Dish";
import { Chip, Empty, PageTop, Skeleton } from "../components/UI";
import { useHotel } from "../lib/hotel";
import { useMenu } from "../lib/menu";
import { C } from "../lib/theme";
import type { Nav, RootParams } from "../nav";

/** One category as a 2-column grid, with Veg / Bestseller filters. */
export function CategoryScreen() {
  const nav = useNavigation<Nav>();
  const { id } = useRoute<RouteProp<RootParams, "Category">>().params;
  const { width } = useWindowDimensions();
  const { menu, category } = useMenu();
  const { hotel } = useHotel();
  const [veg, setVeg] = useState(false);
  const [best, setBest] = useState(false);
  const c = category(id);
  const items = useMemo(() => (c?.items ?? []).filter((d) => (!veg || d.isVeg) && (!best || d.isBestseller)), [c, veg, best]);
  const w = (width - 40 - 12) / 2;
  const open = hotel?.open ?? true;

  return (
    <View style={{ flex: 1, backgroundColor: C.white }}>
      <PageTop title={c?.name ?? "Menu"} sub={c ? `${c.items.length} dishes` : null} />
      {!menu ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12, padding: 20 }}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} h={210} style={{ width: w }} />)}</View>
      ) : !c ? (
        <Empty emoji="🍽️" title="This category isn't on the menu any more" action="Back to menu" onAction={() => nav.goBack()} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(d) => d.id}
          numColumns={2}
          columnWrapperStyle={{ gap: 12, paddingHorizontal: 20 }}
          contentContainerStyle={{ gap: 12, paddingBottom: 40 }}
          ListHeaderComponent={<View style={{ flexDirection: "row", gap: 8, paddingHorizontal: 20, paddingBottom: 4 }}><Chip label="Veg only" on={veg} onPress={() => setVeg((v) => !v)} /><Chip label="★ Bestsellers" on={best} onPress={() => setBest((v) => !v)} /></View>}
          ListEmptyComponent={<Empty emoji="🥗" title="No dishes match" sub="Try removing a filter." />}
          renderItem={({ item }) => <DishCard dish={item} open={open} sub={item.isVeg ? "Veg" : "Non-veg"} width={w} />}
        />
      )}
    </View>
  );
}
