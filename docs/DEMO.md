# Live demo on real phones

Phones only give GPS to **HTTPS** pages, so `npm run demo` opens free HTTPS links (Cloudflare quick tunnels, no account).

**One-time:** `npm run setup` (database + demo data), and install cloudflared:
`winget install --id Cloudflare.cloudflared` (Windows) or `brew install cloudflared` (macOS).

```
npm run demo        # real GPS from the delivery boy's phone
npm run demo:sim    # adds "Ride to hotel / Ride to customer" buttons (demo from one room)
```

It prints three links: customer, `/delivery`, `/admin`.

## Before the audience arrives (5 min)

1. **Admin → Settings** (laptop, owner `9000000001`): put **your** hotel name, logo, colour, and drag the map pin to where you are. Set opening hours that include now. Save.
2. Open every page once (first load compiles each page, ~20 s).
3. Delivery boy phone: `/delivery`, login `9000000201`, **Start duty**, allow location. Keep the screen on.
4. Laptop: `/admin`, click **Enable sound**.

## The demo

1. **Customer phone**: open the link → set location 1–3 km from the hotel → add dishes → cart → apply `SAVE20` → Cash on delivery → Place order.
2. **Laptop**: card shakes + rings → pick 15 min → **Accept**. Customer phone shows "Preparing · ready in ~15 min".
3. Assign **Murugan** from the dropdown → his phone rings.
4. **✓ Food ready** → his phone: "Food ready — pick it up" → he slides **picked up** (must be near the hotel).
5. He rides; the customer phone shows the bike moving with ETA; the laptop map shows him too.
6. At the door: customer reads the OTP from the order page, he types it, slides **deliver**, collects cash.
7. Laptop: Reports and "cash to collect" update.

If you can't actually ride, run `npm run demo:sim` and use **Ride to hotel / Ride to customer**, or relax the
geofence: `GEOFENCE_PICKUP_METERS=2000 GEOFENCE_DROP_METERS=2000` (PowerShell: `$env:GEOFENCE_PICKUP_METERS=2000; $env:GEOFENCE_DROP_METERS=2000; npm run demo`).

## Screen-off tracking (Android app)

```
cd apps/delivery-mobile
npx expo install
EXPO_PUBLIC_API_URL=<API https link from npm run demo> npx expo run:android
```
A real build is needed for background location (Expo Go can't do it).
