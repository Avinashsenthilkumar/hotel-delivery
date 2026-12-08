# Phone apps (React Native / Expo)

| App | Folder | For |
|---|---|---|
| Customer app | `apps/customer-mobile` | People ordering food — Welcome, Home, Dish, My Cart, Payment, Order Confirmed, live tracking |
| Delivery app | `apps/delivery-mobile` | The hotel's delivery boys — orders, pickup, OTP delivery, GPS even with the screen off |

Both talk to the same API as the website. Hotel name, colour, photos, menu and offers come from **Admin → Settings / Menu**,
so the apps need no code changes per hotel (only the app name and icon in `app.json` for the Play Store listing).

These two folders are **not** part of the root `npm install` — each has its own `node_modules`.

## 1. Run on your phone (Expo Go)

1. Start the backend first, in the project folder: `npm run dev` (API on port 4000).
2. Install **Expo Go** from the Play Store / App Store. Phone and computer on the **same Wi-Fi**.
3. In a second terminal:

```powershell
cd apps\customer-mobile
npm install
npx expo install expo@latest
npx expo install --fix
npx expo start
```

4. Scan the QR code with Expo Go (Android) or the Camera app (iPhone).
   The app finds the API by itself: it uses the computer that runs `expo start`, port 4000.
   If Windows asks whether Node.js may use the network, allow **Private networks**.

`npx expo install expo@latest` + `--fix` moves the project to the Expo SDK that the current Expo Go supports
(Expo Go only opens projects made for its own SDK version). Run it once after the first `npm install`.

Same steps for `apps\delivery-mobile` (log in with a delivery boy number, e.g. 9000000201).
Expo Go can't keep GPS running with the screen off — build the APK for that.

**Phone can't connect?** Check `http://<computer-IP>:4000/health` opens in the phone's browser. If not: same Wi-Fi?
Firewall allowing Node.js? Or set the address yourself before `npx expo start`:
`$env:EXPO_PUBLIC_API_URL="http://192.168.1.5:4000"`.

## 2. Build an APK to share / install

```powershell
npm install -g eas-cli
eas login                       # free Expo account
cd apps\customer-mobile
$env:EXPO_PUBLIC_API_URL="https://api.yourhotel.in"   # your live API (an APK can't use your laptop's Wi-Fi address)
eas build -p android --profile preview
```

EAS builds in the cloud and gives a download link for the `.apk`. For the Play Store use `--profile production` (an `.aab`).
Before publishing, change `name`, `slug`, `android.package` and the icon in `app.json` to the hotel's own.

Instead of the env var you can put the live API in `app.json → extra.apiUrl`.

## What works where

| | Expo Go | APK |
|---|---|---|
| Menu, cart, coupons, login (OTP), checkout, COD | ✓ | ✓ |
| Razorpay (UPI / cards / netbanking) | ✓ (checkout page inside the app; UPI apps open via intent) | ✓ |
| Live tracking map (OpenStreetMap — no Google key) | ✓ | ✓ |
| Delivery boy GPS with screen off | ✗ | ✓ |

Maps use OpenStreetMap tiles, OSRM routing and Nominatim search by default (free, rate-limited). For production set
`EXPO_PUBLIC_MAP_TILE_URL`, `EXPO_PUBLIC_ROUTING_URL`, `EXPO_PUBLIC_GEOCODER_URL` to a paid or self-hosted provider.
