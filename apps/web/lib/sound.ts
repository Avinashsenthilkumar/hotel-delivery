"use client";
/**
 * New-order ring for the admin dashboard, made with Web Audio (no sound file needed).
 * Browsers only allow sound after the user has clicked once on the page, so the
 * dashboard shows "Enable sound" until then.
 */
let ctx: AudioContext | null = null;

export function unlockSound(): boolean {
  try {
    ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === "suspended") ctx.resume();
    return true;
  } catch { return false; }
}
export const soundReady = () => !!ctx && ctx.state === "running";

function tone(freq: number, start: number, dur: number, gain = 0.25) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = "sine";
  o.frequency.value = freq;
  g.gain.setValueAtTime(0, ctx.currentTime + start);
  g.gain.linearRampToValueAtTime(gain, ctx.currentTime + start + 0.02);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + dur);
  o.connect(g).connect(ctx.destination);
  o.start(ctx.currentTime + start);
  o.stop(ctx.currentTime + start + dur + 0.05);
}

/** "Ding-dong-ding" — loud enough for a kitchen. */
export function ring() {
  if (!soundReady()) return;
  [0, 0.28, 0.56].forEach((t, i) => tone(i === 1 ? 660 : 880, t, 0.35, 0.3));
  [1.1, 1.38, 1.66].forEach((t, i) => tone(i === 1 ? 660 : 880, t, 0.35, 0.3));
}

export function blip() {
  if (soundReady()) tone(520, 0, 0.18, 0.15);
}
