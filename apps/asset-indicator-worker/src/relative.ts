/* A number of an output beside the ones before it: the average of the last few, how many standard deviations it stands from the mean of the last `len`, and its place among them. The
   windows are the chart's own Reference line (terminal/src/app/lab/deriv/formulas.ts `measure`), which these must agree with (tests/relative.test.ts): a value counts itself, and only values
   that are there are counted. They are fixed (the user, 2026-12-28: "untuk garis pembanding kita pakai default saja"), so a reader compares with a level of its own and never with a window of its own. */
import type { Kind } from './catalog.ts';
import { BACK } from './read.ts';
import type { Col } from './read.ts';

export interface Window { /** values of the average */ avg: number; /** values of the standard deviation and the percentile */ len: number }
/** x: the number compared. lo, hi: the percentiles it stands above and below, 0 the lowest and 100 the highest of the window; they differ where values are equal (an amount that is mostly 0) */
export interface Point { x: number; avg: number | null; sd: number | null; lo: number | null; hi: number | null }
export type At = (i: number) => number | null;

const is = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
/** the number of an output that is compared: a price level by how far the price stands from it (%), a running sum by its change over 20 candles, anything else as it is */
export function comparedOf(kind: Kind, v: Col, close: Col): At {
  const val = (i: number) => { const x = v[i]; return i >= 0 && is(x) ? x : null };
  if (kind === 'line') return i => { const y = val(i), c = close[i]; return y && is(c) ? 100 * (c / y - 1) : null };
  if (kind === 'running' || kind === 'compound') return i => { const a = val(i), b = val(i - BACK); return a === null || b === null || kind === 'running' && !whole(val, i, BACK) || kind === 'compound' && !b ? null : kind === 'compound' ? 100 * (a / b - 1) : a - b };
  return val;
}
/** whether each of the `n` candles up to `i` has its number: a running sum goes on past one that has none as if nothing was traded in it, and its change is then a smaller one (as ERRORS M1521, audit 2026-12-30) */
export function whole(at: At, i: number, n: number): boolean { for (let k = i; k > i - n; k--) if (at(k) === null) return false; return true }
/** the newest place at or before `i` that has a number, at most `n` candles back; -1: none */
export function newest(at: At, i: number, n: number): number { for (let k = i; k >= 0 && k > i - n; k--) if (at(k) !== null) return k; return -1 }

function point(x: number, back: (k: number) => number | null, w: Window): Point {
  // sums of the distances from x: sums of the figures themselves (billions) would lose the spread
  let sum = 0, sq = 0, below = 0, same = 0, seen = 0, avg: number | null = null;
  for (let k = 0; k < w.len; k++) { const y = back(k); if (y === null) break; const d = y - x; sum += d; sq += d * d; if (y < x) below++; else if (y === x) same++; seen++; if (seen === w.avg) avg = x + sum / seen }
  if (seen < w.len) return { x, avg, sd: null, lo: null, hi: null };
  const m = sum / seen, sd = Math.sqrt(Math.max(0, sq / seen - m * m));
  return { x, avg, sd: sd > 0 ? -m / sd : 0, lo: 100 * below / (seen - 1), hi: 100 * (below + same - 1) / (seen - 1) };
}
/** the point of the newest number at or before candle `i` */
export function pointAt(at: At, i: number, n: number, w: Window): Point | null {
  const end = newest(at, i, n); if (end < 0) return null;
  const vals: number[] = []; for (let k = end; k >= 0 && vals.length < w.len; k--) { const y = at(k); if (y !== null) vals.push(y) }
  return point(vals[0], k => vals[k] ?? null, w);
}
/** the point of every candle from `from` to the last of `count` */
export function pointsOf(at: At, count: number, from: number, n: number, w: Window): (Point | null)[] {
  const out: (Point | null)[] = new Array(count).fill(null), vals: number[] = []; let last = -1, p: Point | null = null;
  for (let i = 0; i < count; i++) { const y = at(i); if (y !== null) { vals.push(y); last = i; p = null } if (i < from || last < 0 || i - last >= n) continue; const e = vals.length - 1; out[i] = p ??= point(vals[e], k => vals[e - k] ?? null, w) }
  return out;
}
/** the same for a rule: candle `i` has a number of its own, or none. The sheet shows the last one known, with its age; a rule that took it was true on open interest that had not come for three hours, and a test on the same candles found
    nothing there (audit 2026-12-30) */
export const ownPointAt = (at: At, i: number, w: Window): Point | null => at(i) === null ? null : pointAt(at, i, 1, w);
/** its place among the window as one number, equal values counted half */
export const place = (p: Point): number | null => p.lo === null || p.hi === null ? null : (p.lo + p.hi) / 2;
