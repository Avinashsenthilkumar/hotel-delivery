"use client";
/**
 * Bottom sheet with reasons (replaces browser confirm/prompt, which look broken on phones
 * and can't be styled), and a slide-to-confirm control for irreversible delivery actions.
 */
import { useEffect, useRef, useState } from "react";
import { cx } from "@/lib/format";

export function ChoiceSheet({
  open, title, subtitle, reasons, confirmLabel, danger, allowOther = true, onClose, onConfirm,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  reasons: string[];
  confirmLabel: string;
  danger?: boolean;
  allowOther?: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void | Promise<void>;
}) {
  const [pick, setPick] = useState<string | null>(null);
  const [other, setOther] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setPick(null); setOther(""); } }, [open]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);
  if (!open) return null;
  const reason = pick === "Other" ? other.trim() : pick;
  return (
    <div className="fixed inset-0 z-[2000] flex items-end justify-center bg-ink/50 sm:items-center" onClick={(e) => e.target === e.currentTarget && onClose()} role="dialog" aria-modal="true" aria-labelledby="sheet-title">
      <div className="w-full max-w-md animate-rise rounded-t-3xl bg-white p-5 pb-[max(20px,env(safe-area-inset-bottom))] sm:rounded-3xl">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line sm:hidden" />
        <h2 id="sheet-title" className="text-lg font-extrabold">{title}</h2>
        {subtitle && <p className="muted mt-1">{subtitle}</p>}
        <div className="mt-4 grid gap-2">
          {[...reasons, ...(allowOther ? ["Other"] : [])].map((r) => (
            <button key={r} onClick={() => setPick(r)} className={cx("rounded-xl border px-3.5 py-3 text-left text-[14px] font-semibold", pick === r ? "border-deep bg-tint text-deep" : "border-line")}>
              {r}
            </button>
          ))}
          {pick === "Other" && <textarea className="input min-h-[70px]" placeholder="Tell us a little more" value={other} onChange={(e) => setOther(e.target.value)} maxLength={200} autoFocus />}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button className="btn btn-ghost" onClick={onClose}>Go back</button>
          <button className={cx("btn", danger && "btn-coral")} disabled={!reason || busy} onClick={async () => { setBusy(true); try { await onConfirm(reason!); } finally { setBusy(false); } }}>
            {busy ? "Please wait…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Drag the knob to the end to confirm. Stops accidental taps on "Picked up" / "Delivered" while riding. */
export function SlideToConfirm({ label, onConfirm, disabled, tone = "deep" }: { label: string; onConfirm: () => void | Promise<void>; disabled?: boolean; tone?: "deep" | "coral" }) {
  const track = useRef<HTMLDivElement>(null);
  const [x, setX] = useState(0);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const start = useRef(0);
  const KNOB = 52;

  const max = () => (track.current?.clientWidth ?? 300) - KNOB - 8;
  function down(e: React.PointerEvent) {
    if (disabled || busy) return;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    start.current = e.clientX - x;
    setDrag(true);
  }
  function move(e: React.PointerEvent) {
    if (!drag) return;
    setX(Math.max(0, Math.min(max(), e.clientX - start.current)));
  }
  async function up() {
    if (!drag) return;
    setDrag(false);
    if (x >= max() * 0.9) {
      setX(max());
      setBusy(true);
      try { await onConfirm(); } finally { setBusy(false); setX(0); }
    } else setX(0);
  }
  const bg = tone === "coral" ? "bg-coral" : "bg-deep";
  return (
    <div ref={track} className={cx("relative h-[60px] select-none overflow-hidden rounded-2xl", disabled ? "bg-line" : bg)} aria-disabled={disabled}>
      <div className={cx("absolute inset-0 grid place-items-center pl-10 text-[15px] font-bold", disabled ? "text-mute" : "text-white")} style={{ opacity: 1 - x / (max() || 1) }}>
        {busy ? "Please wait…" : label}
      </div>
      <button
        type="button"
        aria-label={label}
        disabled={disabled || busy}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onKeyDown={(e) => { if (e.key === "Enter" && !disabled) onConfirm(); }}
        className={cx("absolute left-1 top-1 grid h-[52px] w-[52px] touch-none place-items-center rounded-xl bg-white text-2xl shadow-card", !drag && "transition-transform duration-300")}
        style={{ transform: `translateX(${x}px)` }}
      >
        <span className={tone === "coral" ? "text-coral" : "text-deep"}>»</span>
      </button>
    </div>
  );
}
