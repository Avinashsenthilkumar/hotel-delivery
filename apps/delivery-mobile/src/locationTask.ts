/**
 * Background GPS for the hotel's delivery boys.
 *
 * Android runs this as a foreground service (persistent "Sharing location" notification),
 * so the OS keeps it alive with the screen off. iOS uses the "location" background mode.
 * Fixes are batched and POSTed to /v1/delivery/location — HTTP survives backgrounding,
 * WebSockets don't.
 */
import * as TaskManager from "expo-task-manager";
import * as Location from "expo-location";
import * as SecureStore from "expo-secure-store";
import Constants from "expo-constants";

export const LOCATION_TASK = "hotel-delivery-location";
// 1. EXPO_PUBLIC_API_URL (set when building, e.g. the demo tunnel link)
// 2. app.json → extra.apiUrl (ignored while it still says "yourhotel")
// 3. Development with Expo Go: the computer running `expo start`, port 4000 (phone on the same Wi-Fi)
const extraApi = (Constants.expoConfig?.extra as { apiUrl?: string } | undefined)?.apiUrl;
const devHost = Constants.expoConfig?.hostUri?.split(":")[0];
export const API_URL: string = (
  process.env.EXPO_PUBLIC_API_URL ||
  (extraApi && !/yourhotel/i.test(extraApi) ? extraApi : "") ||
  (devHost && /^\d+\.\d+\.\d+\.\d+$/.test(devHost) ? `http://${devHost}:4000` : "") ||
  "http://10.0.2.2:4000"
).replace(/\/$/, "");

type Fix = { lat: number; lng: number; accuracy: number | null; speed: number | null; heading: number | null; ts: number; mocked?: boolean };
let pending: Fix[] = [];

async function token(): Promise<string | null> {
  return SecureStore.getItemAsync("accessToken");
}

async function refresh(): Promise<string | null> {
  const rt = await SecureStore.getItemAsync("refreshToken");
  if (!rt) return null;
  const r = await fetch(`${API_URL}/v1/auth/refresh`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refreshToken: rt }) });
  if (!r.ok) return null;
  const j = await r.json();
  await SecureStore.setItemAsync("accessToken", j.accessToken);
  await SecureStore.setItemAsync("refreshToken", j.refreshToken);
  return j.accessToken;
}

export async function flush(): Promise<void> {
  if (!pending.length) return;
  const batch = pending.slice(0, 50);
  let t = await token();
  const post = (tk: string | null) =>
    fetch(`${API_URL}/v1/delivery/location`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${tk}` },
      body: JSON.stringify(batch),
    });
  try {
    let r = await post(t);
    if (r.status === 401) { t = await refresh(); r = await post(t); }
    if (r.ok) pending = pending.slice(batch.length);
  } catch {
    // offline: keep buffering (cap memory)
    if (pending.length > 500) pending = pending.slice(-500);
  }
}

TaskManager.defineTask(LOCATION_TASK, async ({ data, error }) => {
  if (error) return;
  const { locations } = data as { locations: Location.LocationObject[] };
  for (const l of locations) {
    pending.push({ lat: l.coords.latitude, lng: l.coords.longitude, accuracy: l.coords.accuracy, speed: l.coords.speed, heading: l.coords.heading, ts: l.timestamp, mocked: l.mocked ?? false }); // server rejects fake-GPS fixes
  }
  await flush();
});

export async function startTracking(): Promise<boolean> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== "granted") return false;
  const bg = await Location.requestBackgroundPermissionsAsync();
  if (bg.status !== "granted") return false;
  if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK)) return true;
  await Location.startLocationUpdatesAsync(LOCATION_TASK, {
    accuracy: Location.Accuracy.High,
    timeInterval: 4000,      // Android: at most every 4 s
    distanceInterval: 15,    // or every 15 m
    deferredUpdatesInterval: 4000,
    pausesUpdatesAutomatically: false,
    activityType: Location.ActivityType.AutomotiveNavigation,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: "On duty",
      notificationBody: "Sharing your location with the hotel and customers",
      notificationColor: "#E23744",
    },
  });
  return true;
}

export async function stopTracking(): Promise<void> {
  if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK)) await Location.stopLocationUpdatesAsync(LOCATION_TASK);
  await flush();
}
