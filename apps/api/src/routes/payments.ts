import express, { Router } from "express";
import { z } from "zod";
import { verifyPaymentSignature, verifyWebhookSignature } from "@hotel/core";
import { db } from "../lib/db";
import { bad, forbidden, h, notFound, parse } from "../lib/http";
import { requireAuth } from "../lib/auth";
import { env, paymentMode } from "../env";
import { confirmPayment, failPayment } from "../services/orders";
import { markRefunded } from "../services/payments";

export const payments = Router();

/**
 * Razorpay webhook. Mounted BEFORE express.json() because the signature
 * is computed over the exact raw bytes.
 * Configure in Razorpay Dashboard → Webhooks:
 *   URL: https://api.yourdomain.in/v1/payments/webhook
 *   Events: payment.captured, payment.failed, refund.processed
 */
export const webhook = Router();
webhook.post("/", express.raw({ type: "*/*", limit: "1mb" }), h(async (req, res) => {
  const raw = req.body as Buffer;
  const sig = req.header("x-razorpay-signature");
  if (!verifyWebhookSignature(raw, sig, env.razorpayWebhookSecret)) {
    console.warn("[webhook] bad signature");
    return res.status(400).json({ error: "bad signature" });
  }
  const evt = JSON.parse(raw.toString("utf8"));
  const eventId = req.header("x-razorpay-event-id") ?? `${evt.event}:${evt.payload?.payment?.entity?.id ?? evt.payload?.refund?.entity?.id}`;

  // Exactly-once: insert event id first; a duplicate delivery hits the unique key and is skipped.
  try {
    await db.webhookEvent.create({ data: { id: eventId, type: evt.event } });
  } catch {
    return res.json({ ok: true, duplicate: true });
  }

  const pay = evt.payload?.payment?.entity;
  try {
    switch (evt.event) {
      case "payment.captured":
      case "order.paid":
        if (pay?.order_id) await confirmPayment(pay.order_id, pay.id, pay.amount, pay);
        break;
      case "payment.failed":
        if (pay?.order_id) await failPayment(pay.order_id, pay.error_description ?? "Payment failed");
        break;
      case "refund.processed":
        if (evt.payload?.refund?.entity?.id) await markRefunded(evt.payload.refund.entity.id);
        break;
    }
  } catch (e) {
    // Processing failed: forget the event so Razorpay's retry is processed instead of skipped as a duplicate.
    await db.webhookEvent.delete({ where: { id: eventId } }).catch(() => {});
    console.error("[webhook] processing failed", evt.event, e);
    return res.status(500).json({ ok: false });
  }
  res.json({ ok: true }); // 2xx quickly or Razorpay retries
}));

payments.use(requireAuth());

/** Called by the frontend right after Checkout succeeds. Same idempotent path as the webhook. */
payments.post("/verify", h(async (req, res) => {
  const b = parse(z.object({ razorpay_order_id: z.string(), razorpay_payment_id: z.string(), razorpay_signature: z.string() }), req.body);
  const pay = await db.payment.findUnique({ where: { gatewayOrderId: b.razorpay_order_id }, include: { order: true } });
  if (!pay) throw notFound("Payment");
  if (pay.order.userId !== req.user!.id) throw forbidden();
  if (!verifyPaymentSignature(b.razorpay_order_id, b.razorpay_payment_id, b.razorpay_signature, env.razorpayKeySecret))
    throw bad("Payment could not be verified", "BAD_SIGNATURE");
  const r = await confirmPayment(b.razorpay_order_id, b.razorpay_payment_id, null);
  res.json({ ok: true, orderId: pay.orderId, result: r.kind });
}));

/** Mock gateway for local development only (no Razorpay keys configured). */
payments.post("/mock/:orderId", h(async (req, res) => {
  if (paymentMode !== "mock" || env.isProd) throw forbidden("Mock payments are disabled");
  const { outcome } = parse(z.object({ outcome: z.enum(["success", "failure"]) }), req.body);
  const pay = await db.payment.findFirst({ where: { orderId: req.params.orderId, gateway: "mock" }, include: { order: true }, orderBy: { createdAt: "desc" } });
  if (!pay || pay.order.userId !== req.user!.id) throw notFound("Payment");
  if (outcome === "failure") await failPayment(pay.gatewayOrderId!, "Declined (mock)");
  else await confirmPayment(pay.gatewayOrderId!, `mock_pay_${Date.now()}`, pay.amount);
  res.json({ ok: true });
}));

/** Retry: create a fresh gateway order for the same pending order. */
payments.get("/order/:orderId", h(async (req, res) => {
  const pay = await db.payment.findFirst({
    where: { orderId: req.params.orderId, method: "ONLINE" }, orderBy: { createdAt: "desc" }, include: { order: { include: { user: true } } },
  });
  if (!pay || pay.order.userId !== req.user!.id) throw notFound("Payment");
  res.json({
    status: pay.status, orderStatus: pay.order.status, gatewayOrderId: pay.gatewayOrderId, amount: pay.amount, currency: "INR",
    keyId: paymentMode === "mock" ? "mock" : env.razorpayKeyId, mode: paymentMode,
    prefill: { contact: pay.order.user.phone, name: pay.order.user.name ?? undefined },
  });
}));
