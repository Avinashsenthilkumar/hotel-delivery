# Hotel Delivery — order online, hotel's own delivery boys, live tracking

A complete online ordering system for **one hotel (restaurant)**:

- **Customer app** (mobile web, installable): menu → cart → address on the map → UPI/card or cash → **live map tracking** of the delivery boy with ETA and OTP handover.
- **Admin dashboard** (desktop): new orders **ring and shake** → accept with cooking time / reject → food ready → **assign the hotel's own delivery boy** → live map of all boys. Menu, delivery boys, customers, offers, reports and **settings**.
- **Delivery app** (mobile web + native Android/iOS with background GPS): duty on/off, assigned orders, pickup at the hotel, navigate, OTP delivery, cash to collect, earnings.

**The hotel name, logo, colour, location, delivery radius, timings, charges, GST and dispatch rules are all set in Admin → Settings.**
Nothing is hard-coded, so the same code works for any hotel.

👉 The complete flow, statuses, assignment and tracking: **[docs/HOW-IT-WORKS.md](docs/HOW-IT-WORKS.md)**

## Run it (Windows, macOS, Linux)

Needs Node 20+ and either Docker Desktop (running) or your own PostgreSQL 14+.

```bash
npm run setup      # env files, database, packages, tables, demo data
npm run dev        # API on :4000, web on :3000
```

| App | URL | Demo login (OTP fills in automatically) |
|---|---|---|
| Customer | http://localhost:3000 | `9876543210` (has a saved address) or any number |
| Admin | http://localhost:3000/admin | Owner `9000000001` · Staff `9000000002` |
| Delivery | http://localhost:3000/delivery | `9000000201` · `9000000202` · `9000000203` |

**Real food photos:** `npm run images` (also run by `npm run setup`) gives every dish a free-licence photo — the Wikipedia article photo
for the dish, else a Wikimedia Commons search, else a similar dish's photo — plus a cover photo, and saves the photographer credit. Your own photos are better: put them in `apps/api/dish-photos/` named like the dish
(`chicken-biryani.jpg`) and run `npm run images:folder -w apps/api`, or upload in Admin → Menu.

The demo seed also creates ~4 months of delivered, rated orders so the dashboard, trends, popular dishes and ratings show real numbers
(`SEED_HISTORY=false` to skip).

Check the whole flow automatically (with `npm run dev` running in another window):

```bash
npm run simulate   # order → accept → assign → ready → GPS ride → pickup → OTP delivery, prints ✓/✗
```

Demo on real phones with live GPS (HTTPS tunnels): `npm run demo` — see **[docs/DEMO.md](docs/DEMO.md)**.

No Docker? Install PostgreSQL, create a database, and put its URL in `apps/api/.env`:
`DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/hotel?schema=public`, then `npm run setup`.

## Project layout

```
packages/core        pure business logic, unit-tested: bill, delivery fee, coupons, order state machine,
                     delivery-boy ranking, ETA, GPS noise filter, Razorpay signatures
apps/api             Express + Prisma (PostgreSQL) + Socket.IO
  prisma/schema      Settings, MenuCategory/MenuItem, Order/OrderItem/OrderEvent, Payment, DeliveryBoy, BoyLocation, Coupon…
  src/routes         hotel (public), customer, payments (Razorpay + webhook), delivery, admin, auth
  src/services       orders (create, accept, reject, assign, deliver, SLA jobs), pricing, settings, payments
  src/realtime.ts    rooms + the GPS pipeline
apps/web             Next.js 14: customer (/), admin (/admin/*), delivery (/delivery)
apps/customer-mobile Expo (React Native) customer app — same screens as the website, installable APK
apps/delivery-mobile Expo app with background GPS for delivery boys
docs/                HOW-IT-WORKS (full flow), MOBILE-APPS (run + build the APKs), DEMO (phones), GO-LIVE (checklist + deploy)
```

## Payments

Local development uses `PAYMENT_MODE=mock` (a confirm box pretends to be Razorpay). For real payments remove it and set
`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, and add the webhook in the Razorpay dashboard
(`/v1/payments/webhook`, events `payment.captured`, `payment.failed`, `refund.processed`). The server refuses to start in production with mock payments or dev OTPs.

## Maps

OpenStreetMap tiles, OSRM road routing and Nominatim address search work out of the box (free, rate-limited). For production,
set `NEXT_PUBLIC_MAP_TILE_URL`, `NEXT_PUBLIC_ROUTING_URL`, `NEXT_PUBLIC_GEOCODER_URL` to a paid or self-hosted provider (see `apps/web/.env.example`).

## Tests

```bash
npm test           # core logic (bill, statuses, assignment, ETA, GPS filter, signatures)
npm run simulate   # end-to-end against the running API
```
