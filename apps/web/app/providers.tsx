"use client";
import { SessionProvider } from "@/lib/session";
import { CartProvider } from "@/lib/cart";
import { HotelProvider } from "@/lib/hotel";
import { ToastProvider } from "@/components/Toast";
import { DesktopNav } from "@/components/DesktopNav";
import { InstallPrompt } from "@/components/InstallPrompt";
import type { Hotel } from "@/lib/types";

export function Providers({ hotel, children }: { hotel: Hotel | null; children: React.ReactNode }) {
  return (
    <SessionProvider>
      <CartProvider>
        <HotelProvider initial={hotel}>
          <ToastProvider><DesktopNav />{children}<InstallPrompt /></ToastProvider>
        </HotelProvider>
      </CartProvider>
    </SessionProvider>
  );
}
