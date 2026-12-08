"use client";
import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { OtpLogin } from "@/components/OtpLogin";
import { useHotel } from "@/lib/hotel";

function Login() {
  const router = useRouter();
  const { hotel } = useHotel();
  const next = useSearchParams().get("next") ?? "/";
  return (
    <div className="min-h-screen bg-paper px-4 py-10">
      <Link href="/" className="mx-auto mb-10 block max-w-sm text-3xl font-black tracking-tight text-deep">{hotel?.name ?? "Home"}</Link>
      <OtpLogin
        subtitle="We'll send a 6-digit code to your phone."
        onDone={(t) => {
          const home = t.user.role === "DELIVERY" ? "/delivery" : (t.user.role === "ADMIN" || t.user.role === "STAFF") && next === "/" ? "/admin" : next;
          router.replace(home);
        }}
      />
    </div>
  );
}

export default function LoginPage() {
  return <Suspense><Login /></Suspense>;
}
