import { NextFunction, Request, Response } from "express";
import { ZodError, type ZodTypeAny, type z } from "zod";

export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) {
    super(message);
  }
}

export const bad = (msg: string, code = "BAD_REQUEST", details?: unknown) => new HttpError(400, code, msg, details);
export const notFound = (what = "Resource") => new HttpError(404, "NOT_FOUND", `${what} not found`);
export const forbidden = (msg = "Not allowed") => new HttpError(403, "FORBIDDEN", msg);
export const conflict = (msg: string, code = "CONFLICT", details?: unknown) => new HttpError(409, code, msg, details);

/** Wraps async handlers so thrown errors reach the error middleware. */
export const h =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) =>
    fn(req, res, next).catch(next);

/** Validated + defaulted value (output type, so `.default()` fields are never undefined). */
export function parse<S extends ZodTypeAny>(schema: S, data: unknown): z.output<S> {
  const r = schema.safeParse(data);
  if (!r.success) throw bad("Invalid input", "VALIDATION", r.error.flatten());
  return r.data;
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } });
  }
  if (err instanceof ZodError) {
    return res.status(400).json({ error: { code: "VALIDATION", message: "Invalid input", details: err.flatten() } });
  }
  console.error(`[${req.method} ${req.path}]`, err);
  res.status(500).json({ error: { code: "INTERNAL", message: "Something went wrong" } });
}
