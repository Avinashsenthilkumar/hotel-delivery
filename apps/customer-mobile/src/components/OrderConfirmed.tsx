import { Modal, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle as SC, G, Path, Rect } from "react-native-svg";
import { Icon } from "./Icon";
import { Btn, T } from "./UI";
import { useHotel } from "../lib/hotel";
import { C, shadow } from "../lib/theme";

/** Full-screen "Order Confirmed" moment right after placing an order (gift box + tick). */
export function OrderConfirmed({ open, number, cod, onTrack, onHome }: { open: boolean; number: string; cod: boolean; onTrack: () => void; onHome: () => void }) {
  const { hotel, brand } = useHotel();
  const insets = useSafeAreaInsets();
  const bits: [number, number, number][] = [[30, 30, 0], [170, 40, 25], [50, 120, -20], [160, 125, 40], [100, 12, 10], [20, 80, 60], [182, 92, -35]];
  return (
    <Modal visible={open} animationType="fade" onRequestClose={onTrack}>
      <View style={{ flex: 1, backgroundColor: C.white, paddingTop: insets.top + 30, paddingBottom: insets.bottom + 18, paddingHorizontal: 24 }}>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <Svg width={230} height={196} viewBox="0 0 200 170">
            <G fill={brand}>
              {bits.map(([x, y, r], i) => <Rect key={i} x={x} y={y} width={7} height={3} rx={1.5} transform={`rotate(${r} ${x} ${y})`} opacity={0.75} />)}
              <SC cx={140} cy={20} r={3} opacity={0.6} /><SC cx={64} cy={10} r={2.5} opacity={0.5} /><SC cx={186} cy={60} r={2.5} opacity={0.5} />
            </G>
            <Path d="M58 72h84v62a8 8 0 0 1-8 8H66a8 8 0 0 1-8-8z" fill={brand} />
            <Path d="M58 72h84v12H58z" fill="#000" opacity={0.18} />
            <Path d="M50 56l46-14 50 10-6 24-90 0z" fill={brand} />
            <Path d="M92 42h16v100H92z" fill="#fff" opacity={0.9} />
            <Path d="M100 42c-14-22-38-14-28 0 6 7 20 4 28 0zm0 0c14-22 38-14 28 0-6 7-20 4-28 0z" fill="none" stroke={brand} strokeWidth={6} strokeLinejoin="round" />
          </Svg>
          <T w={900} size={30} style={{ marginTop: 22 }}>Order Confirmed</T>
          <T size={15} color={C.mute} style={{ marginTop: 8, textAlign: "center", lineHeight: 22, maxWidth: 300 }}>
            Order #{number.slice(-4)} is placed. {hotel?.name ?? "The hotel"} will accept it in a moment{cod ? " — pay the delivery partner when it arrives." : "."}
          </T>
          <View style={[{ marginTop: 30, width: 58, height: 58, borderRadius: 29, backgroundColor: brand, alignItems: "center", justifyContent: "center" }, shadow(10, 24, 0.3), { shadowColor: brand }]}>
            <Icon name="check" color={C.white} size={28} stroke={3} />
          </View>
        </View>
        <Btn title="Track my order" onPress={onTrack} />
        <Pressable onPress={onHome} style={{ paddingVertical: 14, alignItems: "center" }}><T w={700} size={15} color={C.ink2}>Back to Home</T></Pressable>
      </View>
    </Modal>
  );
}
