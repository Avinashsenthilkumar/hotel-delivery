import "dotenv/config";

function req(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (v === undefined || v === "") throw new Error(`Missing env var ${name}`);
  return v;
}

const isProd = process.env.NODE_ENV === "production";

export const env = {
  isProd,
  port: Number(process.env.PORT ?? 4000),
  databaseUrl: req("DATABASE_URL"),
  redisUrl: process.env.REDIS_URL || "",
  corsOrigins: (process.env.CORS_ORIGINS ?? "http://localhost:3000").split(",").map((s) => s.trim()),

  jwtSecret: req("JWT_SECRET", isProd ? undefined : "dev-only-change-me-dev-only-change-me"),
  otpPepper: req("OTP_PEPPER", isProd ? undefined : "dev-pepper"),

  /** "dev" returns the OTP in the API response — only when explicitly set, never in production. */
  otpMode: (process.env.OTP_MODE === "dev" ? "dev" : "msg91") as "dev" | "msg91",
  msg91AuthKey: process.env.MSG91_AUTH_KEY ?? "",
  msg91TemplateId: process.env.MSG91_TEMPLATE_ID ?? "",
  /**
   * With OTP_MODE=dev on a server people can reach (demo / staging), the OTP is shown on screen — so anyone could
   * log in as the owner. Set STAFF_PIN (6 digits): admin and staff then log in with this PIN instead, and their OTP is never shown.
   */
  staffPin: process.env.STAFF_PIN ?? "",

  razorpayKeyId: process.env.RAZORPAY_KEY_ID ?? "",
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET ?? "",
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET ?? "",

  /** Minutes an unpaid online order waits for payment before it's released. */
  payWindowMinutes: Number(process.env.PAY_WINDOW_MINUTES ?? 10),
  enableSimulator: process.env.ENABLE_SIMULATOR === "true",
  /** Delivery boy must be this close (metres) to the hotel to pick up / to the customer to deliver. 0 disables. */
  geofencePickupM: Number(process.env.GEOFENCE_PICKUP_METERS ?? 200),
  geofenceDropM: Number(process.env.GEOFENCE_DROP_METERS ?? 300),
};

/**
 * Online payments use Razorpay. The mock gateway runs ONLY when PAYMENT_MODE=mock is set explicitly,
 * so a deployment that merely forgot its keys fails loudly instead of giving orders away.
 */
export const paymentMode: "razorpay" | "mock" = process.env.PAYMENT_MODE === "mock" ? "mock" : "razorpay";
if (paymentMode === "razorpay" && !(env.razorpayKeyId && env.razorpayKeySecret)) {
  throw new Error("Razorpay keys missing. Set RAZORPAY_KEY_ID/RAZORPAY_KEY_SECRET, or PAYMENT_MODE=mock for local development.");
}
if (env.otpMode === "msg91" && !(env.msg91AuthKey && env.msg91TemplateId)) {
  throw new Error("SMS not configured. Set MSG91_AUTH_KEY/MSG91_TEMPLATE_ID, or OTP_MODE=dev for local development.");
}

if (env.staffPin && !/^\d{6}$/.test(env.staffPin)) throw new Error("STAFF_PIN must be exactly 6 digits");

if (env.isProd) {
  if (paymentMode === "mock") throw new Error("PAYMENT_MODE=mock is not allowed in production");
  if (env.jwtSecret.length < 32 || env.jwtSecret.startsWith("change-me")) throw new Error("JWT_SECRET must be a long random string in production");
  if (env.otpMode === "dev") throw new Error("OTP_MODE=dev is not allowed in production");
  if (!env.razorpayWebhookSecret) throw new Error("RAZORPAY_WEBHOOK_SECRET is required in production");
}
