import { useEffect, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { MapPicker } from "./MapPicker";
import { Sheet } from "./Sheet";
import { Btn, Chip, T, s as ui } from "./UI";
import { api, msg } from "../lib/api";
import { useCart } from "../lib/cart";
import { useHotel } from "../lib/hotel";
import { useSession } from "../lib/session";
import { roadKm, type Place } from "../lib/geo";
import { C, alpha } from "../lib/theme";
import type { Address } from "../lib/types";

/**
 * Where should we deliver? Saved addresses (logged in), or a new spot on the map.
 * Logged out: just a pin (enough for distance, fee and ETA). Logged in: pin + house no + landmark is saved.
 */
export function AddressSheet({ open, onClose, needFullAddress }: { open: boolean; onClose: () => void; needFullAddress?: boolean }) {
  const { user } = useSession();
  const { hotel, brand } = useHotel();
  const { spot, setSpot } = useCart();
  const [list, setList] = useState<Address[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [place, setPlace] = useState<Place | null>(null);
  const [house, setHouse] = useState("");
  const [landmark, setLandmark] = useState("");
  const [label, setLabel] = useState("Home");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [panning, setPanning] = useState(false); // finger on the map → don't scroll the sheet

  useEffect(() => {
    if (!open) return;
    setErr(null);
    if (user) api<Address[]>("/addresses").then((a) => { setList(a); setAdding(!a.length); }).catch(() => { setList([]); setAdding(true); });
    else { setList([]); setAdding(true); }
  }, [open, user]);

  const km = (p: { lat: number; lng: number }) => (hotel ? roadKm([hotel.lat, hotel.lng], [p.lat, p.lng]) : 0);
  const tooFar = place && hotel ? km(place) > hotel.maxDeliveryKm : false;
  const saveNeeded = !!user || !!needFullAddress;

  function choose(a: Address) {
    setSpot({ lat: a.lat, lng: a.lng, label: `${a.label} · ${a.house}, ${a.area}`, addressId: a.id });
    onClose();
  }

  async function confirm() {
    if (!place) return;
    if (!saveNeeded) { setSpot({ lat: place.lat, lng: place.lng, label: place.label }); onClose(); return; }
    setBusy(true); setErr(null);
    try {
      const area = [place.line1, place.area, place.city].filter(Boolean).join(", ") || place.label;
      const a = await api<Address>("/addresses", { body: { label, house: house.trim(), area, landmark: landmark.trim() || null, lat: place.lat, lng: place.lng } });
      setHouse(""); setLandmark("");
      choose(a);
    } catch (e) { setErr(msg(e, "Couldn't save the address")); }
    finally { setBusy(false); }
  }

  return (
    <Sheet open={open} onClose={onClose} scrollEnabled={!panning} title={adding ? "Set delivery location" : "Choose a delivery address"}>
      {!adding && (
        <View style={{ gap: 10 }}>
          {list?.map((a) => {
            const far = hotel ? km(a) > hotel.maxDeliveryKm : false;
            const on = spot?.addressId === a.id;
            return (
              <Pressable key={a.id} disabled={far} onPress={() => choose(a)}
                style={{ borderRadius: 20, borderWidth: 1.5, borderColor: on ? brand : C.line, backgroundColor: on ? alpha(brand, 0.06) : C.white, padding: 14, opacity: far ? 0.5 : 1 }}>
                <T w={700} size={14.5}>{a.label === "Home" ? "🏠" : a.label === "Work" ? "💼" : "📍"} {a.label}</T>
                <T size={13} color={C.mute} style={{ marginTop: 2 }}>{a.house}, {a.area}{a.landmark ? ` · near ${a.landmark}` : ""}</T>
                {far && <T w={600} size={12} color={C.coralInk} style={{ marginTop: 4 }}>Too far · we deliver up to {hotel?.maxDeliveryKm} km</T>}
              </Pressable>
            );
          })}
          <Pressable onPress={() => setAdding(true)} style={{ borderRadius: 20, borderWidth: 1.5, borderStyle: "dashed", borderColor: brand, padding: 14 }}>
            <T w={700} color={brand}>+ Add a new address</T>
          </Pressable>
        </View>
      )}

      {adding && (
        <View>
          <MapPicker initial={spot ?? (hotel ? { lat: hotel.lat, lng: hotel.lng } : null)} onChange={setPlace} autoLocate={!spot} onInteract={setPanning} />
          {tooFar && place && <T w={600} size={13} color={C.coralInk} style={{ marginTop: 8 }}>This spot is {km(place).toFixed(1)} km away. {hotel?.name} delivers up to {hotel?.maxDeliveryKm} km.</T>}
          {saveNeeded && (
            <>
              <T style={ui.label}>House / flat / floor *</T>
              <TextInput style={ui.input} value={house} onChangeText={setHouse} placeholder="e.g. 12, 2nd floor, Lakshmi Apartments" placeholderTextColor={C.mute} maxLength={120} />
              <T style={ui.label}>Landmark (helps the delivery partner)</T>
              <TextInput style={ui.input} value={landmark} onChangeText={setLandmark} placeholder="e.g. Opposite SBI ATM" placeholderTextColor={C.mute} maxLength={80} />
              <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
                {["Home", "Work", "Other"].map((l) => <Chip key={l} label={l} on={label === l} onPress={() => setLabel(l)} />)}
              </View>
            </>
          )}
          {err && <T w={600} size={13} color={C.coralInk} style={{ marginTop: 10 }}>{err}</T>}
          <Btn style={{ marginTop: 16 }} busy={busy} disabled={!place || tooFar || place.label === "Finding address…" || (saveNeeded && !house.trim())}
            title={saveNeeded ? "Save address & continue" : "Confirm location"} onPress={confirm} />
          {!!list?.length && <Pressable onPress={() => setAdding(false)} style={{ paddingVertical: 14, alignItems: "center" }}><T w={700} color={brand}>← Saved addresses</T></Pressable>}
        </View>
      )}
    </Sheet>
  );
}
