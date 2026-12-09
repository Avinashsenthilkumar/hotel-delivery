/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  output: "standalone",
  images: {
    // Product photos come from the API's /media (local), or your S3/R2/CDN bucket in production.
    remotePatterns: [{ protocol: "https", hostname: "**" }, { protocol: "http", hostname: "localhost" }, { protocol: "http", hostname: "127.0.0.1" }],
    formats: ["image/avif", "image/webp"],
    deviceSizes: [360, 414, 640, 828, 1080, 1280],
    imageSizes: [48, 64, 96, 128, 160, 200, 256, 384],
    minimumCacheTTL: 60 * 60 * 24 * 30, // media URLs are content-hashed, safe to cache long
  },
  compress: true,
  poweredByHeader: false,
  async headers() {
    const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
    const wsApi = api.replace(/^http/, "ws");
    const csp = [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' https://checkout.razorpay.com",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data:",
      `connect-src 'self' ${api} ${wsApi} https://router.project-osrm.org https://nominatim.openstreetmap.org https://lumberjack.razorpay.com https://api.razorpay.com ${process.env.NEXT_PUBLIC_ROUTING_URL ?? ""} ${process.env.NEXT_PUBLIC_GEOCODER_URL ?? ""}`,
      "frame-src https://api.razorpay.com https://checkout.razorpay.com",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
    ].join("; ");
    return [{
      // Service worker: always check for a new version, and let it control the whole site.
      source: "/sw.js",
      headers: [{ key: "Cache-Control", value: "no-cache" }, { key: "Service-Worker-Allowed", value: "/" }],
    }, {
      source: "/(.*)",
      headers: [
        // Only in production: the dev server needs eval for hot reload.
        ...(process.env.NODE_ENV === "production" ? [{ key: "Content-Security-Policy", value: csp }] : []),
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "geolocation=(self), camera=(self)" },
      ],
    }];
  },
};
export default nextConfig;
