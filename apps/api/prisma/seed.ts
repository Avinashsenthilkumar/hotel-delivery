/**
 * Demo data: hotel settings, a full South Indian menu, staff, 3 delivery boys, a customer and coupons.
 * Change the hotel name, logo, location and charges later in Admin → Settings.
 *
 * Login phones (OTP is printed in the API console / filled in automatically in dev mode):
 *   Owner (admin)      9000000001
 *   Counter staff      9000000002
 *   Delivery boys      9000000201 · 9000000202 · 9000000203
 *   Customer           9876543210 (has a saved address) — or any other 10-digit number
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const rs = (r: number) => Math.round(r * 100);

// Thanjavur, near the New Bus Stand. Move the pin in Admin → Settings.
const HOTEL = { lat: 10.7672, lng: 79.1245 };

type Dish = [name: string, price: number, veg: boolean, desc?: string, best?: boolean];
const MENU: [string, Dish[]][] = [
  ["Starters", [
    ["Chicken 65", 180, false, "Spicy deep-fried chicken, curry leaves, green chilli", true],
    ["Gobi Manchurian", 140, true, "Crispy cauliflower tossed in Indo-Chinese sauce"],
    ["Paneer 65", 170, true, "Cottage cheese cubes, spiced and fried"],
    ["Fish Fry (Vanjaram)", 260, false, "Seer fish slice, masala-marinated, tawa fried", true],
    ["Mushroom Pepper Fry", 160, true, "Button mushroom with crushed black pepper"],
    ["Prawn Thokku", 280, false, "Prawns cooked dry in onion-tomato masala"],
  ]],
  ["Biryani", [
    ["Chicken Biryani", 220, false, "Seeraga samba rice, tender chicken, raita & brinjal curry", true],
    ["Mutton Biryani", 320, false, "Dindigul-style, seeraga samba rice", true],
    ["Egg Biryani", 160, false, "Two boiled eggs, biryani rice, raita"],
    ["Veg Biryani", 150, true, "Mixed vegetables, mild spices, raita"],
    ["Chicken 65 Biryani", 250, false, "Biryani rice topped with Chicken 65"],
    ["Prawn Biryani", 300, false, "Coastal style prawn biryani"],
  ]],
  ["Meals", [
    ["South Indian Veg Meals", 130, true, "Rice, sambar, rasam, kootu, poriyal, appalam, curd, payasam", true],
    ["Non-Veg Meals", 190, false, "Meals with chicken curry, fish curry and egg"],
    ["Curd Rice", 90, true, "With pickle and fried chilli"],
    ["Lemon Rice", 80, true],
    ["Sambar Rice", 90, true],
  ]],
  ["Dosa & Tiffin", [
    ["Masala Dosa", 90, true, "Crispy dosa with potato masala, chutneys & sambar", true],
    ["Ghee Roast", 110, true],
    ["Onion Uthappam", 90, true],
    ["Idli (2 pcs)", 50, true, "With sambar and two chutneys"],
    ["Mini Ghee Idli (14 pcs)", 90, true, "Dunked in sambar and ghee"],
    ["Pongal", 70, true, "Ven pongal with ghee, pepper and cashew"],
    ["Poori Masala", 80, true],
    ["Egg Dosa", 90, false],
  ]],
  ["Parotta & Curries", [
    ["Parotta (2 pcs)", 60, true, "Flaky layered parotta with salna"],
    ["Kothu Parotta (Chicken)", 170, false, "Minced parotta with chicken, egg and salna", true],
    ["Kothu Parotta (Veg)", 130, true],
    ["Chapathi (2 pcs)", 60, true],
    ["Chicken Chettinad", 220, false, "Karaikudi spices, thick gravy"],
    ["Mutton Chukka", 320, false, "Dry roast with pepper and shallots"],
    ["Paneer Butter Masala", 190, true],
    ["Egg Curry", 120, false],
  ]],
  ["Fried Rice & Noodles", [
    ["Chicken Fried Rice", 170, false],
    ["Veg Fried Rice", 140, true],
    ["Egg Noodles", 150, false],
    ["Schezwan Veg Noodles", 150, true],
    ["Prawn Fried Rice", 220, false, "Prawns, egg, spring onion and dry red chilli", true],
  ]],
  ["Burgers & Pizza", [
    ["Classic Chicken Burger", 179, false, "Grilled chicken patty, cheese, lettuce, tomato", true],
    ["Chicken Pepperoni Pizza", 299, false, "Stretchy mozzarella and pepperoni, 8 inch", true],
  ]],
  ["Desserts", [
    ["Gulab Jamun (2 pcs)", 60, true],
    ["Carrot Halwa", 80, true],
    ["Bread Halwa", 70, true, "Thanjavur wedding style", true],
    ["Ice Cream (Vanilla)", 60, true],
  ]],
  ["Beverages", [
    ["Filter Coffee", 30, true, "Kumbakonam degree coffee", true],
    ["Masala Tea", 25, true],
    ["Fresh Lime Soda", 60, true],
    ["Rose Milk", 60, true],
    ["Badam Milk", 70, true],
    ["Fresh Fruit Smoothie", 90, true, "Mango, kiwi-spinach or watermelon — blended fresh", true],
    ["Mineral Water (1 L)", 20, true],
  ]],
];

async function main() {
  if (process.env.NODE_ENV === "production" && process.env.SEED_FORCE !== "true") {
    throw new Error("Refusing to seed a production database. Set SEED_FORCE=true if you really mean it.");
  }

  await db.settings.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      hotelName: "Spice Garden",
      tagline: "Biryani · Meals · Tiffin — hot from our kitchen to your door",
      phone: "9000000001",
      address: "Near New Bus Stand, Thanjavur 613005",
      lat: HOTEL.lat, lng: HOTEL.lng,
      opensAt: 7 * 60, closesAt: 23 * 60,
    },
  });

  // Staff
  await db.user.upsert({ where: { phone: "9000000001" }, update: { role: "ADMIN" }, create: { phone: "9000000001", name: "Owner", role: "ADMIN" } });
  await db.user.upsert({ where: { phone: "9000000002" }, update: { role: "STAFF" }, create: { phone: "9000000002", name: "Counter", role: "STAFF" } });

  // Delivery boys (parked around the hotel)
  const boys = [
    { phone: "9000000201", name: "Murugan", vehicleNo: "TN 49 AB 2291", lat: HOTEL.lat + 0.0012, lng: HOTEL.lng - 0.001 },
    { phone: "9000000202", name: "Karthik", vehicleNo: "TN 49 BK 7710", lat: HOTEL.lat - 0.004, lng: HOTEL.lng + 0.006 },
    { phone: "9000000203", name: "Ravi", vehicleNo: "TN 49 CD 4402", lat: HOTEL.lat + 0.009, lng: HOTEL.lng + 0.004 },
  ];
  for (const b of boys) {
    const u = await db.user.upsert({ where: { phone: b.phone }, update: { role: "DELIVERY" }, create: { phone: b.phone, name: b.name, role: "DELIVERY" } });
    await db.deliveryBoy.upsert({
      where: { userId: u.id }, update: {},
      create: { userId: u.id, name: b.name, vehicleNo: b.vehicleNo, lat: b.lat, lng: b.lng },
    });
  }

  // Customer with a saved address ~2.5 km away
  const c = await db.user.upsert({ where: { phone: "9876543210" }, update: {}, create: { phone: "9876543210", name: "Priya" } });
  if (!(await db.address.count({ where: { userId: c.id } }))) {
    await db.address.create({ data: { userId: c.id, label: "Home", house: "12, 2nd Floor", area: "Medical College Road, Thanjavur", landmark: "Opp. SBI ATM", lat: 10.7598, lng: 79.1063 } });
  }

  // Menu
  if (!(await db.menuCategory.count())) {
    let ci = 0;
    for (const [cat, dishes] of MENU) {
      const category = await db.menuCategory.create({ data: { name: cat, sortOrder: ++ci } });
      let di = 0;
      for (const [name, price, isVeg, description, best] of dishes) {
        await db.menuItem.create({ data: { categoryId: category.id, name, price: rs(price), isVeg, description: description ?? null, isBestseller: !!best, sortOrder: ++di } });
      }
    }
  }

  // Coupons
  await db.coupon.upsert({ where: { code: "WELCOME50" }, update: {}, create: { code: "WELCOME50", description: "₹50 off your first order above ₹199", type: "FLAT", value: rs(50), minOrder: rs(199), firstOrderOnly: true } });
  await db.coupon.upsert({ where: { code: "SAVE20" }, update: {}, create: { code: "SAVE20", description: "20% off up to ₹100 on orders above ₹299", type: "PERCENT", value: 20, maxDiscount: rs(100), minOrder: rs(299), perUserLimit: 5 } });

  // Demo history: ~4 months of delivered, rated orders so the dashboard, trends, popular dishes and
  // dish ratings have real numbers from the first run. Skipped if any order exists.
  if (!(await db.order.count()) && process.env.SEED_HISTORY !== "false") await seedHistory();

  const items = await db.menuItem.count();
  console.log(`Seeded: hotel settings, ${items} dishes, 3 delivery boys, owner 9000000001, staff 9000000002, customer 9876543210`);
}

async function seedHistory() {
  const dishes = await db.menuItem.findMany({ where: { isDeleted: false } });
  const boys = await db.deliveryBoy.findMany();
  const names = ["Priya", "Arun", "Divya", "Karthik R", "Meena", "Suresh", "Lakshmi", "Vignesh", "Anitha", "Rahul"];
  const customers: { id: string; name: string | null; phone: string }[] = [];
  for (let i = 0; i < names.length; i++) {
    const phone = i === 0 ? "9876543210" : `98765000${String(i).padStart(2, "0")}`;
    customers.push(await db.user.upsert({ where: { phone }, update: {}, create: { phone, name: names[i] } }));
  }
  // Popular dishes come up more often (weights), like a real menu.
  const weighted = dishes.flatMap((d) => Array(d.isBestseller ? 5 : 1).fill(d) as typeof dishes);
  let seed = 42;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
  const now = Date.now();
  let made = 0;
  for (let day = 120; day >= 1; day--) {
    const perDay = Math.round(2 + (120 - day) / 25 + rnd() * 3); // slowly growing business
    for (let k = 0; k < perDay; k++) {
      const hour = pick([12, 13, 13, 14, 19, 20, 20, 21, 21, 22, 8, 9, 16]);
      const placed = new Date(now - day * 86400_000);
      placed.setUTCHours(hour - 6, 30 + Math.floor(rnd() * 55), 0, 0); // IST (UTC+5:30) hour → UTC
      const lines = new Map<string, number>();
      for (let n = 0; n < 1 + Math.floor(rnd() * 3); n++) { const d = pick(weighted); lines.set(d.id, (lines.get(d.id) ?? 0) + 1 + (rnd() < 0.2 ? 1 : 0)); }
      const its = [...lines].map(([id, qty]) => ({ d: dishes.find((x) => x.id === id)!, qty }));
      const itemTotal = its.reduce((a, l) => a + l.d.price * l.qty, 0);
      const km = Math.round((1 + rnd() * 5) * 10) / 10;
      const deliveryFee = itemTotal >= rs(499) ? 0 : rs(20) + Math.max(0, Math.ceil(km - 3)) * rs(8);
      const gst = Math.round((itemTotal + rs(10) + deliveryFee) * 0.05);
      const raw = itemTotal + rs(10) + deliveryFee + gst;
      const total = Math.round(raw / 100) * 100;
      const cod = rnd() < 0.45;
      const boy = pick(boys);
      const t = (min: number) => new Date(placed.getTime() + min * 60_000);
      const c = pick(customers);
      await db.order.create({
        data: {
          number: `H${String(placed.getUTCFullYear()).slice(2)}${String(placed.getUTCMonth() + 1).padStart(2, "0")}${String(placed.getUTCDate()).padStart(2, "0")}-${String(++made).padStart(4, "0")}`,
          userId: c.id, customerName: c.name, customerPhone: c.phone, addressText: "Thanjavur", lat: 10.76 + rnd() * 0.03, lng: 79.1 + rnd() * 0.04, distanceKm: km,
          status: "DELIVERED", paymentMethod: cod ? "COD" : "ONLINE", itemTotal, packing: rs(10), deliveryFee, gst, roundOff: total - raw, total,
          deliveryOtp: "0000", prepMinutes: 15 + Math.floor(rnd() * 10), promisedMinutes: 35, deliveryBoyId: boy.id, boyPay: rs(20) + Math.round(km * 500),
          placedAt: placed, acceptedAt: t(1), readyAt: t(17 + rnd() * 6), assignedAt: t(3), pickedUpAt: t(20 + rnd() * 5), deliveredAt: t(32 + rnd() * 12),
          cashCollected: cod ? total : 0, cashSettledAt: cod ? t(120) : null, rating: rnd() < 0.7 ? (rnd() < 0.75 ? 5 : 4) : null, createdAt: placed,
          items: { create: its.map((l) => ({ menuItemId: l.d.id, name: l.d.name, price: l.d.price, qty: l.qty, isVeg: l.d.isVeg })) },
          payments: { create: { method: cod ? "COD" : "ONLINE", amount: total, gateway: cod ? "cod" : "mock", status: "CAPTURED", gatewayOrderId: cod ? null : `seed_${made}` } },
        },
      });
    }
  }
  console.log(`Demo history: ${made} delivered orders over the last 120 days (set SEED_HISTORY=false to skip)`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => db.$disconnect());
