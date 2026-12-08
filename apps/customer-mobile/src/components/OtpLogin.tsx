import { useEffect, useState } from "react";
import { TextInput, View } from "react-native";
import { Btn, T, s as ui } from "./UI";
import { api, msg, type Tokens } from "../lib/api";
import { useHotel } from "../lib/hotel";
import { useSession } from "../lib/session";
import { C, alpha } from "../lib/theme";

/** Phone + OTP login. In development the API returns the OTP and it's filled in automatically. */
export function OtpLogin({ title = "Log in", subtitle = "We'll send a 6-digit code to your phone.", onDone }: { title?: string; subtitle?: string; onDone?: (t: Tokens) => void }) {
  const { signIn } = useSession();
  const { brand } = useHotel();
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [dev, setDev] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [cool, setCool] = useState(0);
  useEffect(() => {
    if (cool <= 0) return;
    const t = setTimeout(() => setCool((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cool]);

  async function send() {
    setBusy(true); setErr(null);
    try {
      const r = await api<{ devOtp?: string }>("/auth/otp/send", { body: { phone } });
      setSent(true); setCool(30);
      setDev(!!r.devOtp);
      if (r.devOtp) setCode(r.devOtp);
    } catch (e) { setErr(msg(e, "Couldn't send OTP")); }
    finally { setBusy(false); }
  }
  async function verify() {
    setBusy(true); setErr(null);
    try {
      const t = await api<Tokens>("/auth/otp/verify", { body: { phone, code } });
      signIn(t);
      onDone?.(t);
    } catch (e) { setErr(msg(e, "Couldn't verify OTP")); }
    finally { setBusy(false); }
  }

  return (
    <View>
      <T w={900} size={26}>{title}</T>
      {!!subtitle && <T color={C.mute} style={{ marginTop: 4 }}>{subtitle}</T>}
      <T style={ui.label}>Mobile number</T>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={[ui.input, { justifyContent: "center" }]}><T w={700}>+91</T></View>
        <TextInput style={[ui.input, { flex: 1, fontVariant: ["tabular-nums"] }]} keyboardType="number-pad" maxLength={10} value={phone}
          onChangeText={(v) => { setPhone(v.replace(/\D/g, "")); setSent(false); }} placeholder="98765 43210" placeholderTextColor={C.mute} autoComplete="tel" textContentType="telephoneNumber" />
      </View>
      {sent && (
        <>
          <T style={ui.label}>6-digit OTP</T>
          <TextInput style={[ui.input, { letterSpacing: 8, fontSize: 20, textAlign: "center" }]} keyboardType="number-pad" maxLength={6} value={code}
            onChangeText={(v) => setCode(v.replace(/\D/g, ""))} autoFocus autoComplete="sms-otp" textContentType="oneTimeCode" />
          {dev && <T size={12.5} color={C.mute} style={{ marginTop: 6 }}>Development mode: OTP filled in automatically.</T>}
        </>
      )}
      {err && <View style={{ marginTop: 12, backgroundColor: alpha(brand, 0.1), borderRadius: 14, padding: 10 }}><T w={600} size={13} color={brand}>{err}</T></View>}
      <Btn style={{ marginTop: 18 }} busy={busy} disabled={phone.length !== 10 || (sent && code.length !== 6)} title={sent ? "Verify and continue" : "Send OTP"} onPress={sent ? verify : send} />
      {sent && <Btn tone="outline" style={{ marginTop: 10, height: 50 }} disabled={busy || cool > 0} title={cool > 0 ? `Resend OTP in ${cool}s` : "Resend OTP"} onPress={send} />}
    </View>
  );
}
