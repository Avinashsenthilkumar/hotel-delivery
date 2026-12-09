"use client";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useHotel } from "@/lib/hotel";

/** The browser's install event (Chrome / Edge / Samsung Internet; Safari has none). */
interface InstallEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> }

const SNOOZE_KEY = "hotel.installSnooze";
const SNOOZE_DAYS = 7;

/**
 * Turns the website into an installable app:
 *  - registers the service worker (production only),
 *  - Android / desktop Chrome: shows our own "Install app" card and opens the browser's install dialog,
 *  - iPhone Safari (no install dialog exists): shows "Share → Add to Home Screen" instructions,
 *  - hidden once installed (opened from the home screen) and for 7 days after "Not now".
 */
export function InstallPrompt() {
  const path = usePathname() ?? "/";
  const { hotel } = useHotel();
  const [evt, setEvt] = useState<InstallEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (standalone) return;
    let snoozed = false;
    try { snoozed = Number(localStorage.getItem(SNOOZE_KEY) ?? 0) > Date.now(); } catch { /* private mode */ }
    if (snoozed) return;

    const onPrompt = (e: Event) => { e.preventDefault(); setEvt(e as InstallEvent); setTimeout(() => setShow(true), 2500); };
    const onInstalled = () => { setShow(false); setEvt(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);

    const ua = navigator.userAgent;
    const isIos = /iphone|ipad|ipod/i.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
    const isSafari = /safari/i.test(ua) && !/crios|fxios|edgios/i.test(ua);
    if (isIos && isSafari) { setIos(true); const t = setTimeout(() => setShow(true), 4000); return () => { clearTimeout(t); window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); }; }

    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); };
  }, []);

  if (!show || path.startsWith("/admin") || path.startsWith("/delivery") || path.startsWith("/checkout")) return null;
  const name = hotel?.name ?? "our";

  function later() {
    setShow(false);
    try { localStorage.setItem(SNOOZE_KEY, String(Date.now() + SNOOZE_DAYS * 86_400_000)); } catch { /* ignore */ }
  }
  async function install() {
    if (!evt) return;
    await evt.prompt();
    const { outcome } = await evt.userChoice;
    setEvt(null); setShow(false);
    if (outcome === "dismissed") later();
  }

  return (
    <div className="fixed inset-x-0 bottom-[96px] z-[970] mx-auto max-w-md px-4 animate-rise lg:inset-x-auto lg:bottom-6 lg:right-6 lg:w-[380px] lg:px-0" role="dialog" aria-label="Install the app">
      <div className="rounded-[26px] bg-white p-4 shadow-[0_16px_50px_rgba(0,0,0,.22)] ring-1 ring-line">
        <div className="flex items-center gap-3">
          <Image src="/icon-192.png" alt="" width={52} height={52} className="h-[52px] w-[52px] rounded-2xl" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[16px] font-extrabold">Install the {name} app</p>
            <p className="text-[12.5px] leading-snug text-mute">Opens like an app from your home screen — faster ordering and live tracking.</p>
          </div>
        </div>
        {ios ? (
          <p className="mt-3 rounded-2xl bg-[#F6F4F2] px-3 py-2.5 text-[13px] leading-relaxed">
            Tap <b>Share</b> <span aria-hidden>⎋</span> at the bottom of Safari, then <b>Add to Home Screen</b> <span aria-hidden>＋</span>.
          </p>
        ) : null}
        <div className="mt-3 flex gap-2">
          <button onClick={later} className="flex-1 rounded-full border border-line py-3 text-[14px] font-bold">Not now</button>
          {!ios && <button onClick={install} className="flex-1 rounded-full bg-deep py-3 text-[14px] font-bold text-white">Install app</button>}
          {ios && <button onClick={later} className="flex-1 rounded-full bg-black py-3 text-[14px] font-bold text-white">Got it</button>}
        </div>
      </div>
    </div>
  );
}
