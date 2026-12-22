// Built with help from Claude (Anthropic).
// The maths behind every number or bar that moves on its own: how far along it is, and the value to
// show. A frame's clock can be a little earlier than performance.now(), so the share is always kept
// between 0 and 1. Without that, a gauge going from 80 to 72 could flash "721" or "-101".

/** How much of an animation is done, 0–1. Never negative, never past the end. */
export function progressOf(now: number, start: number, ms: number): number {
  if (!(ms > 0)) return 1;
  const t = (now - start) / ms;
  return Number.isFinite(t) ? Math.min(1, Math.max(0, t)) : 1;
}

/** The number to show on the way from `from` to `to` (quick start, soft stop). Always between the two. */
export function countStep(from: number, to: number, t: number): number {
  const share = Math.min(1, Math.max(0, t));
  return from + (to - from) * (1 - (1 - share) ** 3);
}
