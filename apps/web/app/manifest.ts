import type { MetadataRoute } from "next";
import { serverGet } from "@/lib/server";
import type { Hotel } from "@/lib/types";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const h = await serverGet<Hotel>("/hotel", 300);
  const name = h?.name ?? "Order food";
  return {
    name, short_name: name.slice(0, 12), description: h?.tagline ?? "Order food and track delivery live",
    start_url: "/", display: "standalone", background_color: "#FBF8F3", theme_color: h?.themeColor ?? "#E23744",
    icons: h?.logoUrl
      ? [{ src: h.logoUrl, sizes: "512x512", type: "image/webp" }]
      : [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/icon-512.png", sizes: "512x512", type: "image/png" }],
    shortcuts: [{ name: "My orders", url: "/orders" }, { name: "Delivery app", url: "/delivery" }],
  };
}
