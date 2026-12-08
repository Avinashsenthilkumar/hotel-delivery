const API = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000").replace(/\/$/, "");

/**
 * Photos uploaded to the API's own /media folder are stored with the address the API had at the time
 * (usually http://localhost:4000). On a phone over a tunnel that address doesn't work, so point any
 * local or tunnel /media URL at the API address this site is using now. CDN / S3 URLs pass through.
 */
export function mediaSrc(u: string): string;
export function mediaSrc(u: string | null | undefined): string | null;
export function mediaSrc(u: string | null | undefined): string | null {
  if (!u) return null;
  const m = u.match(/^(?:https?:\/\/([^/]+))?\/media\/(.+)$/);
  if (!m) return u;
  const host = m[1] ?? "";
  if (!host || /^(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/.test(host) || /\.(trycloudflare\.com|ngrok-free\.app|ngrok\.io|ngrok\.app|loca\.lt)$/.test(host)) {
    return `${API}/media/${m[2]}`;
  }
  return u;
}
