/**
 * Background jobs. Run in-process for a single server.
 * When you run more than one API instance, set RUN_JOBS=false on all but one.
 */
import { expireUnpaidOrders, markSilentBoysOffline, slaSweep } from "./services/orders";

function every(ms: number, name: string, fn: () => Promise<unknown>) {
  let running = false;
  setInterval(async () => {
    if (running) return;
    running = true;
    try { await fn(); } catch (e) { console.error(`[job:${name}]`, e); } finally { running = false; }
  }, ms).unref();
}

export function startJobs() {
  if (process.env.RUN_JOBS === "false") return;
  every(30_000, "expire-unpaid", expireUnpaidOrders);
  every(15_000, "kitchen-sla", slaSweep);
  every(60_000, "boys-offline", markSilentBoysOffline);
  console.log("[jobs] started");
}
