"use client";
/**
 * First-visit welcome screen (red, big headline, hero food photo, Get Started).
 * Shown once per browser; the headline and photo come from Admin → Settings (tagline, cover photo).
 */
import Image from "next/image";
import Link from "next/link";
import { useHotel } from "@/lib/hotel";
import { mediaSrc } from "@/lib/media";

export function Welcome({ onStart, heroUrl }: { onStart: () => void; heroUrl?: string | null }) {
  const { hotel } = useHotel();
  const hero = mediaSrc(heroUrl ?? hotel?.coverUrl ?? null);
  const name = hotel?.name ?? "";
  return (
    <div className="fixed inset-0 z-[3000] mx-auto flex max-w-md flex-col overflow-hidden bg-deep text-white">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,.18),transparent_45%),radial-gradient(circle_at_80%_90%,rgba(0,0,0,.25),transparent_55%)]" />
      <h1 className="relative mt-[max(56px,env(safe-area-inset-top))] px-6 text-center text-[44px] font-black leading-[1.02] tracking-tight [text-wrap:balance]">
        {hotel?.tagline && hotel.tagline.length < 36 ? hotel.tagline : `Step into ${name || "great food"}`}
      </h1>
      <div className="relative mx-auto mt-4 aspect-square w-[88%] flex-1">
        {hero ? <Image src={hero} alt="" fill priority sizes="400px" className="rounded-full object-cover shadow-[0_30px_60px_rgba(0,0,0,.35)]" />
          : <div className="grid h-full place-items-center text-[150px] drop-shadow-[0_30px_40px_rgba(0,0,0,.35)]" aria-hidden>🍔</div>}
      </div>
      <div className="relative space-y-3 px-6 pb-[max(28px,env(safe-area-inset-bottom))] pt-6">
        <button onClick={onStart} className="w-full rounded-full bg-white/90 py-4 text-[17px] font-bold text-deep">Get Started</button>
        <Link href="/login?next=/" onClick={onStart} className="block w-full rounded-full border-2 border-white/80 py-[14px] text-center text-[17px] font-bold">I already have an account</Link>
        <p className="pt-2 text-center text-[12.5px] leading-relaxed text-white/85">
          By continuing you accept {name ? `${name}'s` : "our"} <b>Terms of Service</b> and <b>Privacy Policy</b>, to enjoy safe food delivery.
        </p>
      </div>
    </div>
  );
}
