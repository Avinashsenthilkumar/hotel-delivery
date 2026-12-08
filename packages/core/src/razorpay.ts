import { createHmac, timingSafeEqual } from "crypto";

function safeEqualHex(a: string, b: string): boolean {
  const ba = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

/** Webhook: HMAC-SHA256 of the RAW request body with the webhook secret. */
export function verifyWebhookSignature(rawBody: string | Buffer, signature: string | undefined, secret: string): boolean {
  if (!signature || !secret) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  return safeEqualHex(expected, signature);
}

/** Checkout handler: HMAC-SHA256 of "order_id|payment_id" with the key secret. */
export function verifyPaymentSignature(gatewayOrderId: string, paymentId: string, signature: string, keySecret: string): boolean {
  if (!signature || !keySecret) return false;
  const expected = createHmac("sha256", keySecret).update(`${gatewayOrderId}|${paymentId}`).digest("hex");
  return safeEqualHex(expected, signature);
}
