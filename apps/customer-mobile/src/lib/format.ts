/** Paise → "₹1,234" / "₹12.50" (manual grouping: Hermes' Intl support differs between builds). */
export function rupee(paise: number): string {
  const neg = paise < 0;
  const abs = Math.abs(Math.round(paise));
  const r = Math.floor(abs / 100), p = abs % 100;
  const s = String(r);
  const last3 = s.slice(-3), rest = s.slice(0, -3);
  const grouped = rest ? rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," + last3 : last3;
  return (neg ? "-" : "") + "₹" + grouped + (p ? "." + String(p).padStart(2, "0") : "");
}

export function clock(d: string | Date): string {
  const t = new Date(d);
  const h = t.getHours(), m = t.getMinutes();
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function dateTime(d: string | Date): string {
  const t = new Date(d);
  return `${t.getDate()} ${MONTHS[t.getMonth()]} ${t.getFullYear()}, ${clock(t)}`;
}

export const telUrl = (phone: string) => `tel:+91${phone.replace(/\D/g, "").slice(-10)}`;
