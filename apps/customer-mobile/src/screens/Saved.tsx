import { useNavigation } from "@react-navigation/native";
import { FlatList, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DishCard } from "../components/Dish";
import { Empty, T } from "../components/UI";
import { useFavs } from "../lib/favs";
import { useHotel } from "../lib/hotel";
import { useMenu } from "../lib/menu";
import { C } from "../lib/theme";
import type { Nav } from "../nav";

/** Dishes saved with the heart. */
export function SavedScreen() {
  const nav = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { favs } = useFavs();
  const { dishes } = useMenu();
  const { hotel } = useHotel();
  const list = dishes.filter((d) => favs.includes(d.id));
  const w = (width - 40 - 12) / 2;
  return (
    <View style={{ flex: 1, backgroundColor: C.white, paddingTop: insets.top + 10 }}>
      <T w={900} size={26} style={{ paddingHorizontal: 20, paddingBottom: 12 }}>Saved dishes</T>
      <FlatList
        data={list}
        keyExtractor={(d) => d.id}
        numColumns={2}
        columnWrapperStyle={{ gap: 12, paddingHorizontal: 20 }}
        contentContainerStyle={{ gap: 12, paddingBottom: 140 }}
        ListEmptyComponent={<Empty emoji="❤️" title="Nothing saved yet" sub="Tap the heart on any dish to keep it here." action="Browse the menu" onAction={() => nav.navigate("Tabs", { screen: "Home" })} />}
        renderItem={({ item }) => <DishCard dish={item} open={hotel?.open ?? true} width={w} />}
      />
    </View>
  );
}
