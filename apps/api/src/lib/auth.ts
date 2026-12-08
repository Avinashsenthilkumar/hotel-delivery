import { createHash, randomBytes, randomInt } from "crypto";
import jwt from "jsonwebtoken";
import { NextFunction, Request, Response } from "express";
import { Role } from "@prisma/client";
import { env } from "../env";
import { db } from "./db";
import { HttpError } from "./http";

export interface AuthUser {
  id: string;
  role: Role;
  /** Set for delivery boys. */
  boyId?: string | null;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request { user?: AuthUser }
  }
}

const ACCESS_TTL = "15m";
const REFRESH_DAYS = 30;

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const hashOtp = (phone: string, code: string) => sha256(`${phone}:${code}:${env.otpPepper}`);
export const newOtp = () => String(randomInt(100000, 1000000));
export const newDeliveryOtp = () => String(randomInt(1000, 10000));

export function signAccess(u: AuthUser): string {
  return jwt.sign({ sub: u.id, role: u.role, boyId: u.boyId ?? null }, env.jwtSecret, {
    expiresIn: ACCESS_TTL,
  });
}

export function verifyAccess(token: string): AuthUser {
  const p = jwt.verify(token, env.jwtSecret) as jwt.JwtPayload;
  return { id: p.sub as string, role: p.role as Role, boyId: p.boyId ?? null };
}

export async function issueSession(userId: string, userAgent?: string) {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, include: { boy: true } });
  const auth: AuthUser = { id: user.id, role: user.role, boyId: user.boy?.id ?? null };
  const refresh = randomBytes(32).toString("base64url");
  await db.session.create({
    data: { userId, refreshHash: sha256(refresh), userAgent, expiresAt: new Date(Date.now() + REFRESH_DAYS * 86400_000) },
  });
  return { accessToken: signAccess(auth), refreshToken: refresh, user: { ...auth, phone: user.phone, name: user.name } };
}

/** Rotates refresh tokens: each refresh token works once. */
export async function rotateSession(refresh: string) {
  const s = await db.session.findUnique({ where: { refreshHash: sha256(refresh) } });
  if (s?.revokedAt) {
    // A rotated (already used) refresh token came back: it was probably stolen. Log the user out everywhere.
    await db.session.updateMany({ where: { userId: s.userId, revokedAt: null }, data: { revokedAt: new Date() } });
    throw new HttpError(401, "SESSION_REUSED", "For your security you've been logged out. Please log in again.");
  }
  if (!s || s.expiresAt < new Date()) throw new HttpError(401, "SESSION_EXPIRED", "Please log in again");
  const user = await db.user.findUnique({ where: { id: s.userId } });
  if (!user || user.isBlocked) throw new HttpError(403, "BLOCKED", "This account is blocked. Contact support.");
  await db.session.update({ where: { id: s.id }, data: { revokedAt: new Date() } });
  return issueSession(s.userId, s.userAgent ?? undefined);
}

export function requireAuth(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const hdr = req.headers.authorization;
    if (!hdr?.startsWith("Bearer ")) return next(new HttpError(401, "UNAUTHENTICATED", "Login required"));
    try {
      req.user = verifyAccess(hdr.slice(7));
    } catch {
      return next(new HttpError(401, "TOKEN_EXPIRED", "Session expired"));
    }
    // ADMIN (owner) can open everything; STAFF only what's listed.
    if (roles.length && !roles.includes(req.user.role) && req.user.role !== "ADMIN")
      return next(new HttpError(403, "FORBIDDEN", "You do not have access to this"));
    next();
  };
}

/** Midnight in IST, as a Date — "today" for earnings and dashboards regardless of server timezone. */
export function istStartOfDay(d = new Date()): Date {
  const ist = new Date(d.getTime() + 330 * 60_000);
  ist.setUTCHours(0, 0, 0, 0);
  return new Date(ist.getTime() - 330 * 60_000);
}
