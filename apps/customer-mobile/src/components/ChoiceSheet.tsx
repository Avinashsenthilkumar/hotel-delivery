import { useState } from "react";
import { Pressable, View } from "react-native";
import { Sheet } from "./Sheet";
import { Btn, T } from "./UI";
import { useHotel } from "../lib/hotel";
import { C, alpha } from "../lib/theme";

/** Pick a reason, then confirm (used for cancelling an order). */
export function ChoiceSheet({ open, onClose, title, subtitle, reasons, confirmLabel, onConfirm }: { open: boolean; onClose: () => void; title: string; subtitle?: string; reasons: string[]; confirmLabel: string; onConfirm: (reason: string) => Promise<void> }) {
  const { brand } = useHotel();
  const [pick, setPick] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      {!!subtitle && <T color={C.mute} style={{ marginBottom: 10 }}>{subtitle}</T>}
      <View style={{ gap: 8 }}>
        {reasons.map((r) => (
          <Pressable key={r} onPress={() => setPick(r)} style={{ borderRadius: 16, borderWidth: 1.5, borderColor: pick === r ? brand : C.line, backgroundColor: pick === r ? alpha(brand, 0.06) : C.white, padding: 14 }}>
            <T w={600}>{r}</T>
          </Pressable>
        ))}
      </View>
      <Btn tone="brand" style={{ marginTop: 16 }} disabled={!pick} busy={busy} title={confirmLabel}
        onPress={async () => { if (!pick) return; setBusy(true); try { await onConfirm(pick); } finally { setBusy(false); } }} />
    </Sheet>
  );
}
