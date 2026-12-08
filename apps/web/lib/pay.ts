"use client";
import { api } from "./api";
import { rupee } from "./format";

export interface PaymentInit {
  gatewayOrderId: string; keyId: string; amount: number; currency: string; mode: "razorpay" | "mock";
  prefill: { contact: string; name?: string; email?: string };
}
export interface PlaceResult { orderId: string; number: string; status: string; total: number; payment: PaymentInit | null }

declare global {
  interface Window { Razorpay?: new (o: Record<string, unknown>) => { open: () => void; on: (e: string, cb: (r: unknown) => void) => void } }
}

/** Opens Razorpay Checkout (or the dev mock) and resolves when the customer finishes or closes it. */
export function payOnline(orderId: string, p: PaymentInit, brand: { name: string; color: string } = { name: "Food order", color: "#E23744" }): Promise<"paid" | "dismissed"> {
  return new Promise((resolve, reject) => {
    if (p.mode === "mock") {
      // Dev only: simulate the gateway. Server still confirms via the same idempotent path.
      const ok = window.confirm(`MOCK PAYMENT (dev)\n\nPay ${rupee(p.amount)}?\nOK = success, Cancel = failure`);
      api(`/payments/mock/${orderId}`, { body: { outcome: ok ? "success" : "failure" } }).then(() => resolve(ok ? "paid" : "dismissed"), reject);
      return;
    }
    if (!window.Razorpay) return reject(new Error("Payment library didn't load. Check your connection."));
    const rzp = new window.Razorpay({
      key: p.keyId,
      order_id: p.gatewayOrderId,
      amount: p.amount,
      currency: p.currency,
      name: brand.name,
      description: "Food order",
      prefill: p.prefill,
      theme: { color: brand.color },
      handler: async (r: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
        try { await api("/payments/verify", { body: r }); } catch { /* webhook will still confirm */ }
        resolve("paid");
      },
      modal: { ondismiss: () => resolve("dismissed") },
    });
    rzp.on("payment.failed", () => { /* Razorpay shows its own retry UI */ });
    rzp.open();
  });
}

