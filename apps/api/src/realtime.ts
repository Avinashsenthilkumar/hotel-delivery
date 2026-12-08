/**
 * Real-time layer (Socket.IO).
 *
 * Rooms:
 *   order:<orderId>   customer's tracking page (+ admin)   → status changes, delivery boy location + ETA
 *   admin             admin / staff dashboard               → new orders, order updates, all boys' positions, alerts
 *   boy:<boyId>       delivery boy app                       → orders assigned to him, cancellations
 *   user:<userId>     every signed-in user                   → personal notifications
 *
 * With REDIS_URL set, the Redis adapter lets several API instances share rooms
 * and the last GPS fix of each boy is kept in Redis so any instance can read it.
 */
import { Server as HttpServer } from "http";
import { Server, Socket } from "socket.io";
import { createAdapter } from "@socket.io/redis-adapter";
import { createClient } from "redis";
import { checkPing, liveEtaMinutes, Ping } from "@hotel/core";
import { env } from "./env";
import { db } from "./lib/db";
import { verifyAccess, AuthUser } from "./lib/auth";
import { getSettings } from "./services/settings";

let io: Server | null = null;
let redis: ReturnType<typeof createClient> | null = null;

// ---------------------------------------------------------------- last GPS fix per boy
const memLoc = new Map<string, Ping>();
const lastDbWrite = new Map<string, number>();

async function getLastPing(boyId: string): Promise<Ping | null> {
  if (redis) {
    const v = await redis.get(`boy:loc:${boyId}`);
    return v ? (JSON.parse(v) as Ping) : null;
  }
  return memLoc.get(boyId) ?? null;
}
async function setLastPing(boyId: string, p: Ping) {
  if (redis) await redis.set(`boy:loc:${boyId}`, JSON.stringify(p), { EX: 900 });
  else memLoc.set(boyId, p);
}
export const boyPosition = getLastPing;

// ---------------------------------------------------------------- emit helpers
export const emitToOrder = (orderId: string, ev: string, data: unknown) => io?.to(`order:${orderId}`).emit(ev, data);
export const emitToBoy = (boyId: string, ev: string, data: unknown) => io?.to(`boy:${boyId}`).emit(ev, data);
export const emitToAdmin = (ev: string, data: unknown) => io?.to("admin").emit(ev, data);
export const emitToUser = (userId: string, ev: string, data: unknown) => io?.to(`user:${userId}`).emit(ev, data);

// ---------------------------------------------------------------- the GPS pipeline
/**
 * Single entry point for delivery-boy GPS — used by the socket ("boy:location") and by the
 * HTTP fallback (POST /v1/delivery/location) that the background mobile task uses.
 *
 *  phone → filter (bad accuracy / jumps / fake-GPS apps) → last fix cache → DB (every 10 s)
 *        → customer's tracking page (position + live ETA) → admin live map
 */
export async function handleBoyPing(boyId: string, p: Ping & { mocked?: boolean }): Promise<{ accepted: boolean; reason?: string }> {
  if (p.mocked) return { accepted: false, reason: "mock_location" };
  const prev = await getLastPing(boyId);
  const ping: Ping = { lat: Number(p.lat), lng: Number(p.lng), accuracy: p.accuracy ?? null, speed: p.speed ?? null, heading: p.heading ?? null, ts: Number(p.ts) || Date.now() };
  const verdict = checkPing(prev, ping);
  if (!verdict.accept) return { accepted: false, reason: verdict.reason };
  await setLastPing(boyId, ping);

  const orders = await db.order.findMany({
    where: { deliveryBoyId: boyId, status: { in: ["PREPARING", "READY", "OUT_FOR_DELIVERY"] } },
    select: { id: true, status: true, lat: true, lng: true },
    orderBy: { assignedAt: "asc" },
  });

  const now = Date.now();
  if (now - (lastDbWrite.get(boyId) ?? 0) > 10_000) {
    lastDbWrite.set(boyId, now);
    await db.deliveryBoy.update({ where: { id: boyId }, data: { lat: ping.lat, lng: ping.lng, heading: ping.heading ?? undefined, lastPingAt: new Date() } });
    await db.boyLocation.create({
      data: { boyId, orderId: orders.find((o) => o.status === "OUT_FOR_DELIVERY")?.id ?? orders[0]?.id ?? null, lat: ping.lat, lng: ping.lng, speed: ping.speed, heading: ping.heading, accuracy: ping.accuracy },
    });
  }

  const speedKmh = ping.speed != null ? ping.speed * 3.6 : null;
  const hotel = await getSettings();
  // With two orders on the bike: nearest customer first; the second ETA includes the first drop (+3 min handover).
  const onRoad = orders.filter((o) => o.status === "OUT_FOR_DELIVERY")
    .sort((a, b) => liveEtaMinutes(ping, a).distanceKm - liveEtaMinutes(ping, b).distanceKm);
  let acc = 0;
  let from: { lat: number; lng: number } = ping;
  onRoad.forEach((o, i) => {
    const leg = liveEtaMinutes(from, o, speedKmh);
    acc += leg.minutes;
    emitToOrder(o.id, "boy:location", {
      orderId: o.id, lat: ping.lat, lng: ping.lng, heading: ping.heading ?? null, accuracy: ping.accuracy ?? null,
      leg: "TO_CUSTOMER", etaMinutes: acc, distanceKm: liveEtaMinutes(ping, o).distanceKm, stopsBefore: i, at: now,
    });
    acc += 3;
    from = o;
  });
  for (const o of orders.filter((x) => x.status !== "OUT_FOR_DELIVERY")) {
    const toHotel = liveEtaMinutes(ping, hotel, speedKmh);
    emitToOrder(o.id, "boy:location", {
      orderId: o.id, lat: ping.lat, lng: ping.lng, heading: ping.heading ?? null, accuracy: ping.accuracy ?? null,
      leg: "TO_HOTEL", etaMinutes: toHotel.minutes, distanceKm: toHotel.distanceKm, at: now,
    });
  }
  emitToAdmin("boy:moved", { boyId, lat: ping.lat, lng: ping.lng, heading: ping.heading ?? null, orderIds: orders.map((o) => o.id), at: now });
  return { accepted: true };
}

// ---------------------------------------------------------------- server
export async function initRealtime(server: HttpServer) {
  io = new Server(server, { cors: { origin: env.corsOrigins, credentials: true }, pingInterval: 20_000 });

  if (env.redisUrl) {
    const pub = createClient({ url: env.redisUrl });
    const sub = pub.duplicate();
    await Promise.all([pub.connect(), sub.connect()]);
    io.adapter(createAdapter(pub, sub));
    redis = pub;
    console.log("[realtime] Redis adapter enabled");
  }

  io.use((socket, next) => {
    try {
      (socket.data as { user: AuthUser }).user = verifyAccess(String(socket.handshake.auth?.token ?? ""));
      next();
    } catch {
      next(new Error("UNAUTHENTICATED"));
    }
  });

  io.on("connection", (socket: Socket) => {
    const user = (socket.data as { user: AuthUser }).user;
    socket.join(`user:${user.id}`);
    if (user.role === "DELIVERY" && user.boyId) socket.join(`boy:${user.boyId}`);
    if (user.role === "ADMIN" || user.role === "STAFF") socket.join("admin");

    // Customer (own order), staff, or the assigned boy can follow an order.
    socket.on("order:join", async (orderId: string, ack?: (r: unknown) => void) => {
      const o = await db.order.findUnique({ where: { id: String(orderId) }, select: { id: true, userId: true, deliveryBoyId: true } });
      const allowed = !!o && (user.role === "ADMIN" || user.role === "STAFF" || o.userId === user.id || (user.role === "DELIVERY" && o.deliveryBoyId === user.boyId));
      if (!allowed) return ack?.({ ok: false });
      socket.join(`order:${o!.id}`);
      // Last known position straight away, so the map isn't empty until the next ping.
      if (o!.deliveryBoyId) {
        const last = await getLastPing(o!.deliveryBoyId);
        if (last) socket.emit("boy:location", { orderId: o!.id, lat: last.lat, lng: last.lng, heading: last.heading ?? null, at: last.ts });
      }
      ack?.({ ok: true });
    });
    socket.on("order:leave", (orderId: string) => socket.leave(`order:${orderId}`));

    socket.on("boy:location", async (p: Ping & { mocked?: boolean }, ack?: (r: unknown) => void) => {
      if (user.role !== "DELIVERY" || !user.boyId) return ack?.({ accepted: false, reason: "not_delivery" });
      try {
        ack?.(await handleBoyPing(user.boyId, p));
      } catch (e) {
        console.error("[realtime] ping failed", e);
        ack?.({ accepted: false, reason: "server_error" });
      }
    });
  });
  return io;
}
