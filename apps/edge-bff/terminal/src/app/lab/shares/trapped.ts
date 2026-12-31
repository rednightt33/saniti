/* Trapped Buyers (EXEC UD1155, the user 2026-12-31: "Do you think kamu bisa buat juga indikator serupa untuk saham?", "Buat mockup pembeli nyangkut dulu ya", "Ok"): the like of the futures' Long/Short Trap for a share. What each
   broker, its foreign and its domestic clients apart, bought on balance on a day of the last `days` stands at the average price it paid that day; a day it sold on balance takes the same part of all of it. How much of what is still
   held was dearer than the close, in % of the rupiah paid. A share has no open interest and hardly any shorts: there is no other side.

   A lot is priced in the candles' own shares. Where a file keeps the lots of the days before a split as they were traded, all of that day's trading stands at another price than its candle: the day is then put on the candle's
   basis by that, so no split reads as everybody at a loss, whichever service the rows come from. */
import type { Params } from '../../../calc/indicators';
import { count } from '../deriv/exhaustion';
import type { Col } from '../deriv/formulas';
import { chosen, windowKnown, type Days } from './exhaustion';

export const TRAP_OUTS = ['trap', 'tone', 'up', 'lo', 'foreign', 'domestic', 'pct', 'pct_f', 'pct_d', 'held', 'lost', 'cost', 'day'];
const SHARES = 100, OFF_BASIS = 1.1, BEFORE = 30;
export type Who = (t: number) => [string, number][];
export function trappedBuyers(c: Days, p: Params): Record<string, Col> & { _who: Who } {
  const R = c.rows, n = R.N, C = c.close, W = count(p.days, 60, 2), keep = chosen(c, p, (p.investors as string[]) ?? ['Foreign', 'Domestic']), known = windowKnown(c, W), K = 2 * R.brokers.length, limit = Math.min(100, Math.max(50, +(p.limit as number) || 90)) - 50;
  const out: Record<string, Col> = Object.fromEntries(TRAP_OUTS.map(k => [k, new Array(n).fill(null)])), regular = new Float64Array(2 * n);
  /* a day of one buyer: all of its chosen boards together; `who` 2 x broker, one more for its domestic clients */
  const first = new Int32Array(n + 1), at = new Map<number, number>(), who: number[] = [], day: number[] = [], bv: number[] = [], bl: number[] = [], sl: number[] = [];
  for (let k = 0; k < R.n; k++) { const t = R.t[k]; if (R.brd[k] === 0) { regular[2 * t] += R.bv[k]; regular[2 * t + 1] += R.bl[k] } if (!keep(k)) continue; const id = 2 * R.b[k] + R.inv[k], key = t * K + id; let j = at.get(key); if (j === undefined) { at.set(key, j = who.length); who.push(id); day.push(t); bv.push(0); bl.push(0); sl.push(0); first[t + 1]++ } bv[j] += R.bv[k]; bl[j] += R.bl[k]; sl[j] += R.sl[k] }
  for (let t = 0; t < n; t++) first[t + 1] += first[t];
  /* the basis of a day's lots: 1, or how many times the candle's price they were traded at. One action has one factor: the middle one of it and the days before it that say about the same (never a later day) */
  const says = Array.from({ length:n }, (_, t) => { const close = C[t], hi = c.high?.[t] ?? close, lo = c.low?.[t] ?? close, paid = regular[2 * t + 1] ? regular[2 * t] / (SHARES * regular[2 * t + 1]) : 0; return close && hi && lo && paid && (paid > OFF_BASIS * hi || paid < lo / OFF_BASIS) ? 3 * paid / (hi + lo + close) : 1 });
  const basis = says.map((x, t) => { if (x === 1) return 1; const near: number[] = []; for (let d = Math.max(0, t - BEFORE); d <= t; d++) if (says[d] !== 1 && Math.abs(says[d] / x - 1) < .1) near.push(says[d]); return near.sort((a, b) => a - b)[near.length >> 1] });
  const m = who.length, next = first.slice(), W1 = new Int32Array(m), Q = new Float64Array(m), P = new Float64Array(m);
  for (let j = 0; j < m; j++) { const t = day[j], i = next[t]++, off = basis[t];
    W1[i] = who[j]; Q[i] = (bl[j] - sl[j]) * SHARES * off; P[i] = Q[i] > 0 ? bv[j] / (bl[j] * SHARES * off) : 0 }
  /* the lots of day t: `each` gets who holds them, their price and how many shares are left of them. A sale is one factor on all a buyer has (`part`), so it costs the same for one lot as for sixty */
  const all = new Float64Array(K), part = new Float64Array(K), gone = new Int32Array(K);
  const held = (t: number, each: (id: number, price: number, shares: number) => void) => {
    all.fill(0); part.fill(1); gone.fill(-1); const from = first[Math.max(0, t - W + 1)], to = first[t + 1], raw = LOTS;
    for (let i = from; i < to; i++) { const w = W1[i], q = Q[i]; if (q > 0) { raw[i] = q / part[w]; all[w] += q } else if (q < 0 && all[w] > 0) { const left = 1 + q / all[w]; if (left > 1e-9) { part[w] *= left; all[w] *= left } else { all[w] = 0; part[w] = 1; gone[w] = i } } }
    for (let i = from; i < to; i++) if (Q[i] > 0 && i > gone[W1[i]]) each(W1[i], P[i], raw[i] * part[W1[i]]);
  }, LOTS = new Float64Array(m);
  for (let t = 0; t < n; t++) { const close = C[t]; if (close === null || close === undefined || !known(t)) continue; const sum = [0, 0], lost = [0, 0]; let shares = 0; held(t, (id, price, q) => { sum[id & 1] += price * q; shares += q; if (price > close) lost[id & 1] += price * q }); const paid = sum[0] + sum[1]; out.held[t] = paid; out.day[t] = t; if (!(paid > 0)) continue;      // all of it sold again: nothing to be at a loss
    const v = 100 * (lost[0] + lost[1]) / paid, x = v - 50; out.pct[t] = v; out.trap[t] = x; out.tone[t] = x > 0 ? x >= limit ? 3 : 2 : x <= -limit ? 1 : 0; out.up[t] = limit; out.lo[t] = -limit; out.lost[t] = lost[0] + lost[1]; out.cost[t] = paid / shares;
    [[out.foreign, out.pct_f], [out.domestic, out.pct_d]].forEach(([line, pct], i) => { if (sum[i] > 0) { pct[t] = 100 * lost[i] / sum[i]; line[t] = pct[t]! - 50 } }) }
  return Object.assign(out, { _who:(t: number): [string, number][] => { const by = new Map<number, number>(), close = C[t]!; held(t, (id, price, q) => { if (price > close) by.set(id >> 1, (by.get(id >> 1) ?? 0) + price * q) }); return [...by].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([b, v]) => [R.brokers[b], v]) } }) as any;
}
