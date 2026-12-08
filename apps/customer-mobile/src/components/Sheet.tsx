import type { ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Circle, T } from "./UI";
import { C } from "../lib/theme";

/** Bottom sheet: dimmed backdrop, rounded white panel, title + close. */
export function Sheet({ open, onClose, title, children, scroll = true, scrollEnabled = true }: { open: boolean; onClose: () => void; title: string; children: ReactNode; scroll?: boolean; scrollEnabled?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, justifyContent: "flex-end" }}>
        <Pressable onPress={onClose} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: "rgba(20,17,15,.5)" }} accessibilityLabel="Close" />
        <View style={{ maxHeight: "92%", backgroundColor: C.white, borderTopLeftRadius: 30, borderTopRightRadius: 30, paddingTop: 10 }}>
          <View style={{ alignSelf: "center", width: 42, height: 5, borderRadius: 3, backgroundColor: C.line, marginBottom: 8 }} />
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingBottom: 8 }}>
            <T w={800} size={19} style={{ flex: 1 }}>{title}</T>
            <Circle icon="plus" label="Close" size={36} bg={C.soft} onPress={onClose} style={{ transform: [{ rotate: "45deg" }] }} />
          </View>
          {scroll ? (
            <ScrollView scrollEnabled={scrollEnabled} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 20 }}>{children}</ScrollView>
          ) : <View style={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 20 }}>{children}</View>}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
