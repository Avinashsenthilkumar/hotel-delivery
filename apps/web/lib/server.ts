import "server-only";

/** Server-side API calls (React Server Components). Uses the private network URL when there is one. */
const API = process.env.INTERNAL_API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

/** Cached fetch: `revalidate` seconds of shared caching across all visitors. */
export async function serverGet<T>(path: string, revalidate = 15): Promise<T | null> {
  try {
    const r = await fetch(`${API}/v1${path}`, { next: { revalidate }, signal: AbortSignal.timeout(4000) });
    return r.ok ? ((await r.json()) as T) : null;
  } catch {
    return null; // page falls back to loading in the browser
  }
}
