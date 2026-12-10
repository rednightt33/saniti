/* UD173 (the user 2026-12-10, a table of 28 Flow indicators): a reference line beside an indicator's own values, as Alpha
   Block Money's average, and which candles are above it.
   - Average: the mean of the last n values up to the candle, the candle included, only where all n exist (a gap starts
     it again): calc/flow.ts meanOfLast, the rule FL14's 10-day line had.
   - Percentile: the q-th percentile of the last n values up to the candle (linear interpolation between the closest ranks,
     Excel PERCENTILE.INC), only where all n exist.
   Both read the candle and the ones before it, never a later one. The line and the colour are drawn by the Terminal only;
   no Screener or Backtest value reads them. */
import { meanOfLast } from '../calc/flow';
import type { Series } from '../calc/flow';

export interface RefChoice { kind: 'avg' | 'pctl'; n: number; q: number }

/** the reference line chosen in p (`ref`, `ref_avg`, `ref_pct`, `ref_window`), or null when it is off */
export function refOf(p: any): RefChoice | null {
  const k = p?.ref;
  if (k === 'avg') { const n = Math.floor(Number(p.ref_avg)); return { kind:'avg', n:n >= 2 ? n : 20, q:0 } }
  if (k === 'pctl') { const n = Math.floor(Number(p.ref_window)), q = Number(p.ref_pct); return { kind:'pctl', n:n >= 2 ? n : 40, q:q > 0 && q < 100 ? q : 90 } }
  return null;
}

/** the q-th percentile of the last n values up to t, t included; missing unless all n are present */
export function percentileOfLast(x: Series, n: number, q: number): Series {
  const out: Series = new Array(x.length).fill(null);
  if (!(n >= 1) || !(q >= 0 && q <= 100)) return out;
  let run = 0;
  for (let t = 0; t < x.length; t++) {
    run = x[t] === null ? 0 : run + 1;
    if (run < n) continue;
    const w = (x.slice(t - n + 1, t + 1) as number[]).sort((a, b) => a - b), h = (n - 1) * q / 100, lo = Math.floor(h);
    out[t] = lo + 1 < n ? w[lo] + (h - lo) * (w[lo + 1] - w[lo]) : w[lo];
  }
  return out;
}

export function refLine(x: Series, c: RefChoice): Series { return c.kind === 'avg' ? meanOfLast(x, c.n) : percentileOfLast(x, c.n, c.q) }

/** whether each value is above its line: 1 above, 0 at or below, null where either is missing */
export const aboveLine = (x: Series, line: Series): Series => x.map((v, t) => v === null || line[t] === null ? null : v > (line[t] as number) ? 1 : 0);

/** the outputs a reference line is drawn for: the indicator's own series, not its helper lines */
export const REF_SKIP = new Set(['change', 'upper', 'lower', 'band', 'zero']);

/** adds `<k>_ref` (the line) and `<k>_hit` (above it) to o for every drawn output k, when a line is chosen */
export function addRefLines(o: Record<string, any>, p: any, keys: readonly string[]): Record<string, any> {
  const c = refOf(p);
  if (!c) return o;
  for (const k of keys) {
    const x = o[k]; if (!Array.isArray(x)) continue;
    const line = refLine(x, c); o[k + '_ref'] = line; o[k + '_hit'] = aboveLine(x, line);
  }
  return o;
}
