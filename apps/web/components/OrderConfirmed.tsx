"use client";
/** Full-screen "Order Confirmed" moment right after placing an order (gift box + tick), then tracking. */
import Link from "next/link";

export function OrderConfirmed({ number, hotelName, cod, onTrack }: { number: string; hotelName: string; cod: boolean; onTrack: () => void }) {
  return (
    <div className="fixed inset-0 z-[3000] mx-auto flex max-w-md flex-col bg-white px-6 pb-[max(24px,env(safe-area-inset-bottom))] pt-[max(40px,env(safe-area-inset-top))]" role="dialog" aria-label="Order confirmed">
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <svg viewBox="0 0 200 170" className="w-56 animate-rise" aria-hidden>
          <g fill="rgb(var(--brand))">
            {[[30, 30, 0], [170, 40, 25], [50, 120, -20], [160, 125, 40], [100, 12, 10], [20, 80, 60], [182, 92, -35]].map(([x, y, r], i) => (
              <rect key={i} x={x} y={y} width="7" height="3" rx="1.5" transform={`rotate(${r} ${x} ${y})`} opacity={0.75} />
            ))}
            <circle cx="140" cy="20" r="3" opacity=".6" /><circle cx="64" cy="10" r="2.5" opacity=".5" /><circle cx="186" cy="60" r="2.5" opacity=".5" />
          </g>
          <path d="M58 72h84v62a8 8 0 0 1-8 8H66a8 8 0 0 1-8-8z" fill="rgb(var(--brand))" />
          <path d="M58 72h84v12H58z" fill="#000" opacity=".18" />
          <path d="M50 56l46-14 50 10-6 24-90 0z" fill="rgb(var(--brand))" />
          <path d="M92 42h16v100H92z" fill="#fff" opacity=".9" />
          <path d="M100 42c-14-22-38-14-28 0 6 7 20 4 28 0zm0 0c14-22 38-14 28 0-6 7-20 4-28 0z" fill="none" stroke="rgb(var(--brand))" strokeWidth="6" strokeLinejoin="round" />
        </svg>
        <h1 className="mt-6 text-[30px] font-black">Order Confirmed</h1>
        <p className="mt-2 max-w-[290px] text-[15px] leading-relaxed text-mute">
          Order #{number.slice(-4)} is placed. {hotelName} will accept it in a moment{cod ? " — pay the delivery partner when it arrives." : "."}
        </p>
        <span className="mt-8 grid h-14 w-14 place-items-center rounded-full bg-deep text-white shadow-[0_10px_24px_rgb(var(--brand)/.4)]">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5 9-10" /></svg>
        </span>
      </div>
      <button className="btn-black" onClick={onTrack}>Track my order</button>
      <Link href="/" className="mt-3 block py-2 text-center text-[15px] font-bold text-ink-2">Back to Home</Link>
    </div>
  );
}
