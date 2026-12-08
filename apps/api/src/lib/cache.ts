/**
 * Micro-cache for hot, read-mostly endpoints (home page, categories).
 * A few seconds of caching turns 1,000 concurrent home-page loads into one database query
 * per store, while stock shown is never more than TTL seconds old (checkout re-checks stock anyway).
 * Concurrent misses share one in-flight load ("single flight").
 */
const store = new Map<string, { at: number; value: unknown }>();
const inflight = new Map<string, Promise<unknown>>();

export async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = store.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as T;
  const running = inflight.get(key);
  if (running) return running as Promise<T>;
  const p = load()
    .then((v) => { store.set(key, { at: Date.now(), value: v }); return v; })
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
  if (store.size > 2000) store.clear();
  return p;
}

/** Drop cached entries whose key starts with prefix (e.g. after an admin price change). */
export function invalidate(prefix: string) {
  for (const k of store.keys()) if (k.startsWith(prefix)) store.delete(k);
}
