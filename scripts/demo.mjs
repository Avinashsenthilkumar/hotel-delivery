#!/usr/bin/env node
/**
 * Live demo on real phones — one command:
 *
 *   npm run demo              real GPS from the delivery boy's phone
 *   npm run demo -- --sim     also shows the "Ride to hotel / customer" simulator (demo from one room, no travelling)
 *
 * Phones only allow GPS on HTTPS pages, so this opens two free Cloudflare quick tunnels
 * (no account needed) — one for the site, one for the API — and starts the app pointed at them.
 * Needs: cloudflared installed, Postgres running (npm run setup done once).
 */
import { spawn, spawnSync } from "node:child_process";

const SIM = process.argv.includes("--sim");
const kids = [];
const stop = () => { for (const k of kids) try { k.kill(); } catch {} process.exit(0); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);

if (spawnSync("cloudflared", ["--version"], { shell: true }).status !== 0) {
  console.log(`
cloudflared is not installed. Install it once, then run "npm run demo" again:
  Windows:  winget install --id Cloudflare.cloudflared
  macOS:    brew install cloudflared
  Linux:    https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/
(Prefer ngrok? See docs/DEMO.md.)`);
  process.exit(1);
}

function tunnel(port) {
  return new Promise((resolve, reject) => {
    const p = spawn("cloudflared", ["tunnel", "--no-autoupdate", "--url", `http://localhost:${port}`], { shell: true });
    kids.push(p);
    const timer = setTimeout(() => reject(new Error(`tunnel for :${port} did not start in 40 s`)), 40_000);
    const look = (buf) => {
      const m = String(buf).match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
      if (m) { clearTimeout(timer); resolve(m[0]); }
    };
    p.stdout.on("data", look);
    p.stderr.on("data", look);
    p.on("exit", (c) => reject(new Error(`cloudflared exited (${c})`)));
  });
}

console.log("▶ Opening HTTPS tunnels…");
const [web, api] = await Promise.all([tunnel(3000), tunnel(4000)]).catch((e) => { console.error(e.message); stop(); });

const env = {
  ...process.env,
  NEXT_PUBLIC_API_URL: api,
  CORS_ORIGINS: [web, "http://localhost:3000", process.env.CORS_ORIGINS].filter(Boolean).join(","),
  OTP_MODE: process.env.OTP_MODE ?? "dev",
  PAYMENT_MODE: process.env.PAYMENT_MODE ?? "mock",
  ...(SIM ? { NEXT_PUBLIC_ENABLE_SIMULATOR: "true", ENABLE_SIMULATOR: "true" } : { NEXT_PUBLIC_ENABLE_SIMULATOR: "false" }),
};
const dev = spawn("npm", ["run", "dev"], { env, stdio: "inherit", shell: true });
kids.push(dev);
dev.on("exit", stop);

setTimeout(() => console.log(`

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  Live demo  ${SIM ? "(simulator ON)" : "(real GPS)"}

  Customer phone      ${web}                 login 9876543210 (or any number)
  Delivery boy phone  ${web}/delivery        login 9000000201
  Admin (laptop)      ${web}/admin           login 9000000001 (owner) · 9000000002 (staff)

  OTP fills in by itself (dev mode). Payment: online → mock success, or Cash on delivery.
  First load takes ~20 s while Next.js compiles each page — open every page once before the demo.
  These links change every time you run this. Ctrl+C to stop.
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`), 12_000);
