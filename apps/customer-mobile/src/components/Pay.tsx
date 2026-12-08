import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Alert, Linking, Modal, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import { Circle, T } from "./UI";
import { api } from "../lib/api";
import { useHotel } from "../lib/hotel";
import { rupee } from "../lib/format";
import { C } from "../lib/theme";

export interface PaymentInit {
  gatewayOrderId: string; keyId: string; amount: number; currency: string; mode: "razorpay" | "mock";
  prefill: { contact: string; name?: string; email?: string };
}
export interface PlaceResult { orderId: string; number: string; status: string; total: number; payment: PaymentInit | null }
type Outcome = "paid" | "dismissed";

const Ctx = createContext<(orderId: string, p: PaymentInit) => Promise<Outcome>>(async () => "dismissed");

/**
 * Online payment.
 *  - Razorpay: the official Checkout page inside a WebView (UPI apps open through intents, cards/netbanking inline).
 *    The server confirms through /payments/verify and the webhook — the same idempotent path as the website.
 *  - Mock (development, no Razorpay keys): a Success / Failure dialog.
 */
export function PayProvider({ children }: { children: ReactNode }) {
  const { hotel, brand } = useHotel();
  const insets = useSafeAreaInsets();
  const [job, setJob] = useState<{ orderId: string; p: PaymentInit } | null>(null);
  const done = useRef<((o: Outcome) => void) | null>(null);

  const finish = useCallback((o: Outcome) => { done.current?.(o); done.current = null; setJob(null); }, []);

  const pay = useCallback((orderId: string, p: PaymentInit) => new Promise<Outcome>((resolve, reject) => {
    if (p.mode === "mock") {
      const go = (outcome: "success" | "failure") =>
        api(`/payments/mock/${orderId}`, { body: { outcome } }).then(() => resolve(outcome === "success" ? "paid" : "dismissed"), reject);
      Alert.alert("Mock payment (development)", `Pay ${rupee(p.amount)}?`, [
        { text: "Fail", style: "destructive", onPress: () => go("failure") },
        { text: "Pay", onPress: () => go("success") },
      ], { cancelable: false });
      return;
    }
    done.current = resolve;
    setJob({ orderId, p });
  }), []);

  async function onMessage(e: WebViewMessageEvent) {
    let m: { type: string; r?: Record<string, string> };
    try { m = JSON.parse(e.nativeEvent.data); } catch { return; }
    if (m.type === "paid" && m.r) {
      try { await api("/payments/verify", { body: m.r }); } catch { /* webhook still confirms */ }
      finish("paid");
    }
    if (m.type === "dismiss") finish("dismissed");
    if (m.type === "error") { Alert.alert("Payment", "Couldn't open the payment page. Check your internet and try again."); finish("dismissed"); }
  }

  const html = job ? checkoutHtml(job.p, { name: hotel?.name ?? "Food order", color: brand }) : "";
  return (
    <Ctx.Provider value={pay}>
      {children}
      <Modal visible={!!job} animationType="slide" onRequestClose={() => finish("dismissed")}>
        <View style={{ flex: 1, backgroundColor: C.white, paddingTop: insets.top }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 8 }}>
            <Circle icon="back" label="Close payment" size={40} onPress={() => finish("dismissed")} />
            <T w={800} size={17}>Secure payment</T>
          </View>
          {job && (
            <WebView
              source={{ html, baseUrl: "https://hotel-app.local/" }}
              originWhitelist={["*"]}
              onMessage={onMessage}
              javaScriptEnabled
              domStorageEnabled
              setSupportMultipleWindows={false}
              startInLoadingState
              renderLoading={() => <View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center" }}><ActivityIndicator color={brand} size="large" /></View>}
              onShouldStartLoadWithRequest={(req) => {
                // UPI apps (upi://, intent://, tez://, phonepe://, paytmmp://) open outside the WebView.
                if (/^(https?|about|data|blob):/i.test(req.url)) return true;
                Linking.openURL(req.url).catch(() => Alert.alert("Payment", "That UPI app isn't installed. Pick another option."));
                return false;
              }}
            />
          )}
        </View>
      </Modal>
    </Ctx.Provider>
  );
}

export const usePay = () => useContext(Ctx);

function checkoutHtml(p: PaymentInit, brand: { name: string; color: string }) {
  const opts = {
    key: p.keyId, order_id: p.gatewayOrderId, amount: p.amount, currency: p.currency,
    name: brand.name, description: "Food order", prefill: p.prefill, theme: { color: brand.color }, webview_intent: true,
  };
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{margin:0;font-family:system-ui;display:flex;align-items:center;justify-content:center;height:100vh;color:#6B635C}</style></head>
<body><p>Opening secure checkout…</p>
<script src="https://checkout.razorpay.com/v1/checkout.js"></script>
<script>
function send(o){ window.ReactNativeWebView.postMessage(JSON.stringify(o)); }
if(!window.Razorpay){ send({type:'error'}); } else {
  var o=${JSON.stringify(opts)};
  o.handler=function(r){ send({type:'paid', r:{razorpay_order_id:r.razorpay_order_id, razorpay_payment_id:r.razorpay_payment_id, razorpay_signature:r.razorpay_signature}}); };
  o.modal={ ondismiss:function(){ send({type:'dismiss'}); }, confirm_close:true };
  var rzp=new Razorpay(o);
  rzp.on('payment.failed', function(){ /* Razorpay shows its own retry screen */ });
  rzp.open();
}
</script></body></html>`;
}
