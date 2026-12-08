"use client";
import { clock, rupee } from "./format";
import type { Order } from "./types";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/**
 * Prints a Kitchen Order Ticket (KOT) + customer bill on any printer, sized for 80 mm thermal paper
 * (works with the usual USB/Bluetooth receipt printers via the browser's print dialog).
 */
export function printKot(o: Order, hotel: { name: string; address?: string; gstin?: string | null; phone?: string | null }) {
  const w = window.open("", "kot", "width=380,height=640");
  if (!w) return;
  const items = o.items.map((i) => `<tr><td>${i.qty} × ${esc(i.name)}</td><td class="r">${rupee(i.price * i.qty)}</td></tr>`).join("");
  const row = (l: string, v: number, neg = false) => (v ? `<tr><td>${l}</td><td class="r">${neg ? "− " : ""}${rupee(v)}</td></tr>` : "");
  w.document.write(`<!doctype html><html><head><title>KOT ${esc(o.number)}</title><style>
    @page { size: 80mm auto; margin: 4mm; } body { font: 13px/1.35 ui-monospace, Menlo, Consolas, monospace; width: 72mm; margin: 0; color: #000; }
    h1 { font-size: 16px; text-align: center; margin: 0 0 2px; } .c { text-align: center; } .r { text-align: right; } table { width: 100%; border-collapse: collapse; }
    td { padding: 2px 0; vertical-align: top; } hr { border: 0; border-top: 1px dashed #000; margin: 6px 0; } .big { font-size: 18px; font-weight: 700; }
  </style></head><body>
    <h1>${esc(hotel.name)}</h1>${hotel.address ? `<div class="c">${esc(hotel.address)}</div>` : ""}${hotel.gstin ? `<div class="c">GSTIN ${esc(hotel.gstin)}</div>` : ""}
    <hr><div class="big c">KOT · #${esc(o.number.slice(-4))}</div><div class="c">${new Date(o.placedAt ?? o.createdAt).toLocaleString("en-IN")}</div>
    <hr><table>${o.items.map((i) => `<tr><td class="big">${i.qty} ×</td><td class="big">${esc(i.name)}</td></tr>`).join("")}</table>
    ${o.instructions ? `<hr><b>Note:</b> ${esc(o.instructions)}` : ""}
    <hr><b>Bill</b><table>${items}${row("Discount", o.discount, true)}${row("Packing", o.packing)}${row("Delivery", o.deliveryFee)}${row("GST", o.gst)}${row("Tip", o.tip)}
    <tr><td class="big">TOTAL</td><td class="r big">${rupee(o.total)}</td></tr></table>
    <div>${o.paymentMethod === "COD" ? "CASH ON DELIVERY — COLLECT " + rupee(o.total) : "PAID ONLINE"}</div>
    <hr><b>${esc(o.customerName ?? "Customer")}</b> · ${esc(o.customerPhone)}<br>${esc(o.addressText)}
    ${o.deliveryBoy ? `<hr>Delivery: ${esc(o.deliveryBoy.name)}` : ""}<hr><div class="c">Printed ${clock(new Date())}</div>
    <script>window.onload = () => { window.print(); setTimeout(() => window.close(), 300); }</script>
  </body></html>`);
  w.document.close();
}
