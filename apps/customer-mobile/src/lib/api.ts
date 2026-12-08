import * as SecureStore from "expo-secure-store";
import { API_URL } from "./config";
import { fetchT } from "./http";

const KEY = "hotel.auth";

export interface SessionUser { id: string; role: "CUSTOMER" | "DELIVERY" | "STAFF" | "ADMIN"; boyId?: string | null; phone: string; name?: string | null }
export interface Tokens { accessToken: string; refreshToken: string; user: SessionUser }

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) {
    super(message);
  }
}

/** Tokens live in the phone's secure storage; a memory copy keeps every request synchronous. */
let tokens: Tokens | null = null;
const subs = new Set<() => void>();

export async function loadTokens(): Promise<Tokens | null> {
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    tokens = raw ? (JSON.parse(raw) as Tokens) : null;
  } catch {
    tokens = null;
  }
  return tokens;
}
export const readTokens = () => tokens;
export function writeTokens(t: Tokens | null) {
  tokens = t;
  (t ? SecureStore.setItemAsync(KEY, JSON.stringify(t)) : SecureStore.deleteItemAsync(KEY)).catch(() => {});
  subs.forEach((f) => f());
}
export function onAuthChange(f: () => void): () => void {
  subs.add(f);
  return () => { subs.delete(f); };
}

let refreshing: Promise<boolean> | null = null;
async function refresh(): Promise<boolean> {
  const t = tokens;
  if (!t) return false;
  refreshing ??= fetchT(`${API_URL}/v1/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken: t.refreshToken }),
  })
    .then(async (r) => {
      if (!r.ok) { writeTokens(null); return false; }
      writeTokens((await r.json()) as Tokens);
      return true;
    })
    .catch(() => false)
    .finally(() => { refreshing = null; });
  return refreshing;
}

export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown; retry?: boolean } = {}): Promise<T> {
  const t = tokens;
  let res: Response;
  try {
    res = await fetchT(`${API_URL}/v1${path}`, {
      method: opts.method ?? (opts.body ? "POST" : "GET"),
      headers: { "Content-Type": "application/json", ...(t ? { Authorization: `Bearer ${t.accessToken}` } : {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    }, 15_000);
  } catch {
    throw new ApiError(0, "NETWORK", "Can't reach the hotel right now. Check your internet connection.");
  }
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

/** Access token for the socket; refreshes if it's about to expire. */
export async function freshToken(): Promise<string | null> {
  const t = tokens;
  if (!t) return null;
  try {
    const exp = JSON.parse(globalThis.atob(t.accessToken.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).exp * 1000;
    if (exp - Date.now() < 60_000) await refresh();
  } catch { /* malformed → server will reject */ }
  return tokens?.accessToken ?? null;
}

export const msg = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);
