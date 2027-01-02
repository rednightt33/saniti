/* The account curves of the AI Trader tab (the user 2026-12-28, with a drawing: BTC over the whole week, the AI leaving its line where it began). One amount of money: held in BTC until an AI began, and run by the AI
   from there. So an AI above the line of BTC did better than BTC since it began, whenever that was. */
import type { AiOne } from './ai-types.ts';
import { waits } from './ai-view.ts';
import type { BarsAnswer } from './types.ts';

export type Price = [number, number];
/** BTC's closes at their time, and the price now. Without its candles: the prices the accounts were written down with */
export function btcOf(bars: BarsAnswer | null, traders: readonly AiOne[], price: number | null, now: number): Price[] {
  const out: Price[] = []; if (bars) { let gap = 0, s = 0; for (let i = 0; i < bars.n; i++) { while (s < bars.skip.length && bars.skip[s][0] === i) gap += bars.skip[s++][1]; out.push([bars.t0 + (i + gap + 1) * bars.step, bars.c[i]]) } }
  else { const at = new Map<number, number>(); for (const t of traders) for (const [k, , b] of t.points) if (b) at.set(k, b); out.push(...[...at].sort((a, b) => a[0] - b[0])) }
  const cut = out.filter(p => p[0] < now); if (price) cut.push([now, price]); return cut;
}
/** the last price known at a moment, or the first one there is */
export function at(btc: readonly Price[], t: number): number | null { let a = 0, b = btc.length; while (a < b) { const m = (a + b) >> 1; if (btc[m][0] <= t) a = m + 1; else b = m } return btc.length ? btc[Math.max(0, a - 1)][1] : null }
export const began = (t: AiOne, now: number): number => t.began?.[0] ?? t.points[0]?.[0] ?? now;
/** BTC when the AI began: as it was written down at that moment, for an hour's candle is up to an hour away from it; else from its line */
const first = (t: AiOne, btc: readonly Price[], now: number): number | null => t.began?.[1] ?? at(btc, began(t, now));
/** what `money` would be now, had it been put in BTC when the AI began */
export function held(t: AiOne, btc: readonly Price[], now: number): number | null { const a = first(t, btc, now), z = btc.at(-1)?.[1]; return a && z ? t.limits.start_balance * z / a : null }
/** how much more (%) the AI has than BTC would have given since it began */
export function versus(t: AiOne, btc: readonly Price[], now: number): number | null { const h = held(t, btc, now); return h ? 100 * (t.value / h - 1) : null }

/** whose lines are drawn: the AIs that run (the user 2027-01-02: "clean up yang gak aktif dari chart"). One that is paused stays while a position of it runs, and where `who` names it; all of them paused: all, for an empty chart says nothing */
export const drawn = (traders: readonly AiOne[], who: string): readonly AiOne[] => traders.every(t => t.paused) ? traders : traders.filter(t => !t.paused || t.trader === who || t.open.some(x => !waits(x)));

export interface Curve { who: AiOne | null; t: number[]; y: number[]; /** where the AI leaves BTC's line; null: before the period, or before the points that are kept */ from: { t: number; y: number } | null }
/** the lines of a period in dollars: BTC first. `base`: the AI whose balance the dollars are exactly; another one stands where its money would be, had it begun with what `base`'s was worth in BTC then */
export function curves(traders: readonly AiOne[], base: AiOne, btc: readonly Price[], now: number, span: number): Curve[] {
  const start = span ? now - span : Math.min(...traders.map(t => began(t, now))) - 7 * 86400, b0 = first(base, btc, now), bal = base.limits.start_balance, inside = btc.filter(p => p[0] >= start);
  const out: Curve[] = b0 && inside.length > 1 ? [{ who: null, t: inside.map(p => p[0]), y: inside.map(p => bal * p[1] / b0), from: null }] : [];
  for (const who of traders) {
    // its first row stands under the hour it is in, and was written when it began
    const t0 = began(who, now), a = b0 && first(who, btc, now), scale = (a && b0 ? bal * a / b0 : bal) / who.limits.start_balance, all = [...who.points.filter(p => p[0] < now).map(p => [Math.max(p[0], t0), p[1]]), [now, who.value]], k = all.findLastIndex(p => p[0] < start), cut = all.slice(Math.max(0, k));
    if (k >= 0) cut[0] = [start, cut[0][1]]; out.push({ who, t: cut.map(p => p[0]), y: cut.map(p => p[1] * scale), from: t0 >= start && (who.points[0]?.[0] ?? now) <= t0 ? { t: t0, y: cut[0][1] * scale } : null });
  }
  return out;
}
/** labels of these heights, each as near as it can stand to the line it names: none over another, none outside [top, bottom] while there is room */
export function stack(want: readonly number[], height: readonly number[], top: number, bottom: number, gap = 8): number[] {
  const out: number[] = []; let y = top; want.forEach((w, i) => { out[i] = Math.max(w, y); y = out[i] + height[i] + gap }); let end = bottom; for (let i = out.length - 1; i >= 0; i--) { out[i] = Math.min(out[i], end - height[i]); end = out[i] - gap } return out;
}
