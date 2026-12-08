/**
 * Customer app (Expo / React Native) — same backend as the website.
 * Welcome → Home → Dish → My Cart → Payment → Order Confirmed → live tracking.
 * Hotel name, colour, photos, menu and offers all come from Admin → Settings / Menu, so nothing here needs editing per hotel.
 */
import {
  Urbanist_400Regular, Urbanist_500Medium, Urbanist_600SemiBold, Urbanist_700Bold, Urbanist_800ExtraBold, Urbanist_900Black, useFonts,
} from "@expo-google-fonts/urbanist";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { DefaultTheme, NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { PayProvider } from "./src/components/Pay";
import { TabBar } from "./src/components/TabBar";
import { ToastProvider } from "./src/components/Toast";
import { loadTokens } from "./src/lib/api";
import { CartProvider } from "./src/lib/cart";
import { FavProvider } from "./src/lib/favs";
import { HotelProvider } from "./src/lib/hotel";
import { SessionProvider } from "./src/lib/session";
import { getJSON } from "./src/lib/store";
import { C } from "./src/lib/theme";
import type { RootParams, TabParams } from "./src/nav";
import { CartScreen } from "./src/screens/Cart";
import { CategoryScreen } from "./src/screens/Category";
import { CheckoutScreen } from "./src/screens/Checkout";
import { DishScreen } from "./src/screens/Dish";
import { HomeScreen } from "./src/screens/Home";
import { LoginScreen } from "./src/screens/Login";
import { OrdersScreen } from "./src/screens/Orders";
import { ProfileScreen } from "./src/screens/Profile";
import { SavedScreen } from "./src/screens/Saved";
import { SearchScreen } from "./src/screens/Search";
import { TrackScreen } from "./src/screens/Track";
import { WELCOMED, WelcomeScreen } from "./src/screens/Welcome";

SplashScreen.preventAutoHideAsync().catch(() => {});

const Stack = createNativeStackNavigator<RootParams>();
const Tab = createBottomTabNavigator<TabParams>();

function Tabs() {
  return (
    <Tab.Navigator tabBar={(p) => <TabBar {...p} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: C.white } }}>
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Cart" component={CartScreen} />
      <Tab.Screen name="Search" component={SearchScreen} />
      <Tab.Screen name="Saved" component={SavedScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
}

const theme = { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: C.white } };

export default function App() {
  const [fonts] = useFonts({ Urbanist_400Regular, Urbanist_500Medium, Urbanist_600SemiBold, Urbanist_700Bold, Urbanist_800ExtraBold, Urbanist_900Black });
  const [boot, setBoot] = useState<{ welcomed: boolean } | null>(null);

  useEffect(() => {
    Promise.all([loadTokens(), getJSON<boolean>(WELCOMED, false)]).then(([, welcomed]) => setBoot({ welcomed }));
  }, []);
  const ready = fonts && !!boot;
  useEffect(() => { if (ready) SplashScreen.hideAsync().catch(() => {}); }, [ready]);
  if (!ready) return null;

  return (
    <SafeAreaProvider>
      <SessionProvider>
        <CartProvider>
          <HotelProvider>
            <FavProvider>
              <ToastProvider>
                <PayProvider>
                  <NavigationContainer theme={theme}>
                    <StatusBar style="dark" />
                    <Stack.Navigator initialRouteName={boot.welcomed ? "Tabs" : "Welcome"} screenOptions={{ headerShown: false, animation: "slide_from_right", contentStyle: { backgroundColor: C.white } }}>
                      <Stack.Screen name="Welcome" component={WelcomeScreen} options={{ animation: "fade" }} />
                      <Stack.Screen name="Tabs" component={Tabs} />
                      <Stack.Screen name="Category" component={CategoryScreen} />
                      <Stack.Screen name="Dish" component={DishScreen} />
                      <Stack.Screen name="Checkout" component={CheckoutScreen} />
                      <Stack.Screen name="Orders" component={OrdersScreen} />
                      <Stack.Screen name="Track" component={TrackScreen} />
                      <Stack.Screen name="Login" component={LoginScreen} options={{ animation: "slide_from_bottom" }} />
                    </Stack.Navigator>
                  </NavigationContainer>
                </PayProvider>
              </ToastProvider>
            </FavProvider>
          </HotelProvider>
        </CartProvider>
      </SessionProvider>
    </SafeAreaProvider>
  );
}
