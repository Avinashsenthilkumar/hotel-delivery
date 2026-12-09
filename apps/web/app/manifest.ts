import type { MetadataRoute } from "next";
import { serverGet } from "@/lib/server";
import type { Hotel } from "@/lib/types";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const h = await serverGet<Hotel>("/hotel", 300);
  const name = h?.name ?? "Order food";
  return {
    id: "/", name, short_name: name.slice(0, 12), description: h?.tagline ?? "Order food and track delivery live",
    start_url: "/?source=app", scope: "/", display: "standalone", display_override: ["standalone", "minimal-ui"],
    orientation: "portrait", background_color: "#FFFFFF", theme_color: h?.themeColor ?? "#E23744", categories: ["food", "shopping"],
    // PNG icons are always listed: browsers need a 192 px and a 512 px icon before they offer "Install app".
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [{ name: "My orders", url: "/orders" }, { name: "Search dishes", url: "/search" }],
  };
}
