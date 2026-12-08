#!/usr/bin/env node
/**
 * One-command setup that works the same on Windows (PowerShell / cmd), macOS and Linux:
 *   npm run setup
 * env files → database (Docker if available) → install → database tables → demo data → tests.
 */
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const run = (cmd, opts = {}) => {
  console.log(`\n▶ ${cmd}`);
  const r = spawnSync(cmd, { stdio: "inherit", shell: true, ...opts });
  if (r.status !== 0 && !opts.allowFail) { console.error(`\n✗ Failed: ${cmd}`); process.exit(r.status ?? 1); }
  return r.status === 0;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (!existsSync("apps/api/.env")) copyFileSync("apps/api/.env.example", "apps/api/.env");
if (!existsSync("apps/web/.env.local")) copyFileSync("apps/web/.env.example", "apps/web/.env.local");

const docker = spawnSync("docker", ["info"], { stdio: "ignore", shell: true }).status === 0;
if (docker) {
  run("docker compose up -d db redis");
  process.stdout.write("▶ Waiting for Postgres");
  for (let i = 0; i < 60; i++) {
    if (spawnSync("docker compose exec -T db pg_isready -U hotel", { stdio: "ignore", shell: true }).status === 0) break;
    process.stdout.write("."); await sleep(1000);
  }
  console.log("");
  let env = readFileSync("apps/api/.env", "utf8");
  if (/^REDIS_URL=$/m.test(env)) env = env.replace(/^REDIS_URL=$/m, "REDIS_URL=redis://localhost:6379");
  // Docker Postgres is published on 55432: a PostgreSQL installed on the computer usually owns 5432 (and a second one 5433).
  env = env.replace(/postgresql:\/\/hotel:hotel@localhost:(5432|5433)\//, "postgresql://hotel:hotel@localhost:55432/");
  writeFileSync("apps/api/.env", env);
} else {
  console.log(`
⚠ Docker isn't running. Using your own PostgreSQL instead:
  make sure it's running and DATABASE_URL in apps/api/.env points to it, e.g.
  DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/hotel?schema=public
  (Redis is optional — leave REDIS_URL empty.)`);
}

run("npm install");
run("npm run build -w packages/core");
run("npx prisma generate", { cwd: "apps/api" });
run("npx prisma migrate dev --name init --skip-seed", { cwd: "apps/api" });
run("npm run db:seed");
run("npm test", { allowFail: true });
if (process.env.SKIP_PHOTOS !== "true") {
  console.log("\n▶ Real food photos for every dish (Wikipedia / Wikimedia Commons, ~3–5 min). Skip with SKIP_PHOTOS=true.");
  run("npm run images:food -w apps/api", { allowFail: true });
}
run("npm run images:mine -w apps/api", { allowFail: true }); // the hotel's own photos (prisma/photos) win

console.log(`
✅ Ready. Start everything with:   npm run dev

  Customer app      http://localhost:3000            (any phone number)
  Admin dashboard   http://localhost:3000/admin      owner 9000000001 · staff 9000000002
  Delivery app      http://localhost:3000/delivery   9000000201 · 9000000202 · 9000000203

  OTPs fill in automatically in development.
  Full flow test (with npm run dev running in another window):   npm run simulate
  Demo on real phones with live GPS:                              npm run demo
`);
