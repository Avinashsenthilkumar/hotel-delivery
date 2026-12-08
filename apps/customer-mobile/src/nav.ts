import type { NavigatorScreenParams } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";

export type TabParams = {
  Home: undefined;
  Cart: undefined;
  Search: { q?: string; t?: number } | undefined;
  Saved: undefined;
  Profile: undefined;
};

export type RootParams = {
  Welcome: undefined;
  Tabs: NavigatorScreenParams<TabParams> | undefined;
  Category: { id: string };
  Dish: { id: string };
  Checkout: undefined;
  Orders: undefined;
  Track: { id: string; placed?: boolean };
  Login: undefined;
};

export type Nav = NativeStackNavigationProp<RootParams>;
