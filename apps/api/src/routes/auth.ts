import { timingSafeEqual } from "crypto";
import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { db } from "../lib/db";
import { bad, h, parse, HttpError } from "../lib/http";
import { hashOtp, issueSession, newOtp, requireAuth, rotateSession } from "../lib/auth";
import { sendOtpSms } from "../services/sms";
import { env } from "../env";

export const auth = Router();

const phoneSchema = z.string().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number");
// Separate limits: sending SMS costs money (per IP + phone), verifying is cheap but guessable (per IP).
const sendLimiter = rateLimit({
  windowMs: 10 * 60_000, limit: 5, standardHeaders: true, legacyHeaders: false,
  keyGenerator: (req) => `${req.ip}:${String(req.body?.phone ?? "")}`,
});
const verifyLimiter = rateLimit({ windowMs: 10 * 60_000, limit: 30, standardHeaders: true, legacyHeaders: false });

/** Admin / staff log in with STAFF_PIN when it's set and OTPs are in dev mode (shown on screen). */
async function usesStaffPin(phone: string): Promise<boolean> {
  if (!env.staffPin || env.otpMode !== "dev") return false;
  const u = await db.user.findUnique({ where: { phone }, select: { role: true } });
  return u?.role === "ADMIN" || u?.role === "STAFF";
}
function sameText(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

auth.post("/otp/send", sendLimiter, h(async (req, res) => {
  const { phone } = parse(z.object({ phone: phoneSchema }), req.body);
  const recent = await db.otp.count({ where: { phone, createdAt: { gt: new Date(Date.now() - 10 * 60_000) } } });
  if (recent >= 3) throw new HttpError(429, "TOO_MANY_OTPS", "Too many OTP requests. Try again in 10 minutes.");
  const code = newOtp();
  await db.otp.create({ data: { phone, codeHash: hashOtp(phone, code), expiresAt: new Date(Date.now() + 5 * 60_000) } });
  const pin = await usesStaffPin(phone);
  if (!pin) await sendOtpSms(phone, code);
  // Staff with a STAFF_PIN never see the OTP; everyone else gets it on screen in dev mode.
  res.json({ ok: true, expiresIn: 300, ...(pin ? { staffPin: true } : env.otpMode === "dev" ? { devOtp: code } : {}) });
}));

auth.post("/otp/verify", verifyLimiter, h(async (req, res) => {
  const { phone, code, name } = parse(z.object({ phone: phoneSchema, code: z.string().length(6), name: z.string().max(60).optional() }), req.body);
  const otp = await db.otp.findFirst({ where: { phone, usedAt: null }, orderBy: { createdAt: "desc" } });
  if (!otp || otp.expiresAt < new Date()) throw bad("OTP expired. Request a new one.", "OTP_EXPIRED");
  if (otp.attempts >= 5) throw bad("Too many wrong attempts. Request a new OTP.", "OTP_LOCKED");
  const ok = (await usesStaffPin(phone)) ? sameText(code, env.staffPin) : otp.codeHash === hashOtp(phone, code);
  if (!ok) {
    await db.otp.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
    throw bad("Incorrect OTP", "OTP_WRONG");
  }
  await db.otp.update({ where: { id: otp.id }, data: { usedAt: new Date() } });

  let user = await db.user.findUnique({ where: { phone } });
  if (!user) user = await db.user.create({ data: { phone, name: name ?? null } });
  else if (name && !user.name) user = await db.user.update({ where: { id: user.id }, data: { name } });
  if (user.isBlocked) throw new HttpError(403, "BLOCKED", "This account is blocked. Contact support.");
  res.json(await issueSession(user.id, req.headers["user-agent"]));
}));

auth.post("/refresh", h(async (req, res) => {
  const { refreshToken } = parse(z.object({ refreshToken: z.string().min(20) }), req.body);
  res.json(await rotateSession(refreshToken));
}));

auth.post("/logout", h(async (req, res) => {
  const { refreshToken } = parse(z.object({ refreshToken: z.string() }), req.body);
  const { sha256 } = await import("../lib/auth");
  await db.session.updateMany({ where: { refreshHash: sha256(refreshToken) }, data: { revokedAt: new Date() } });
  res.json({ ok: true });
}));

auth.get("/me", requireAuth(), h(async (req, res) => {
  const u = await db.user.findUniqueOrThrow({ where: { id: req.user!.id }, include: { boy: true } });
  res.json({ id: u.id, phone: u.phone, name: u.name, email: u.email, role: u.role, boyId: u.boy?.id ?? null });
}));

auth.patch("/me", requireAuth(), h(async (req, res) => {
  const body = parse(z.object({ name: z.string().min(1).max(60).optional(), email: z.string().email().optional() }), req.body);
  res.json(await db.user.update({ where: { id: req.user!.id }, data: body, select: { id: true, name: true, email: true, phone: true } }));
}));
