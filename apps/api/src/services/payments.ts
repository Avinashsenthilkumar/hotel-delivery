/**
 * Razorpay integration over its REST API (no SDK needed).
 * Docs: https://razorpay.com/docs/api/orders/  and  /payments/refunds/
 *
 * Flow:
 *   1. createGatewayOrder()  → Razorpay order_xxx (amount locked server-side)
 *   2. Frontend opens Razorpay Checkout with that order id
 *   3. Razorpay → POST /v1/payments/webhook (payment.captured)  ← source of truth
 *      Frontend → POST /v1/payments/verify (signature)          ← faster UX, same idempotent path
 */
import { db } from "../lib/db";
import { env, paymentMode } from "../env";
import { emitToOrder } from "../realtime";

const RZP = "https://api.razorpay.com/v1";
const authHeader = () => "Basic " + Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString("base64");

export async function createGatewayOrder(orderId: string, receipt: string, amount: number) {
  if (paymentMode === "mock") {
    return { gatewayOrderId: `mock_${orderId}`, keyId: "mock", amount, currency: "INR", mode: "mock" as const };
  }
  const res = await fetch(`${RZP}/orders`, {
    method: "POST",
    headers: { Authorization: authHeader(), "Content-Type": "application/json" },
    body: JSON.stringify({ amount, currency: "INR", receipt, notes: { orderId }, payment_capture: 1 }),
  });
  if (!res.ok) throw new Error(`Razorpay order failed: ${res.status} ${await res.text()}`);
  const j = (await res.json()) as { id: string };
  return { gatewayOrderId: j.id, keyId: env.razorpayKeyId, amount, currency: "INR", mode: "razorpay" as const };
}

/** Full refund of a captured online payment (async; completes on the refund.processed webhook). */
export async function refundPayment(paymentId: string, reason: string) {
  const p = await db.payment.findUnique({ where: { id: paymentId } });
  if (!p || p.status !== "CAPTURED" || p.method !== "ONLINE") return;
  if (p.gateway === "mock" || paymentMode === "mock") {
    await db.payment.update({ where: { id: p.id }, data: { status: "REFUNDED", refundId: `mock_rfnd_${p.id}`, refundAmount: p.amount } });
  } else {
    const res = await fetch(`${RZP}/payments/${p.gatewayPaymentId}/refund`, {
      method: "POST",
      headers: { Authorization: authHeader(), "Content-Type": "application/json", "X-Refund-Idempotency": `${p.id}-full` },
      body: JSON.stringify({ amount: p.amount, speed: "normal", notes: { reason, orderId: p.orderId }, receipt: `${p.id}-full` }),
    });
    if (!res.ok) {
      console.error("[payments] refund failed", res.status, await res.text());
      await db.orderEvent.create({ data: { orderId: p.orderId, type: "PAYMENT", message: `Refund of ₹${(p.amount / 100).toFixed(2)} failed — retry from admin`, actorRole: "SYSTEM" } });
      return; // stays CAPTURED → admin sees "Retry refund"
    }
    const j = (await res.json()) as { id: string };
    await db.payment.update({ where: { id: p.id }, data: { status: "REFUND_PENDING", refundId: j.id, refundAmount: p.amount } });
  }
  await db.orderEvent.create({ data: { orderId: p.orderId, type: "PAYMENT", message: `Refund of ₹${(p.amount / 100).toFixed(2)} started (${reason})`, actorRole: "SYSTEM" } });
  emitToOrder(p.orderId, "order:refund", { orderId: p.orderId, amount: p.amount });
}

export async function markRefunded(refundId: string) {
  const p = await db.payment.findFirst({ where: { refundId } });
  if (!p || p.status === "REFUNDED") return;
  await db.payment.update({ where: { id: p.id }, data: { status: "REFUNDED" } });
  await db.orderEvent.create({ data: { orderId: p.orderId, type: "PAYMENT", message: "Refund credited to your account", actorRole: "SYSTEM" } });
  emitToOrder(p.orderId, "order:refund", { orderId: p.orderId, amount: p.amount, done: true });
}
