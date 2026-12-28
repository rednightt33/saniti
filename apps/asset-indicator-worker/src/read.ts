/* One output at the newest closed candle, in the few numbers a reader needs: what it is, what it was a candle ago, how unusual that is for this coin, and
   for how long. Every number reads that candle and the ones before it only.

   pct: the share of the readings of the window (bars.ts windowOf: 30 days, at least 180 candles) below this one, equal ones counted half, so near 100
   is the highest and near 0 the lowest, and a figure that mostly stands at zero does not read as extreme there; null under 60 readings. run: candles in a row it has risen (+) or fallen (-). late: how many candles old the
   newest reading is, when it is not the newest candle's (open interest comes a minute late, the top traders a day). */
import type { Kind } from './catalog.ts';

export type Col = readonly (number | null | undefined)[];
export interface Figure { v: number; prev: number | null; pct: number | null; run: number; late?: number }
export interface Line { v: number; away: number; pct: number | null; run: number; late?: number }
export interface Running { change: number; pct: number | null; run: number; late?: number }
export interface State { v: number; for: number; late?: number }
/** ran: for how many candles it was on when it was on last; often: on how many of the window's */
export interface Flag { on: boolean; ago: number | null; ran: number; often: number; /** it was on whenever another flag of its indicator was that came on at the same moment: it says that one in general */ general?: true; late?: number }
export type Reading = Figure | Line | Running | State | Flag;

export const LEAST = 60, BACK = 20;
const is = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
/** six significant figures: a coin at 0.0000041 keeps its price, a sum of millions loses only noise */
export const sig = (v: number, n = 6): number => v === 0 ? 0 : Number(v.toPrecision(n));

function share(at: (i: number) => number | null, i: number, n: number): number | null {
  const x = at(i); if (x === null) return null;
  let seen = 0, below = 0; for (let k = i; k >= 0 && k > i - n; k--) { const y = at(k); if (y === null) continue; seen++; if (y < x) below++; else if (y === x) below += .5 }
  return seen < LEAST ? null : Math.round(1000 * below / seen) / 10;
}
function still(at: (i: number) => number | null, i: number, n: number): boolean {
  const x = at(i); let seen = 0; for (let k = i; k >= 0 && k > i - n; k--) { const y = at(k); if (y === null) continue; if (y !== x) return false; seen++ } return seen >= LEAST;
}
function runOf(at: (i: number) => number | null, i: number): number {
  let run = 0; for (let k = i; k > 0; k--) { const a = at(k), b = at(k - 1); if (a === null || b === null) break; const s = Math.sign(a - b); if (!s || run && s !== Math.sign(run)) break; run += s } return run;
}
const late = (last: number, i: number) => i < last ? { late: last - i } : {};

/** the reading of `v` at the last candle; null: it has none in the window */
export function read(kind: Kind, v: Col | undefined, close: Col, n: number): Reading | null {
  if (!v) return null;
  const last = close.length - 1, val = (i: number) => { const x = v[i]; return is(x) ? x : null };
  let i = last; while (i >= 0 && i > last - n && val(i) === null) i--;
  if (i < 0 || i <= last - n || val(i) === null) return null;
  const x = val(i)!;
  // a line that has not moved in the whole window is a setting of the indicator (Overbought 60), not a reading
  if ((kind === 'figure' || kind === 'line') && still(val, i, n)) return null;
  if (kind === 'figure') { const prev = i ? val(i - 1) : null; return { v: sig(x), prev: prev === null ? null : sig(prev), pct: share(val, i, n), run: runOf(val, i), ...late(last, i) } }
  if (kind === 'line') {
    const away = (k: number) => { const y = val(k), c = close[k]; return y && is(c) ? 100 * (c / y - 1) : null }, a = away(i);
    // the price of the newest candle, though the line may be older: how far the price is now
    const now = is(close[last]) && x ? 100 * (close[last]! / x - 1) : a; if (now === null) return null;
    return { v: sig(x), away: sig(now, 4), pct: share(away, i, n), run: runOf(val, i), ...late(last, i) };
  }
  if (kind === 'running' || kind === 'compound') { const change = (k: number) => { const a = val(k), b = k >= BACK ? val(k - BACK) : null; return a === null || b === null || kind === 'compound' && !b ? null : kind === 'compound' ? 100 * (a / b - 1) : a - b }, c = change(i); return c === null ? null : { change: sig(c), pct: share(change, i, n), run: runOf(val, i), ...late(last, i) } }
  if (kind === 'state') { let k = i; while (k > 0 && val(k - 1) === x) k--; return { v: x, for: i - k + 1, ...late(last, i) } }
  // a flag: on for so many candles, or on last so many candles ago
  const on = x === 1, runAt = (e: number) => { let k = e; while (k > 0 && val(k - 1) === 1) k--; return e - k + 1 }; let k = i, often = 0;
  for (let q = i; q >= 0 && q > i - n; q--) if (v[q] === 1) often++;
  if (on) { const ran = runAt(i); return { on, ago: ran, ran, often, ...late(last, i) } }
  while (k >= 0 && k > i - n && val(k) !== 1) k--;
  return k >= 0 && k > i - n ? { on, ago: i - k, ran: runAt(k), often, ...late(last, i) } : { on, ago: null, ran: 0, often, ...late(last, i) };
}

/** the last time `v` crossed one of its indicator's guides (RSI 30 and 70) within the window; a guide it only ever touches from one side (0 of an amount) is not one it crosses */
export interface Cross { level: number; up: boolean; ago: number }
export function crossed(v: Col | undefined, guides: readonly number[], n: number): Cross | null {
  if (!v || !guides.length) return null;
  const from = Math.max(0, v.length - n), over = (x: number, g: number) => x - g > 1e-9 * Math.abs(g), two = guides.filter(g => { let lo = false, hi = false; for (let i = from; i < v.length; i++) { const x = v[i]; if (is(x)) { lo ||= x < g; hi ||= over(x, g) } } return lo && hi });
  for (let i = v.length - 1; i > 0 && i > v.length - 1 - n; i--) { const a = v[i - 1], b = v[i]; if (!is(a) || !is(b)) continue; for (const g of two) if (over(a, g) !== over(b, g)) return { level: g, up: b > a, ago: v.length - 1 - i } }
  return null;
}
