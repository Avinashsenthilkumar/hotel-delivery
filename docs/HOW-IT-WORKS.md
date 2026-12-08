# How it works — the complete flow

One hotel (restaurant), its own menu, its own delivery boys. Three apps share one API (the customer and delivery apps come both as installable phone apps and as web pages):

| App | Who | Where | Device |
|---|---|---|---|
| **Customer app** | People ordering food | `apps/customer-mobile` (Android/iOS app) or `/` (website) | Mobile (website works on desktop too) |
| **Admin dashboard** | Owner + counter / kitchen staff | `/admin` | Desktop / laptop at the counter |
| **Delivery app** | The hotel's own delivery boys | `/delivery` (web) or `apps/delivery-mobile` (Android/iOS) | Mobile |

The hotel name, logo, colour, location, timings, delivery radius, charges, GST and dispatch rules are all set in
**Admin → Settings**. Nothing about the hotel is hard-coded, so the same code works for any hotel.

```
 Customer phone            API + database             Admin (counter PC)          Delivery boy phone
 ──────────────            ──────────────             ──────────────────          ──────────────────
 Menu → Cart → Pay  ──────▶ order PLACED ───────────▶ 🔔 ring + card shakes
                                                       Accept (cooking time) ──┐
 "Preparing · ready  ◀───── PREPARING ◀────────────────────────────────────────┘
  in ~20 min"                                          Assign delivery boy ───────────▶ 📳 phone rings: new order
                                                       ✓ Food ready  ──────────────────▶ "Food ready — pick it up"
 "Food ready"        ◀───── READY
                                                                                       at hotel (≤200 m): Slide "picked up"
 Map: boy moving     ◀───── OUT_FOR_DELIVERY ◀──────── live map ◀────── GPS every 3 s ── rides to customer
 + live ETA                  (GPS filtered,                                             "I've arrived"
 Share OTP 4821               ETA computed)                                              enters OTP 4821, collects cash (COD)
 "Delivered" ✓       ◀───── DELIVERED ───────────────▶ sales, cash to collect ◀──────── delivered
```

## 1. Customer flow (mobile)

1. **Welcome** (first visit): red screen, big headline (Settings → tagline), hero food photo, **Get Started** / **I already have an account**.
2. **Home**: dark header with **Delivery location** (tap → real map, "Use current location"), the best running offer ("20% EXTRA DISCOUNT · SAVE20"),
   search + veg filter; open/closed, delivery time, distance; round **category icons**; **Popular dishes** cards (bestsellers, ♡ save);
   then every category as a 2-column grid with **+** on each photo. Floating tab bar: Home · Cart · Search · Saved · Profile.
3. **Category page**: 2-column grid with Sort (price) / Veg–Non-veg / Price filters.
4. **Dish details**: big photo on the brand colour, veg mark, bestseller, "Delivery in N min", price, **− 01 +**, about the dish, *Add more food*, black **Add To Cart**.
5. **My Cart**: dishes with + / − steppers, **Promo code → Apply Code** (or tap an offer), **Bill Details** from the server → **Continue Order**.
6. **Payment**: UPI / Cards (Razorpay) or Cash on Delivery, **Delivery Address** card with the map, cooking note, tip, terms tick,
   **Total Amount** (tap for price details) → **Place Order**. Login by phone OTP happens here if needed.
7. **Order Confirmed** screen (gift box + tick) → **Track my order** / Back to Home.
8. **Tracking**: map with hotel 🍽️, home 🏠 and the delivery boy 🛵 moving on the road route, status headline
   ("Waiting for the hotel to accept" → "Preparing · ready in ~18 min" → "Arriving in 6 min"), timeline, the boy's name + call,
   **4-digit OTP** for the door, bill and address. Cancel only until the hotel accepts; online payments are refunded automatically on cancel / reject.
9. After delivery: rate ★. **My orders** has **Reorder**.

## 2. Hotel / admin flow (desktop)

**Dashboard** (`/admin`, the home screen): new orders waiting (shaking cards with Accept / Reject), **Preparing / Out for delivery /
Delivered today** cards (vs yesterday), **Delivery tracking** map with live ETA, **Order trends** chart (monthly / weekly), **Popular items**
(last 30 days, switch availability right there), the **delivery boys map** with avatar pins (green free, orange on delivery, grey off duty) and **Recent orders**.

**Live orders** board (`/admin/live`) — four columns:

| New | Preparing | Ready for pickup | Out for delivery |
|---|---|---|---|
| Card **shakes**, dashboard **rings every 6 s** until accepted. Pick cooking time (10/15/20/30/45 min) → **Accept**, or **Reject** with a reason (customer is told why; refund automatic). | Countdown "Ready in 12 min" / "Late by 3 min". **Assign delivery boy** (dropdown: ★ suggested first). **✓ Food ready**. | Who is picking it up and how far he is from the hotel. | Delivery boy, km to go, ~minutes. |

Right side: **live map** of all delivery boys (orange = on an order, brand colour = free, grey = off duty) and the list
of boys with status and trips today. Click any order → **full details**: customer + call, past orders, address,
items, notes, bill, timeline, **Print KOT / bill** (80 mm thermal printer), cancel, mark delivered (if his phone died), retry refund.

Top bar on every admin page: **🔔 N new**, **Enable sound**, and **Taking orders / Paused** switch (pause instantly when the kitchen is overloaded — customers see the pause message).

Other pages:

| Page | What the owner does there |
|---|---|
| All orders | Search by order no / name / phone, filter by status and dates, export CSV |
| Delivery boys | Add (name, phone, bike no.), remove, see who's on duty, last GPS, **route trail on the map**, **cash to collect** (COD money he's holding → click when he pays it in) |
| Menu | Categories, dishes, price, veg / non-veg, bestseller, **photo upload** (phone camera works), **Available** switch (staff can use this one) |
| Customers | Orders, total spent, last order, call, block |
| Offers | Coupons: ₹ off / % off with cap, min order, total uses, uses per customer, first order only, end date |
| Reports | Sales by day, orders, average order, GST, rating, cooking / riding / total minutes, top dishes, payment split, per delivery boy trips / km / pay |
| Settings | Hotel name, tagline, logo, cover, theme colour, phone, GSTIN, FSSAI, **location pin + delivery radius on the map**, opening hours, bill & delivery charges, payments, kitchen & dispatch rules, delivery boy pay, **staff logins** |

**Owner vs staff:** the owner (ADMIN) can do everything. Staff can run the live board, assign boys, switch dish availability and pause orders — not change prices, settings or staff.

## 3. Delivery boy flow (mobile)

1. The owner adds him in **Admin → Delivery boys** with his phone number.
2. He opens **/delivery** (or the Android app), logs in with OTP, taps **Start duty** → location permission → he appears on the admin map.
3. When the hotel assigns him an order his phone **rings and vibrates**. He sees: pick up from the hotel, cooking countdown, items, notes, **"Collect ₹420"** (COD) or **"Paid online — collect nothing"**, and what he earns.
4. When the kitchen marks the food ready → "Food ready — pick it up". He must be **within 200 m of the hotel** to **slide "picked up"** (stops fake pickups).
5. Card switches to the customer: address, landmark, **Navigate** (opens Google Maps), **Call customer**, **I've arrived** (customer gets a notice).
6. He asks for the OTP, types it, **slides to deliver**. 5 wrong OTPs lock it (hotel must help). He must be within 300 m of the customer.
7. Header shows trips today, earnings (+ 100% of tips) and **cash to hand over**. **History** lists past deliveries.
8. He can carry up to *N* orders at once (Settings → Max orders per delivery boy, default 2). The app lets him switch between them.

## 4. Order statuses

| Status | Meaning | Who moves it next |
|---|---|---|
| `PAYMENT_PENDING` | Online order waiting for Razorpay (10 min window) | Razorpay webhook / verify → `PLACED`; expires → `PAYMENT_FAILED` |
| `PLACED` | Paid / COD, waiting for the hotel | Hotel: Accept → `PREPARING` or Reject → `REJECTED`; customer can cancel |
| `PREPARING` | Kitchen cooking (with promised minutes) | Hotel: Food ready → `READY` |
| `READY` | Packed at the counter | Delivery boy: picked up → `OUT_FOR_DELIVERY` |
| `OUT_FOR_DELIVERY` | On the bike, live tracking | Delivery boy with OTP → `DELIVERED` |
| `DELIVERED` / `REJECTED` / `CANCELLED` | Final | — |

Every change is checked by one state machine (`packages/core/src/orderFlow.ts`) — e.g. a customer can't cancel once cooking started,
a delivery boy can't pick up food that isn't ready, nobody can cancel a delivered order — and written to the order's timeline.

## 5. How the delivery boy is chosen

Manual by default: the counter picks from a dropdown. Suggestions are ranked by `suggestBoys()`:

1. **On duty** and the phone sent GPS in the last 3 minutes
2. Carrying fewer than the max orders per boy
3. **Free boys first**, then **nearest to the hotel**, then **fewest trips today** (fair share)

Turn on **Settings → Auto-assign** and the top suggestion gets the order the moment it's accepted; orders still without a
boy are retried every 15 seconds, and the board alerts if food has been ready for 5 minutes with nobody assigned.

## 6. Live tracking — how the map moves

```
phone GPS (watchPosition, 1–5 s) ──socket "boy:location"──▶ API
       │ (socket down / app in background: HTTP POST /v1/delivery/location, batched)
       ▼
checkPing(): drop fixes with accuracy > 80 m, < 2 s apart, faster than 120 km/h (GPS jumps), out of order, or from fake-GPS apps
       ▼
last fix cached (Redis if set) · saved to the trail every 10 s
       ▼
for each of his orders:  on the way → ETA to the customer (with 2 orders: nearest first, second ETA includes the first drop)
                         not picked up yet → ETA to the hotel
       ▼
emit to room order:<id> (customer's page: marker glides, ETA updates)  +  room admin (live map)
```

- The customer's page draws the **road route** (OSRM) from the boy to the next stop and re-routes only if he leaves the line by 60 m.
- If the socket drops, the page polls every 20 s; on reconnect it re-joins and reloads.
- **Web delivery app:** keeps the screen awake (wake lock) and re-sends the last fix every 20 s. Browsers stop GPS when the screen is off.
- **Android app** (`apps/delivery-mobile`): background location as a foreground service ("On duty" notification) — tracking continues with the screen off.

## 7. Money

All amounts are stored in **paise** (integers). The bill is always calculated on the server from the database menu;
the browser only sends dish ids and quantities.

```
item total
− coupon discount
+ packing charge                    (per order, Settings)
+ delivery fee                      (₹X for the first Y km, then ₹Z per km; free above a cart value)
+ GST                               (Settings → GST %, default 5% for restaurants, on food + packing + delivery)
+ tip                               (100% to the delivery boy, no GST)
= total, rounded to the rupee       ("round off" line shows the difference)
```

Online payments: Razorpay order → Checkout → **webhook is the source of truth** (signature checked on the raw body,
each event processed once) → `PLACED`. Payment that arrives after the order closed is refunded automatically.
COD: the boy's "cash to hand over" grows on delivery; the counter clears it in Delivery boys.

## 8. Safety nets

- Not accepted in *N* minutes (Settings, default 2) → dashboard rings again every minute.
- Not accepted in *M* minutes (default 10, 0 = off) → auto-rejected with full refund.
- Coupon limits are enforced atomically, and coupons are given back when an order is cancelled / rejected / unpaid.
- One checkout at a time per customer (no double orders from double taps).
- Refresh tokens rotate; a reused token logs the user out everywhere. OTP: 5 attempts, rate-limited sends.
- Removing a delivery boy logs him out immediately.
