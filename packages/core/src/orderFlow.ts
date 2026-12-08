/**
 * Order state machine for a single hotel with its own delivery boys.
 * Every status change goes through canTransition().
 *
 *  PAYMENT_PENDING ─pay→ PLACED ─hotel accepts→ PREPARING ─→ READY ─boy picks up→ OUT_FOR_DELIVERY ─OTP→ DELIVERED
 *        │                 │ └─hotel rejects→ REJECTED                                        (any active) ─admin→ CANCELLED
 *        └→ PAYMENT_FAILED └─customer cancels (before accept)→ CANCELLED
 *
 * A delivery boy is assigned by the hotel any time after accepting (PREPARING or READY); assignment is a field, not a status.
 */
export const ORDER_STATUSES = [
  "PAYMENT_PENDING", "PAYMENT_FAILED", "PLACED", "PREPARING", "READY", "OUT_FOR_DELIVERY", "DELIVERED", "REJECTED", "CANCELLED",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export type Actor = "SYSTEM" | "CUSTOMER" | "ADMIN" | "DELIVERY";

const T: Record<OrderStatus, Partial<Record<OrderStatus, Actor[]>>> = {
  PAYMENT_PENDING: { PLACED: ["SYSTEM"], PAYMENT_FAILED: ["SYSTEM"], CANCELLED: ["CUSTOMER", "SYSTEM", "ADMIN"] },
  PAYMENT_FAILED: {},
  PLACED: { PREPARING: ["ADMIN", "SYSTEM"], REJECTED: ["ADMIN", "SYSTEM"], CANCELLED: ["CUSTOMER", "ADMIN"] },
  PREPARING: { READY: ["ADMIN"], CANCELLED: ["ADMIN"] },
  READY: { OUT_FOR_DELIVERY: ["DELIVERY", "ADMIN"], PREPARING: ["ADMIN"], CANCELLED: ["ADMIN"] },
  OUT_FOR_DELIVERY: { DELIVERED: ["DELIVERY", "ADMIN"], CANCELLED: ["ADMIN"] },
  DELIVERED: {},
  REJECTED: {},
  CANCELLED: {},
};

export function canTransition(from: OrderStatus, to: OrderStatus, actor: Actor): boolean {
  return T[from]?.[to]?.includes(actor) ?? false;
}

export function nextStatuses(from: OrderStatus, actor: Actor): OrderStatus[] {
  return (Object.entries(T[from] ?? {}) as [OrderStatus, Actor[]][]).filter(([, a]) => a.includes(actor)).map(([s]) => s);
}

/** Orders the kitchen / admin board is working on. */
export const ACTIVE: OrderStatus[] = ["PLACED", "PREPARING", "READY", "OUT_FOR_DELIVERY"];
/** A delivery boy can be (re)assigned in these. */
export const ASSIGNABLE: OrderStatus[] = ["PREPARING", "READY"];
/** Final states — nothing changes after these. */
export const FINAL: OrderStatus[] = ["PAYMENT_FAILED", "DELIVERED", "REJECTED", "CANCELLED"];

export const CUSTOMER_LABEL: Record<OrderStatus, string> = {
  PAYMENT_PENDING: "Waiting for payment",
  PAYMENT_FAILED: "Payment failed",
  PLACED: "Waiting for the hotel to accept",
  PREPARING: "Your food is being prepared",
  READY: "Food is ready, delivery partner picking up",
  OUT_FOR_DELIVERY: "On the way",
  DELIVERED: "Delivered",
  REJECTED: "Hotel couldn't take this order",
  CANCELLED: "Cancelled",
};

/** Timeline steps shown to the customer, in order. */
export const CUSTOMER_STEPS: { status: OrderStatus; label: string }[] = [
  { status: "PLACED", label: "Order placed" },
  { status: "PREPARING", label: "Hotel accepted · preparing" },
  { status: "READY", label: "Food ready" },
  { status: "OUT_FOR_DELIVERY", label: "On the way" },
  { status: "DELIVERED", label: "Delivered" },
];
