/* Breakout Quality of a share: the coin's rule (lab/deriv/breakout.ts) with what is published of a share a day: HAKA/HAKI, the value traded, how far beyond the level the day closed, the largest brokers and
   the foreigners. HAKA/HAKI and the value are the day's own, the brokers and the foreigners those of `window` days together */
import type { Params } from '../../../calc/indicators';
import { breakout } from '../deriv/breakout';
import { count } from '../deriv/exhaustion';
import { measure, type Col } from '../deriv/formulas';
import { chosen, largest, windowKnown, windows, type Days } from './exhaustion';

export const BREAK_SHARE_ON = ['on_flow', 'on_vol', 'on_clear', 'on_brok', 'on_foreign'] as const;
/** whether the newest candle still runs: a day until its close at 16:30, a week until its Friday's, a month until its last weekday's; which of them it is is read from how far apart they stand */
export function stillRuns(dates: readonly string[], now = Date.now()): boolean {
  const days = dates.slice(-7).map(d => Date.parse(d.slice(0, 10) + 'T00:00:00Z') / 864e5), last = days.at(-1); if (days.length < 3 || last === undefined) return false;
  const gaps = days.slice(1).map((d, i) => d - days[i]).sort((a, b) => a - b), step = gaps[gaps.length >> 1], at = new Date(last * 864e5); let end = last;
  if (step > 20) end = Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 0) / 864e5; else if (step > 4) end = last + (5 - at.getUTCDay());
  while ([0, 6].includes(new Date(end * 864e5).getUTCDay())) end--; return now < (end * 24 + 9.5) * 36e5;
}
/** a share's prices as this reads them: a day without a trade stands on the close before it */
export function pricesOf(c: { close: readonly (number | null)[]; high?: readonly (number | null)[] | null; low?: readonly (number | null)[] | null }): { C: number[]; H: number[]; L: number[] } {
  const C = c.close.map((x, i, a) => x ?? a[i - 1] ?? 0) as number[]; return { C, H:(c.high ?? C).map((x, i) => x ?? C[i]) as number[], L:(c.low ?? C).map((x, i) => x ?? C[i]) as number[] };
}
/** the breakouts themselves, without their supports: what the prices alone tell (an alert's reading, lab/deriv/alertOutputs.ts `light`) */
export const shareBreaks = (c: Parameters<typeof pricesOf>[0], p: Params): Record<string, Col> => { const { C, H, L } = pricesOf(c); return breakout(C, H, L, p, [], []) };
export function shareBreakout(c: Days, p: Params): Record<string, Col> {
  const R = c.rows, n = R.N, { C, H, L } = pricesOf(c), T = c.trade, W = count(p.window, 5, 1), N = count(p.usual_len, 120, 5), top = count(p.top, 3, 1), clear = +p.clear_atr || 0;
  const usual = (v: Col, pct: unknown) => measure(v, { ref:'Percentile', ref_pct:pct, ref_len:N }).st, known = windowKnown(c, W), sum = (x: Float64Array) => x.reduce((a, b) => a + b, 0);
  const investors = (p.investors as string[]) ?? ['Foreign', 'Domestic'], both = p.scope === 'all' && investors.length > 1 /* every purchase is a sale: all brokers together are nobody's side */, side: Col = new Array(n).fill(null), abroad: Col = new Array(n).fill(null);
  /* the largest net buyers against the largest net sellers: which of the two is the stronger; of chosen brokers, or one investor type of all, their own net */
  if (!both) windows(R, W, chosen(c, p, investors), (t, x) => { if (!known(t)) return; const of = (ids: number[]) => ids.reduce((a, b) => a + x[b], 0); side[t] = p.scope === 'topn' ? of(largest(x, 1, top)) + of(largest(x, -1, top)) : sum(x) });
  windows(R, W, chosen(c, { ...p, scope:'all' }, ['Foreign']), (t, x) => { if (known(t)) abroad[t] = sum(x) });
  const flow = usual(C.map((_, i) => T?.has[i] ? T.bv[i] - T.sv[i] : null), p.flow_pct), vol = usual(C.map((x, i) => c.volume[i] === null || c.volume[i] === undefined ? null : x * c.volume[i]!), p.vol_pct), brok = usual(side, p.brok_pct), foreign = usual(abroad, p.foreign_pct);
  const of = (v: Col, is: (x: number, s: number) => boolean) => (i: number, s: 1 | -1) => v[i] === null || v[i] === undefined ? -1 : +is(v[i]!, s);
  const out = breakout(C, H, L, p, [of(flow, (x, s) => x === s), of(vol, x => x === 1), (_i, _s, far) => Number.isNaN(far) ? -1 : +(far >= clear - 1e-9), of(brok, (x, s) => x === s), of(foreign, (x, s) => x === s)], BREAK_SHARE_ON);
  out.day = out.bar.map((x, i) => x === null ? null : i); return out;
}
