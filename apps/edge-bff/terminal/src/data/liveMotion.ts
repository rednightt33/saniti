/* How a live candle moves (the user 2026-12-11, after ten ways shown side by side on one page: "Opsi 2 ya"; CHART_INTERACTIONS.md
   C17): a change of the newest candle glides to its new values in GLIDE_MS, slowing at the end, instead of jumping. Only
   the drawing glides: the page's own values (the legend, the indicators, Statistics) take the real values at once, and
   the axis label reads the real price while its box follows the candle (realOf). Pure: app/liveBar.ts runs the frames. */

export const GLIDE_MS = 250;
/** a glide whose frames came slower than 30 a second is not tried again for this long */
export const GLIDE_REST_MS = 30_000;
/** the frames of a glide (`gaps`: ms between them) came too slowly to be a movement: half of them later than 34 ms. A glide of fewer than 3 says nothing */
export const tooSlow = (gaps: readonly number[]): boolean => gaps.length >= 3 && [...gaps].sort((a, b) => a - b)[gaps.length >> 1] > 34;
/** fast at first, slow at the end, never past the target */
export const easeOut = (k: number) => { const r = 1 - Math.min(1, Math.max(0, k)); return 1 - r * r * r };

export interface Shape { o: number; h: number; l: number; c: number; v: number }

/** the candle drawn at `k` (0 the candle as it was drawn, 1 the real one): its open is the real open at once, its close
    and volume glide, and its high and low glide while always holding the body (a wick is never inside its body) */
export function between(from: Shape, to: Shape, k: number): Shape {
  if (k >= 1) return to;
  const e = easeOut(k), mix = (a: number, b: number) => a + (b - a) * e;
  const c = offGrid(mix(from.c, to.c), to.c);
  return { o:to.o, c, h:Math.max(mix(from.h, to.h), to.o, c), l:Math.min(mix(from.l, to.l), to.o, c), v:Math.max(0, mix(from.v, to.v)) };
}

/** a new candle grows from its open: flat at the open, no volume */
export const flatAt = (open: number): Shape => ({ o:open, h:open, l:open, c:open, v:0 });

/** a gliding value that can never equal an axis tick (ticks are round numbers): one that is round itself moves a hair
    towards its target, so realOf names the gliding value and nothing else */
export function offGrid(v: number, target: number): number {
  if (v === target) return v;
  let r = v, hair = (target - v) * Math.PI * 1e-8;
  for (let n = 0; n < 4 && +r.toFixed(6) === r; n++) { r += hair; hair /= 7 }
  return r;
}

/** the real value behind a value on its way (`pairs`: [drawn, real]); `v` itself when it is none of them. The axis
    formats through it, so the last-price label never reads a price that did not trade. */
export function realOf(v: number, pairs: readonly (readonly [number, number])[]): number {
  for (const [drawn, real] of pairs) if (v === drawn) return real;
  return v;
}

/* ---- the countdown to the newest candle's close (the user 2026-12-11: "detik to candle close") ---- */
/** the whole seconds until a live candle stops changing on the page: its end on the exchange's clock (`end`, Unix
    seconds, the worker's end_s) plus the feed's delay; null when either is not known or the moment has passed */
export function closesIn(end: number | null, delay: number | null, nowMs: number): number | null {
  if (end == null || delay == null) return null;
  /* A8-02: 00:00 shows for the candle's last second, then the countdown goes (CHART_INTERACTIONS.md C18: it reaches zero) */
  const r = end + delay - nowMs / 1000;
  return r > -1 ? Math.max(0, Math.ceil(r)) : null;
}
const two = (n: number) => String(n).padStart(2, '0');
/** 53:35 below an hour, 05:53:35 from an hour on */
export function countdownText(s: number): string {
  const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
  return h ? `${two(h)}:${two(m)}:${two(sec)}` : `${two(m)}:${two(sec)}`;
}
