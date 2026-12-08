import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { T } from "./UI";
import { C } from "../lib/theme";

const Ctx = createContext<(m: string) => void>(() => {});

/** Small black message at the top, gone after 2.6 s. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [text, setText] = useState<string | null>(null);
  const a = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const insets = useSafeAreaInsets();
  const show = useCallback((m: string) => {
    setText(m);
    if (timer.current) clearTimeout(timer.current);
    Animated.spring(a, { toValue: 1, useNativeDriver: true, friction: 8 }).start();
    timer.current = setTimeout(() => Animated.timing(a, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => setText(null)), 2600);
  }, [a]);
  return (
    <Ctx.Provider value={show}>
      {children}
      {text && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: "center", paddingTop: insets.top + 8 }]}>
          <Animated.View style={{ backgroundColor: C.black, borderRadius: 999, paddingHorizontal: 18, paddingVertical: 11, maxWidth: "88%", opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [-20, 0] }) }] }}>
            <T w={700} size={14} color={C.white} numberOfLines={2}>{text}</T>
          </Animated.View>
        </View>
      )}
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
