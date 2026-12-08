/**
 * End-to-end check of the whole flow against a running API (dev mode, seeded):
 *
 *   customer orders (COD) → admin board gets "order:new" → hotel accepts with prep time →
 *   assigns Murugan → kitchen marks ready → Murugan's phone streams GPS → customer's socket
 *   receives live positions + ETA → pickup at the hotel → ride → delivered with the customer's OTP.
 *
 * Run:  npm run simulate -w apps/api      (API must be running, seeded, OTP_MODE=dev)
 */
import { io, Socket } from "socket.io-client";

const API = process.env.API_URL ?? "http://localhost:4000";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const ok = (cond: unknown, msg: string) => {
  console.log(`${cond ? "✓" : "✗"} ${msg}`);
  if (!cond) failures++;
};

async function call<T = any>(path: string, token?: string, body?: unknown, method?: string): Promise<T> {
  const r = await fetch(`${API}/v1${path}`, {
    method: method ?? (body ? "POST" : "GET"),
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${path} → ${r.status} ${JSON.stringify(j)}`);
  return j as T;
}

async function login(phone: string) {
  const s = await call<{ devOtp?: string }>("/auth/otp/send", undefined, { phone });
  if (!s.devOtp) throw new Error("OTP_MODE must be 'dev' for the simulation");
  const t = await call<{ accessToken: string; user: { role: string; boyId?: string } }>("/auth/otp/verify", undefined, { phone, code: s.devOtp });
  return t;
}

function connect(token: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const s = io(API, { auth: { token }, transports: ["websocket"] });
    s.on("connect", () => resolve(s));
    s.on("connect_error", reject);
  });
}

async function main() {
  console.log(`Simulating against ${API}\n`);
  const health = await fetch(`${API}/health`).then((r) => r.json());
  ok(health.ok, `API healthy (payments=${health.payments}, otp=${health.otp})`);

  const hotel = await call<{ name: string; lat: number; lng: number; open: boolean; reason: string | null }>("/hotel");
  ok(true, `Hotel: ${hotel.name} (${hotel.open ? "open" : hotel.reason})`);
  if (!hotel.open) throw new Error("Hotel is closed/paused — open it in Admin → Settings (or change opening hours) and run again");
  const menu = await call<{ name: string; items: { id: string; name: string; price: number; isAvailable: boolean }[] }[]>("/menu");
  const dishes = menu.flatMap((c) => c.items).filter((i) => i.isAvailable);
  ok(dishes.length > 5, `Menu has ${dishes.length} dishes`);

  // ---- people
  const cust = await login("9876543210");
  const owner = await login("9000000001");
  const boy = await login("9000000201");
  ok(boy.user.role === "DELIVERY" && !!boy.user.boyId, "Murugan logged in as delivery boy");
  const adminSock = await connect(owner.accessToken);
  const custSock = await connect(cust.accessToken);
  const boySock = await connect(boy.accessToken);
  let gotNew = false, gotAssigned = false;
  const positions: { etaMinutes?: number; leg?: string }[] = [];
  adminSock.on("order:new", () => { gotNew = true; });
  boySock.on("order:assigned", () => { gotAssigned = true; });
  custSock.on("boy:location", (p) => positions.push(p));

  // ---- boy on duty near the hotel
  await call("/delivery/online", boy.accessToken, { online: true });
  const ping = (lat: number, lng: number) => new Promise((r) => boySock.emit("boy:location", { lat, lng, accuracy: 10, speed: 6, heading: 90, ts: Date.now() }, r));
  await ping(hotel.lat + 0.0005, hotel.lng);

  // ---- customer orders
  const addrs = await call<{ id: string; lat: number; lng: number }[]>("/addresses", cust.accessToken);
  ok(addrs.length > 0, "Customer has a saved address");
  const items = [{ itemId: dishes[0].id, qty: 2 }, { itemId: dishes[3].id, qty: 1 }];
  const bill = await call<{ total: number; blockers: string[]; deliveryFee: number; gst: number }>("/cart/quote", cust.accessToken, { items, addressId: addrs[0].id });
  ok(!bill.blockers.length, `Bill ₹${bill.total / 100} (delivery ₹${bill.deliveryFee / 100}, GST ₹${bill.gst / 100}) ${bill.blockers.join("; ")}`);
  const placed = await call<{ orderId: string; number: string; status: string }>("/orders", cust.accessToken, { addressId: addrs[0].id, items, paymentMethod: "COD", expectedTotal: bill.total });
  ok(placed.status === "PLACED", `Order #${placed.number} placed (COD)`);
  await new Promise((r) => custSock.emit("order:join", placed.orderId, r));
  await sleep(500);
  ok(gotNew, "Admin dashboard got order:new (ring + shake)");

  // ---- hotel side
  await call(`/admin/orders/${placed.orderId}/accept`, owner.accessToken, { prepMinutes: 15 });
  const board = await call<{ suggestions: { id: string; name: string; reason: string }[] }>("/admin/board", owner.accessToken);
  const pick = board.suggestions.find((s) => s.id === boy.user.boyId) ?? board.suggestions[0];
  ok(!!pick, `Suggested delivery boy: ${pick?.name} (${pick?.reason})`);
  await call(`/admin/orders/${placed.orderId}/assign`, owner.accessToken, { boyId: boy.user.boyId });
  await sleep(300);
  ok(gotAssigned, "Murugan's app got order:assigned");
  const early = await fetch(`${API}/v1/delivery/orders/${placed.orderId}/pickup`, { method: "POST", headers: { Authorization: `Bearer ${boy.accessToken}` } });
  ok(early.status === 400, "Pickup refused while food is still cooking");
  await call(`/admin/orders/${placed.orderId}/ready`, owner.accessToken, {});

  // ---- pickup + ride (pings 2.5 s apart so the GPS filter accepts them)
  await sleep(2100);
  await ping(hotel.lat + 0.0003, hotel.lng + 0.0002);
  await call(`/delivery/orders/${placed.orderId}/pickup`, boy.accessToken, {});
  ok(true, "Picked up at the hotel (geofence passed)");
  const dest = addrs[0];
  // The GPS filter rejects anything faster than 120 km/h, so ride ~55 m every 2.1 s for a few pings…
  const km = Math.hypot(dest.lat - hotel.lat, (dest.lng - hotel.lng) * Math.cos((hotel.lat * Math.PI) / 180)) * 111;
  let at = { lat: hotel.lat + 0.0003, lng: hotel.lng + 0.0002 };
  for (let i = 1; i <= 5; i++) {
    await sleep(2100);
    const t = (0.055 * i) / km;
    at = { lat: hotel.lat + (dest.lat - hotel.lat) * t, lng: hotel.lng + (dest.lng - hotel.lng) * t };
    await ping(at.lat, at.lng);
  }
  // …then fast-forward to the customer's door at a believable ~90 km/h average.
  const leftKm = Math.max(0, km - 0.275);
  const waitS = Math.ceil((leftKm / 90) * 3600);
  console.log(`  … fast-forwarding ${leftKm.toFixed(1)} km of riding (${waitS}s)`);
  await sleep(waitS * 1000);
  await ping(dest.lat + 0.0002, dest.lng);
  await sleep(300);
  ok(positions.length >= 3, `Customer saw ${positions.length} live positions`);
  const lastEta = positions[positions.length - 1];
  ok(lastEta?.leg === "TO_CUSTOMER", `Live ETA on the way: ${lastEta?.etaMinutes} min`);

  // ---- delivery with OTP
  const mine = await call<{ deliveryOtp: string }>(`/orders/${placed.orderId}`, cust.accessToken);
  const wrong = await fetch(`${API}/v1/delivery/orders/${placed.orderId}/deliver`, {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${boy.accessToken}` }, body: JSON.stringify({ otp: mine.deliveryOtp === "0000" ? "1111" : "0000" }),
  });
  ok(wrong.status === 400, "Wrong OTP refused");
  await call(`/delivery/orders/${placed.orderId}/deliver`, boy.accessToken, { otp: mine.deliveryOtp });
  const final = await call<{ status: string; cashCollected: number }>(`/admin/orders/${placed.orderId}`, owner.accessToken);
  ok(final.status === "DELIVERED", `Delivered · cash collected ₹${final.cashCollected / 100}`);

  adminSock.close(); custSock.close(); boySock.close();
  console.log(failures ? `\n${failures} check(s) failed` : "\nAll checks passed ✔");
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error("\n✗", e.message);
  process.exit(1);
});
