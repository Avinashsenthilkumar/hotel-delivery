# Going live: what's done, what's left, and how to deploy

> Not legal advice. Confirm licensing and compliance with a CA or food-licensing consultant before launch.

## 1. Status of the code

### Built

| Area | Status |
|---|---|
| Hotel settings (name, logo, colour, location, radius, hours, charges, GST, payments, dispatch rules) | Built |
| Menu: categories, dishes, veg/non-veg, bestseller, photos, availability switch | Built |
| Server-side bill: packing, distance-based delivery fee, free-delivery threshold, GST, coupons, tip | Built + unit-tested |
| Checkout, Razorpay (orders, signature verify, idempotent webhook, refunds), COD with limit | Built (test with Razorpay test keys first) |
| Admin live board: ring + shake, accept with cooking time, reject with reason, ready, assign boy, KOT print | Built |
| Delivery boys: add/remove, duty, suggestions (free → nearest → fair share), auto-assign option, cash to collect | Built + unit-tested ranking |
| Live GPS tracking (socket + HTTP fallback, noise filter, ETA, trail, geofence, OTP handover) | Built + unit-tested filter |
| Delivery web app (PWA) + native Expo app with background GPS | Built |
| Reports, customers, offers, staff logins (owner / staff) | Built |
| Auth: phone OTP, JWT + rotating refresh tokens, roles | Built |

### Verification status

- **Unit-tested:** `packages/core` (bill, delivery fee, coupons, state machine, delivery-boy ranking, ETA, GPS filter, Razorpay signatures).
- **Not yet run end to end:** the API, web app and Expo app were syntax- and import-checked, but not executed, because package downloads were blocked in the build environment. Run `npm run setup`, then `npm run dev`, then `npm run simulate` — it walks one order through every step and prints ✓/✗.

### Not built yet

| Feature | Notes |
|---|---|
| Push / SMS / WhatsApp order updates | Hooks are in `transition()`; add FCM / MSG91 / WhatsApp Business templates |
| Dish variants and add-ons (half / full, extra raita) | Add `MenuItemOption` + store chosen options on `OrderItem` |
| Scheduled orders, table / dine-in, takeaway | — |
| Multiple branches | One hotel per deployment today |
| Delivery boy salary payouts | Earnings are tracked; payouts are manual |

## 2. Registrations and compliance (India / Tamil Nadu)

| Item | Why | Who issues |
|---|---|---|
| Business entity (LLP / Pvt Ltd) + current account | Needed for Razorpay KYC and GST | MCA / your bank |
| **GST registration** | Mandatory for e-commerce operators. Invoices must show GSTIN. | GST portal |
| **FSSAI licence** | Every restaurant selling food needs one; show the number on the app (Settings → FSSAI). | FoSCoS (foscos.fssai.gov.in) |
| Shop & Establishment registration | For the hotel premises | Tamil Nadu Labour Dept |
| Trade licence | Hotel premises | Local municipality / corporation |
| Consumer Protection (E-Commerce) Rules 2020 | Grievance officer name and contact, return/refund policy, seller details, no fake reviews | — |
| DPDP Act 2023 | Privacy notice, consent for location data, a way to delete an account | — |
| **TRAI DLT registration** | Required before any SMS gateway will deliver OTPs: register entity, sender ID and OTP template | Jio / Airtel / Vi DLT portals |
| Razorpay KYC + webhook | Business documents, website with policies (Terms, Privacy, Refund, Shipping, Contact) | Razorpay Dashboard |
| Delivery boy insurance + agreements | Accident cover; contractor agreement; check state platform-worker welfare rules | Insurer / legal advisor |

**Code changes the compliance list implies:** add footer pages (Terms, Privacy, Refund & Cancellation, Contact, Grievance Officer) — Razorpay will not activate live mode without them — and "Delete my account".

## 3. Deploy

The API runs a **long-lived WebSocket server**, so it **can't run on Vercel functions**. Use this split:

| Piece | Recommended host | Notes |
|---|---|---|
| Web (Next.js) | Vercel | Set `NEXT_PUBLIC_API_URL`, `INTERNAL_API_URL`, `NEXT_PUBLIC_SITE_URL`; `NEXT_PUBLIC_ENABLE_SIMULATOR=false` |
| API (Express + Socket.IO) | Railway, Render, DigitalOcean App Platform, or a VPS with Docker | Needs always-on and WebSocket support. Use the `apps/api/Dockerfile`. |
| PostgreSQL | Neon, Supabase, Railway, or managed DigitalOcean/AWS RDS | |
| Redis | Upstash or Railway | Needed once you run 2+ API instances |
| Domain + HTTPS | `yourhotel.in` → web, `api.yourhotel.in` → API | Geolocation only works on HTTPS |

### Steps

1. **Database:** create the database and set `DATABASE_URL`. Run `npx prisma migrate deploy` (the API container does this on start).
2. **API env:**
   - `NODE_ENV=production`
   - strong `JWT_SECRET` and `OTP_PEPPER`
   - `OTP_MODE=msg91` with the MSG91 keys
   - Razorpay **live** keys + webhook secret
   - `CORS_ORIGINS=https://yourhotel.in`
   - `REDIS_URL`

   The server refuses to start in production with mock payments or dev OTP.
3. **Razorpay webhook:** Dashboard → Webhooks → `https://api.yourhotel.in/v1/payments/webhook`. Select events `payment.captured`, `payment.failed`, `refund.processed` and copy the secret.
4. **Seed once**, then log in as the owner and set **Settings** (name, logo, location, charges), replace the demo menu with the real one, delete the demo delivery boys and add the real ones. Change the owner number: add the real owner in Settings → Staff, log in with it, remove `9000000001`.
5. **Delivery boys:** build the Expo app (`eas build -p android`), set `extra.apiUrl` in `app.json` and share the APK — or just use `/delivery` in the phone browser.
6. **Smoke test in production with Razorpay test mode first:** place an order, pay ₹1, cancel it and confirm the refund lands.

### Monitoring (first week)

- Uptime check on `GET /health`
- Error tracking: add Sentry to the API and web (a few lines each)
- Daily Postgres backups. Managed hosts include this; turn on point-in-time recovery.
- Watch the admin dashboard for **average delivery time** and cancellations.

## 4. Running costs to expect

- **Payments:** Razorpay's standard plan is 2% per transaction + 18% GST on that fee, with no setup fee. Promotional 0% offers for new merchants exist; check current terms.
- **SMS OTP:** a few paise per SMS via MSG91 or similar, after DLT registration.
- **Hosting:** one small API instance + database handles a single hotel comfortably; Redis only when you run 2+ API instances.
- **Maps:** OpenStreetMap tiles, OSRM routing and Nominatim geocoding are free for light use but rate-limited (Nominatim: 1 request/second). For real traffic, use a paid tile provider (MapTiler, Mapbox, Stadia), self-host OSRM, and use a paid geocoder. Each is one env var to switch.

## 5. If you're selling this to hotels

- Each hotel gets its own deployment and database. Branding is all in **Admin → Settings** — no code change per client.
- Hand over: this checklist, the owner login and the delivery app. Offer menu entry + photos as a paid setup service.
- The hotel is the merchant of record: it holds its own FSSAI, GST and Razorpay accounts.
