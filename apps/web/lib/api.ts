"use client";

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
const KEY = "hotel.auth";

export interface SessionUser {
  id: string;
  role: "CUSTOMER" | "DELIVERY" | "STAFF" | "ADMIN";
  boyId?: string | null;
  phone: string;
  name?: string | null;
}
export interface Tokens { accessToken: string; refreshToken: string; user: SessionUser }

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) {
    super(message);
  }
}

export function readTokens(): Tokens | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Tokens) : null;
  } catch {
    return null;
  }
}
export function writeTokens(t: Tokens | null) {
  try {
    if (t) localStorage.setItem(KEY, JSON.stringify(t));
    else localStorage.removeItem(KEY);
  } catch { /* private mode */ }
  window.dispatchEvent(new Event("hotel:auth"));
}

let refreshing: Promise<boolean> | null = null;
async function refresh(): Promise<boolean> {
  const t = readTokens();
  if (!t) return false;
  refreshing ??= fetch(`${API_URL}/v1/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken: t.refreshToken }),
  })
    .then(async (r) => {
      if (!r.ok) { writeTokens(null); return false; }
      writeTokens((await r.json()) as Tokens);
      return true;
    })
    .finally(() => { refreshing = null; });
  return refreshing;
}

export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown; retry?: boolean } = {}): Promise<T> {
  const t = readTokens();
  const res = await fetch(`${API_URL}/v1${path}`, {
    method: opts.method ?? (opts.body ? "POST" : "GET"),
    headers: {
      "Content-Type": "application/json",
      ...(t ? { Authorization: `Bearer ${t.accessToken}` } : {}),
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  if (res.status === 401 && t && opts.retry !== false) {
    if (await refresh()) return api<T>(path, { ...opts, retry: false });
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = (data as { error?: { code: string; message: string; details?: unknown } }).error;
    throw new ApiError(res.status, e?.code ?? "ERROR", e?.message ?? "Something went wrong", e?.details);
  }
  return data as T;
}

/** Access token for sockets; refreshes if it's about to expire. */
export async function freshToken(): Promise<string | null> {
  const t = readTokens();
  if (!t) return null;
  try {
    const exp = JSON.parse(atob(t.accessToken.split(".")[1])).exp * 1000;
    if (exp - Date.now() < 60_000) await refresh();
  } catch { /* malformed → server will reject */ }
  return readTokens()?.accessToken ?? null;
}

/**
 * Upload an image (admin: dish photo, logo, cover) to an API path.
 * Big phone photos are shrunk in the browser first, so uploads are quick on mobile data.
 */
export async function uploadImage(path: string, file: File): Promise<Record<string, string>> {
  let body: Blob = file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    if (scale < 1 || file.size > 1_500_000) {
      const c = document.createElement("canvas");
      c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
      c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
      body = await new Promise<Blob>((r, j) => c.toBlob((b) => (b ? r(b) : j(new Error("resize failed"))), "image/jpeg", 0.88));
    }
  } catch { /* old browser: send original */ }
  const send = async () => fetch(`${API_URL}/v1${path}`, {
    method: "POST",
    headers: { "Content-Type": body.type || "image/jpeg", Authorization: `Bearer ${readTokens()?.accessToken ?? ""}` },
    body,
  });
  let res = await send();
  if (res.status === 401 && (await refresh())) res = await send();
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data?.error?.code ?? "ERROR", data?.error?.message ?? "Upload failed");
  return data;
}
