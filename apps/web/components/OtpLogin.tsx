"use client";
import { useEffect, useState } from "react";
import { api, ApiError, Tokens } from "@/lib/api";
import { useSession } from "@/lib/session";

/** Phone + OTP login, used by every app (customer, delivery, admin). */
export function OtpLogin({ title = "Log in", subtitle, onDone, hint }: { title?: string; subtitle?: string; onDone?: (t: Tokens) => void; hint?: string }) {
  const { signIn } = useSession();
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [pin, setPin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [cool, setCool] = useState(0);
  useEffect(() => {
    if (cool <= 0) return;
    const t = setTimeout(() => setCool((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cool]);

  async function send() {
    setBusy(true); setErr(null);
    try {
      const r = await api<{ devOtp?: string; staffPin?: boolean }>("/auth/otp/send", { body: { phone } });
      setSent(true);
      setCool(30);
      setDevOtp(r.devOtp ?? null);
      setPin(!!r.staffPin);
      setCode("");
      if (r.devOtp) setCode(r.devOtp);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Couldn't send OTP");
    } finally { setBusy(false); }
  }

  async function verify() {
    setBusy(true); setErr(null);
    try {
      const t = await api<Tokens>("/auth/otp/verify", { body: { phone, code } });
      signIn(t);
      onDone?.(t);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Couldn't verify OTP");
    } finally { setBusy(false); }
  }

  return (
    <div className="mx-auto w-full max-w-sm">
      <h1 className="text-2xl font-extrabold">{title}</h1>
      {subtitle && <p className="muted mt-1">{subtitle}</p>}
      <form
        className="mt-5"
        onSubmit={(e) => { e.preventDefault(); sent ? verify() : send(); }}
      >
        <label className="label" htmlFor="phone">Mobile number</label>
        <div className="flex items-center gap-2">
          <span className="rounded-xl border border-line bg-white px-3 py-3 text-[15px] font-semibold">+91</span>
          <input id="phone" className="input num" inputMode="numeric" autoComplete="tel-national" maxLength={10} value={phone}
            onChange={(e) => { setPhone(e.target.value.replace(/\D/g, "")); setSent(false); }} placeholder="98765 43210" />
        </div>
        {sent && (
          <>
            <label className="label" htmlFor="otp">{pin ? "6-digit staff PIN" : "6-digit OTP"}</label>
            <input id="otp" className="input num tracking-[0.4em]" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} autoFocus />
            {devOtp && <p className="muted mt-2">Development mode: OTP filled in automatically.</p>}
            {pin && <p className="muted mt-2">Admin and staff log in with the staff PIN set on the server.</p>}
          </>
        )}
        {err && <p className="mt-3 rounded-xl bg-coral/10 px-3 py-2 text-[13px] font-semibold text-coral-ink">{err}</p>}
        <button className="btn mt-5" disabled={busy || phone.length !== 10 || (sent && code.length !== 6)}>
          {busy ? "Please wait…" : sent ? "Verify and continue" : "Send OTP"}
        </button>
        {sent && <button type="button" className="mt-3 w-full text-sm font-semibold text-deep disabled:text-mute" onClick={send} disabled={busy || cool > 0}>{cool > 0 ? `Resend OTP in ${cool}s` : "Resend OTP"}</button>}
      </form>
      {hint && <p className="muted mt-6 rounded-xl bg-tint p-3">{hint}</p>}
    </div>
  );
}
