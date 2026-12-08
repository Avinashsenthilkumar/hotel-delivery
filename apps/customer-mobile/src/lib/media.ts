import { API_URL } from "./config";

/**
 * Photos uploaded to the API's /media folder are saved with the address the API had then
 * (usually http://localhost:4000), which a phone can't reach. Point local / tunnel /media URLs
 * at the API address this app uses. CDN / S3 URLs pass through.
 */
export function mediaSrc(u: string | null | undefined): string | null {
  if (!u) return null;
  const m = u.match(/^(?:https?:\/\/([^/]+))?\/media\/(.+)$/);
  if (!m) return u;
  const host = m[1] ?? "";
  if (!host || /^(localhost|127\.0\.0\.1|0\.0\.0\.0|10\.0\.2\.2|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/.test(host) || /\.(trycloudflare\.com|ngrok-free\.app|ngrok\.io|ngrok\.app|loca\.lt)$/.test(host)) {
    return `${API_URL}/media/${m[2]}`;
  }
  return u;
}
