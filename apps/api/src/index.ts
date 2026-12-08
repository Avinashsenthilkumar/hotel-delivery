import express from "express";
import { createServer } from "http";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import { MEDIA_DIR } from "./lib/media";
import rateLimit from "express-rate-limit";
import { env, paymentMode } from "./env";
import { db } from "./lib/db";
import { errorHandler } from "./lib/http";
import { initRealtime } from "./realtime";
import { auth } from "./routes/auth";
import { hotel } from "./routes/hotel";
import { customer } from "./routes/customer";
import { payments, webhook } from "./routes/payments";
import { delivery } from "./routes/delivery";
import { admin } from "./routes/admin";
import { startJobs } from "./jobs";

async function main() {
  const app = express();
  app.set("trust proxy", 1); // behind Nginx / Render / Railway load balancer
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(compression({ threshold: 1024 })); // gzip JSON

  // Dish photos and logo: content-hashed filenames, so they can be cached forever.
  app.use("/media", express.static(MEDIA_DIR, {
    immutable: true, maxAge: "365d", index: false, fallthrough: false,
    setHeaders: (res) => res.setHeader("Cross-Origin-Resource-Policy", "cross-origin"),
  }));
  app.use(cors({ origin: env.corsOrigins, credentials: true }));

  // Webhook needs the raw body → mount before express.json()
  app.use("/v1/payments/webhook", webhook);

  app.use(express.json({ limit: "200kb" }));
  app.use("/v1", rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: true, legacyHeaders: false }));

  app.get("/health", async (_req, res) => {
    await db.$queryRaw`SELECT 1`;
    res.json({ ok: true, payments: paymentMode, otp: env.otpMode, time: new Date().toISOString() });
  });

  app.use("/v1/auth", auth);
  app.use("/v1", hotel); // public: /v1/hotel, /v1/menu, /v1/coupons
  app.use("/v1/payments", payments);
  app.use("/v1/delivery", delivery);
  app.use("/v1/admin", admin);
  app.use("/v1", customer); // keep last: it applies requireAuth to the rest of /v1

  app.use((_req, res) => res.status(404).json({ error: { code: "NOT_FOUND", message: "No such endpoint" } }));
  app.use(errorHandler);

  const server = createServer(app);
  await initRealtime(server);
  startJobs();

  server.listen(env.port, () => {
    console.log(`Hotel API on :${env.port}  · payments=${paymentMode} · otp=${env.otpMode}`);
  });

  const shutdown = async () => {
    console.log("Shutting down…");
    server.close();
    await db.$disconnect();
    process.exit(0);
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
