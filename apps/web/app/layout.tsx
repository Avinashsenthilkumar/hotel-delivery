import type { Metadata, Viewport } from "next";
import { Inter, Urbanist } from "next/font/google";
import "leaflet/dist/leaflet.css";
import "./globals.css";
import { Providers } from "./providers";
import { serverGet } from "@/lib/server";
import { hexToRgbTriplet } from "@/lib/format";
import type { Hotel } from "@/lib/types";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
// Customer app type: Urbanist (geometric, close to the reference design). Admin keeps Inter for dense numbers.
const urbanist = Urbanist({ subsets: ["latin"], variable: "--font-urbanist", display: "swap", weight: ["400", "500", "600", "700", "800", "900"] });

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
const API_ORIGIN = new URL(process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000").origin;

/** Title, description and colour come from Admin → Settings, so renaming the hotel needs no code change. */
export async function generateMetadata(): Promise<Metadata> {
  const h = await serverGet<Hotel>("/hotel", 60);
  const name = h?.name ?? "Order food";
  return {
    metadataBase: new URL(SITE),
    title: { default: `${name} — order online`, template: `%s · ${name}` },
    description: h?.tagline ?? `Order from ${name} and track your delivery live.`,
    openGraph: { type: "website", siteName: name, locale: "en_IN", images: h?.coverUrl ? [h.coverUrl] : undefined },
    applicationName: name,
    icons: { icon: "/icon-192.png", apple: "/icon-192.png" },
    // Opened from the home screen on iPhone: full screen, no Safari bars — like the app.
    appleWebApp: { capable: true, title: name, statusBarStyle: "black-translucent" },
    formatDetection: { telephone: false },
  };
}

export async function generateViewport(): Promise<Viewport> {
  const h = await serverGet<Hotel>("/hotel", 60);
  return { themeColor: h?.themeColor ?? "#E23744", width: "device-width", initialScale: 1, viewportFit: "cover" };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const hotel = await serverGet<Hotel>("/hotel", 30);
  const brand = hotel?.themeColor ? hexToRgbTriplet(hotel.themeColor) : null;
  return (
    <html lang="en" className={`${inter.variable} ${urbanist.variable}`} style={brand ? ({ "--brand": brand } as React.CSSProperties) : undefined}>
      <head>
        <link rel="preconnect" href={API_ORIGIN} crossOrigin="anonymous" />
        <link rel="dns-prefetch" href={API_ORIGIN} />
      </head>
      <body className="font-sans lg:bg-white">
        <Providers hotel={hotel}>{children}</Providers>
      </body>
    </html>
  );
}
