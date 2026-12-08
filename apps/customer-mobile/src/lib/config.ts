import Constants from "expo-constants";

/**
 * Where the API lives.
 *  1. EXPO_PUBLIC_API_URL (set it when building the APK, or in a .env file)
 *  2. app.json → extra.apiUrl (ignored while it still says "yourhotel")
 *  3. In development with Expo Go: the same computer that runs `expo start`, port 4000,
 *     so a phone on the same Wi-Fi finds the API without typing any IP address.
 */
function devServerApi(): string | null {
  const host = Constants.expoConfig?.hostUri?.split(":")[0];
  if (!host || !/^\d+\.\d+\.\d+\.\d+$|^localhost$/.test(host)) return null;
  return `http://${host}:4000`;
}
const extra = (Constants.expoConfig?.extra ?? {}) as { apiUrl?: string };
const configured = extra.apiUrl && !/yourhotel/i.test(extra.apiUrl) ? extra.apiUrl : null;

export const API_URL: string = (process.env.EXPO_PUBLIC_API_URL || configured || devServerApi() || "http://10.0.2.2:4000").replace(/\/$/, "");

/** Map tiles, routing and address lookup — same defaults as the web app, swappable by env var. */
export const TILE_URL = process.env.EXPO_PUBLIC_MAP_TILE_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const ROUTING_URL = process.env.EXPO_PUBLIC_ROUTING_URL || "https://router.project-osrm.org";
export const GEOCODER_URL = process.env.EXPO_PUBLIC_GEOCODER_URL || "https://nominatim.openstreetmap.org";
