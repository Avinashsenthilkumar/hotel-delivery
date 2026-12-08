import type { Config } from "tailwindcss";

/**
 * "deep" is the hotel's brand colour. It comes from Admin → Settings → Theme colour at runtime
 * (CSS variable --brand, set by HotelProvider), so every button follows the hotel's own colour.
 */
export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#1E1B18",
        "ink-2": "#4A4440",
        mute: "#6B635C", // 5.4:1 on paper — passes WCAG AA for small text
        line: "#ECE5DC",
        paper: "#FBF8F3",
        tint: "rgb(var(--brand) / 0.08)",
        deep: { DEFAULT: "rgb(var(--brand) / <alpha-value>)", 600: "rgb(var(--brand) / 0.9)", 400: "rgb(var(--brand) / 0.75)" },
        coral: { DEFAULT: "#F26B1D", ink: "#B4470B" },
        veg: "#0F8A4B",
        nonveg: "#B3261E",
        ok: "#0F8A4B",
        gold: "#F0A500",
        night: "#171513",
      },
      fontFamily: { sans: ["var(--font-urbanist)", "var(--font-inter)", "system-ui", "sans-serif"], admin: ["var(--font-inter)", "system-ui", "sans-serif"] },
      borderRadius: { xl: "14px", "2xl": "18px", "3xl": "24px" },
      boxShadow: {
        card: "0 2px 10px rgba(30,27,24,.07)",
        up: "0 -8px 30px rgba(30,27,24,.12)",
        bar: "0 10px 26px rgb(var(--brand) / .35)",
      },
      keyframes: {
        pulseDot: { "70%": { boxShadow: "0 0 0 8px rgba(15,138,75,0)" }, "100%": { boxShadow: "0 0 0 0 rgba(15,138,75,0)" } },
        rise: { from: { transform: "translateY(16px)", opacity: "0.6" } },
      },
      animation: { pulseDot: "pulseDot 2.2s infinite", rise: "rise .25s cubic-bezier(.2,.8,.3,1)" },
    },
  },
  plugins: [],
} satisfies Config;
