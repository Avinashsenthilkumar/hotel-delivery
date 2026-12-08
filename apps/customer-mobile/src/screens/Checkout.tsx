import { useNavigation } from "@react-navigation/native";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AddressSheet } from "../components/AddressSheet";
import { BillDetails } from "../components/BillDetails";
import { Icon } from "../components/Icon";
import { LiveMap } from "../components/LiveMap";
import { OtpLogin } from "../components/OtpLogin";
import { usePay, type PlaceResult } from "../components/Pay";
import { useToast } from "../components/Toast";
import { Btn, Chip, Note, PageTop, Soft, T, s as ui } from "../components/UI";
import { api, msg } from "../lib/api";
import { useBill } from "../lib/bill";
import { success } from "../lib/haptics";
import { useCart } from "../lib/cart";
import { useHotel } from "../lib/hotel";
import { useSession } from "../lib/session";
import { rupee } from "../lib/format";
import { C, shadow } from "../lib/theme";
import type { Nav } from "../nav";

const TIPS = [0, 2000, 3000, 5000];

/** Payment: pay method, delivery address on the map, cooking note, tip, terms, total → Place Order. */
export function CheckoutScreen() {
  const nav = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const payOnline = usePay();
  const { user } = useSession();
  const { hotel, brand } = useHotel();
  const { items, count, spot, coupon, tip, setTip, note, setNote, reset, ready } = useCart();
  const { bill, err, requote } = useBill();
  const [pay, setPay] = useState<"ONLINE" | "COD">("ONLINE");
  const [agree, setAgree] = useState(false);
  const [details, setDetails] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => { if (ready && !count && !busy) nav.goBack(); }, [ready, count, busy, nav]);
  useEffect(() => {
    if (hotel && !hotel.onlineEnabled) setPay("COD");
    if (hotel && !hotel.codEnabled) setPay("ONLINE");
  }, [hotel]);
  useEffect(() => { if (user && !spot?.addressId) setSheet(true); }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  async function place() {
    if (!spot?.addressId) { setSheet(true); return; }
    if (!bill) return;
    setBusy(true); setProblem(null);
    try {
      const r = await api<PlaceResult>("/orders", { body: { addressId: spot.addressId, items, couponCode: coupon, paymentMethod: pay, expectedTotal: bill.total, tip, instructions: note || null } });
      if (r.payment) {
        const res = await payOnline(r.orderId, r.payment).catch(() => "dismissed" as const);
        if (res === "dismissed") toast("Payment not completed — you can retry from the order page");
      }
      success();
      reset();
      nav.reset({ index: 1, routes: [{ name: "Tabs", params: { screen: "Home" } }, { name: "Track", params: { id: r.orderId, placed: true } }] });
    } catch (e) {
      setProblem(msg(e, "Couldn't place the order"));
      requote();
    } finally { setBusy(false); }
  }

  if (!user)
    return (
      <View style={{ flex: 1, backgroundColor: C.white }}>
        <PageTop title="Payment" cart={false} />
        <ScrollView contentContainerStyle={{ padding: 20 }} keyboardShouldPersistTaps="handled"><OtpLogin title="Log in to order" /></ScrollView>
      </View>
    );

  const blockers = bill?.blockers ?? [];
  const canPlace = !!bill && !blockers.length && agree && !!spot?.addressId && hotel?.open !== false && !busy;
  const option = (k: "ONLINE" | "COD", title: string, sub: string, badges?: string[]) => (
    <Pressable key={k} onPress={() => setPay(k)} accessibilityRole="radio" accessibilityState={{ checked: pay === k }} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 }}>
      <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: pay === k ? brand : C.line, alignItems: "center", justifyContent: "center" }}>
        {pay === k && <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: brand }} />}
      </View>
      <View style={{ flex: 1 }}><T w={600} size={16}>{title}</T><T size={12.5} color={C.mute}>{sub}</T></View>
      {badges?.map((b) => <View key={b} style={{ borderWidth: 1, borderColor: C.line, borderRadius: 6, paddingHorizontal: 5, paddingVertical: 2 }}><T w={900} size={10} color={C.ink2}>{b}</T></View>)}
    </Pressable>
  );
  const problems = [...blockers, problem, err].filter((x): x is string => !!x);

  return (
    <View style={{ flex: 1, backgroundColor: C.white }}>
      <PageTop title="Payment" cart={false} />
      <ScrollView contentContainerStyle={{ paddingBottom: 230 + insets.bottom }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={{ paddingHorizontal: 20 }} accessibilityRole="radiogroup">
          {hotel?.onlineEnabled !== false && option("ONLINE", "UPI / Cards / Netbanking", "GPay, PhonePe, Paytm, any card — secured by Razorpay", ["UPI", "VISA", "RuPay"])}
          {hotel?.codEnabled !== false && option("COD", "Cash on Delivery", "Pay the delivery partner by cash or UPI")}
        </View>

        <Soft style={{ marginHorizontal: 16, marginTop: 12, padding: 16 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Icon name="pin" /><T w={700} size={16}>Delivery Address</T></View>
            <Pressable onPress={() => setSheet(true)} hitSlop={8}><T w={700} size={13.5} color={brand}>{spot?.addressId ? "Change" : "Add"}</T></Pressable>
          </View>
          {spot?.addressId ? (
            <>
              <LiveMap
                points={[{ id: "home", lat: spot.lat, lng: spot.lng, kind: "home" }, ...(hotel ? [{ id: "hotel", lat: hotel.lat, lng: hotel.lng, kind: "hotel" as const }] : [])]}
                fitKey={`${spot.lat},${spot.lng}`} style={{ height: 150, borderRadius: 18, marginTop: 12 }} />
              <T size={13.5} color={C.ink2} style={{ marginTop: 10 }}>{spot.label}</T>
              {bill?.hasAddress && <T size={12.5} color={C.mute}>{bill.distanceKm.toFixed(1)} km from {hotel?.name}</T>}
            </>
          ) : (
            <Pressable onPress={() => setSheet(true)} style={{ marginTop: 12, height: 140, borderRadius: 18, borderWidth: 2, borderStyle: "dashed", borderColor: C.line, alignItems: "center", justifyContent: "center" }}>
              <T w={700} color={C.mute}>+ Set your delivery address on the map</T>
            </Pressable>
          )}
        </Soft>

        <View style={{ marginHorizontal: 16, marginTop: 16 }}>
          <TextInput style={ui.input} placeholder="Cooking instructions (e.g. less spicy)" placeholderTextColor={C.mute} value={note} onChangeText={setNote} maxLength={200} />
          <T w={700} size={14} style={{ marginTop: 18, marginLeft: 4 }}>Tip your delivery partner <T size={14} color={C.mute}>· 100% goes to him</T></T>
          <View style={{ flexDirection: "row", gap: 8, marginTop: 10, marginLeft: 4 }}>
            {TIPS.map((t) => <Chip key={t} label={t ? rupee(t) : "No tip"} on={tip === t} onPress={() => setTip(t)} />)}
          </View>
          <Pressable onPress={() => setAgree((a) => !a)} accessibilityRole="checkbox" accessibilityState={{ checked: agree }} style={{ flexDirection: "row", gap: 12, marginTop: 20, marginHorizontal: 4 }}>
            <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: agree ? brand : C.line, backgroundColor: agree ? brand : C.white, alignItems: "center", justifyContent: "center", marginTop: 1 }}>
              {agree && <Icon name="check" size={14} color={C.white} stroke={3} />}
            </View>
            <T size={13.5} color={C.mute} style={{ flex: 1, lineHeight: 19 }}>I agree to the terms of use, the cancellation policy (cancel only before the hotel accepts) and the privacy policy.</T>
          </Pressable>
        </View>

        {!!problems.length && <View style={{ marginHorizontal: 16, marginTop: 14, gap: 6 }}>{problems.map((p) => <Note key={p} text={p} />)}</View>}
      </ScrollView>

      <View style={[{ position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: C.white, paddingHorizontal: 16, paddingTop: 10, paddingBottom: insets.bottom + 14, borderTopLeftRadius: 28, borderTopRightRadius: 28 }, shadow(-8, 30, 0.1)]}>
        <Soft style={{ padding: 16, marginBottom: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <View>
              <T w={700} size={16}>Total Amount</T>
              <Pressable onPress={() => setDetails((v) => !v)} hitSlop={6}><T size={13} color={C.mute} style={{ textDecorationLine: "underline" }}>{details ? "Hide price details" : "See price details"}</T></Pressable>
            </View>
            <T w={900} size={22} num>{bill ? rupee(bill.total) : "…"}</T>
          </View>
          {details && bill && <View style={{ marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderColor: C.line }}><BillDetails b={bill} gstRate={hotel?.gstRate} title="" /></View>}
        </Soft>
        <Btn busy={busy} disabled={spot?.addressId ? !canPlace : false} onPress={place}
          title={!spot?.addressId ? "Add delivery address" : !agree ? "Accept the terms to continue" : pay === "COD" ? "Place Order" : "Pay & Place Order"} />
      </View>

      <AddressSheet open={sheet} onClose={() => setSheet(false)} needFullAddress />
    </View>
  );
}
