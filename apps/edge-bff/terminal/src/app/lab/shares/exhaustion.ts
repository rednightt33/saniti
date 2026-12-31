/* EXEC-EXHAUSTION, shares (the user 2026-12-31: "Pasang, lalu lanjut mockup saham", then "2 dan 4 / option diatur di setting box" on its marks): Exhaustion of a share, the coin's rule
   (lab/deriv/exhaustion.ts) on what is published of a share a day: the aggressive buying and selling of the Regular board (HAKA/HAKI, the total of a day, of nobody in particular), the brokers' rows,
   the price and the volume. For a rise (a fall is its mirror):
     0 fading    a new high of the move, and the net HAKA of the rolling days down to `fade_left` % of its best in it
     1 absorbed  a net HAKA among the largest of `usual_len` days that moved the price less than `held_moved` % of what such a flow does (Absorption's rule)
     2 volume    the value traded among the largest of `usual_len` days while the price went up
     3 brokers   a new high, and what the brokers of the filters bought down to `brok_left` % of its best: the N largest net buyers, ranked anew each day (in a fall the N largest net sellers), the
                 selected ones, or all. All brokers of both investor types are both sides of every trade: that says nothing and is not known, never "no"
     4 foreign   the same of all foreign buying and selling
   The far price, 1 and 2 count for `seen` days; the others while they hold. A day without its rows is not known. */
import type { FlowRows, TradeFlow } from '../../../calc/flow';
import { BOARDS, INVESTORS } from '../../../calc/flow';
import type { Params } from '../../../calc/indicators';
import { GROUPS, isTyped, parseList, TYPE_INVESTORS } from '../../../../../shared/broker-entries';
import { count, distance, EXHAUSTION_OUTS, fading, sideOf, tally, type Side, type Told } from '../deriv/exhaustion';
import { absorbed, measure, rolled, type Col } from '../deriv/formulas';

export const ON = ['on_fade', 'on_held', 'on_vol', 'on_brok', 'on_foreign'] as const;
export interface Days { rows: FlowRows; close: (number | null)[]; high?: (number | null)[]; low?: (number | null)[]; volume: (number | null)[]; trade?: TradeFlow | null; /** broker code -> its published class, for a list that names a group */ classification?: Record<string, string> }
/** who stood on the other side of a flow of side s that ended on candle t: its largest, [broker, Rupiah] */
export type Took = (t: number, s: 1 | -1) => [string, number][];

/** what a row of the broker file counts for with these filters */
export function chosen(c: Days, p: Params, investors: readonly string[]): (k: number) => boolean {
  const R = c.rows;
  const boards = new Set(((p.boards as string[]) ?? BOARDS).map(b => (BOARDS as readonly string[]).indexOf(b))), kinds = new Set(investors.map(i => (INVESTORS as readonly string[]).indexOf(i)));
  if (p.scope !== 'selected') return k => boards.has(R.brd[k]) && kinds.has(R.inv[k]);
  /* a list whose brokers carry their investor type each has its own; the row "Investor type" is for the others */
  const typed = isTyped(p.brokers), own = new Map<number, Set<number>>();
  for (const e of parseList(p.brokers)) R.brokers.forEach((code, b) => { if (e.group ? c.classification?.[code] !== GROUPS[e.group].cls : code !== e.code) return; const has = own.get(b) ?? new Set<number>(); (typed ? TYPE_INVESTORS[e.type ?? 'FD'].map(i => INVESTORS.indexOf(i)) : [...kinds]).forEach(i => has.add(i)); own.set(b, has) });
  return k => boards.has(R.brd[k]) && !!own.get(R.b[k])?.has(R.inv[k]);
}
/** each broker's net of the last W candles, candle by candle: `at` is called with the sums of the window that ends there */
export function windows(R: FlowRows, W: number, keep: (k: number) => boolean, at: (t: number, net: Float64Array) => void) {
  /* the kept rows, day by day: counted and then put in their places, for a large share has 80,000 of them and sorting takes most of the time */
  const first = new Int32Array(R.N + 1), kept = new Uint8Array(R.n); let many = 0; for (let k = 0; k < R.n; k++) if (keep(k)) { kept[k] = 1; first[R.t[k] + 1]++; many++ } for (let t = 0; t < R.N; t++) first[t + 1] += first[t];
  const order = new Int32Array(many), next = first.slice(); for (let k = 0; k < R.n; k++) if (kept[k]) order[next[R.t[k]]++] = k;
  const net = new Float64Array(R.brokers.length), add = (t: number, s: number) => { for (let q = first[t]; q < first[t + 1]; q++) { const k = order[q]; net[R.b[k]] += s * (R.bv[k] - R.sv[k]) } };
  for (let t = 0; t < R.N; t++) { add(t, 1); if (t >= W) add(t - W, -1); at(t, net) }
}
/** whether the brokers of the W days up to t are known: the last of them has its rows (the broker file is a day behind the price), they lie within the file, and none that traded is without its rows: summed as nothing it made a
    wrong total (ERRORS M1847) */
export function windowKnown(c: Days, W: number): (t: number) => boolean {
  const R = c.rows, from = R.has.findIndex(x => x === 1), gaps = new Int32Array(R.N + 1); for (let t = 0; t < R.N; t++) gaps[t + 1] = gaps[t] + +(from >= 0 && t > from && R.has[t] !== 1 && (c.volume[t] ?? 0) > 0);
  return t => R.has[t] === 1 && from >= 0 && t - W + 1 >= from && gaps[t + 1] === gaps[Math.max(0, t - W + 1)];
}
/** the largest n of s x net, the ones above zero */
export const largest = (net: Float64Array, s: number, n: number): number[] => { const ids: number[] = []; for (let b = 0; b < net.length; b++) { const v = s * net[b]; if (!(v > 0) || ids.length === n && v <= s * net[ids[n - 1]]) continue; let j = ids.length; while (j > 0 && s * net[ids[j - 1]] < v) j--; ids.splice(j, 0, b); if (ids.length > n) ids.pop() } return ids };

export function shareExhaustion(c: Days, p: Params): Record<string, Col> & { _took: Took } {
  const R = c.rows, n = R.N, C = c.close.map((x, i, a) => x ?? a[i - 1] ?? 0) as number[], H = (c.high ?? C).map((x, i) => x ?? C[i]) as number[], L = (c.low ?? C).map((x, i) => x ?? C[i]) as number[], T = c.trade;
  const out: Record<string, Col> = Object.fromEntries([...EXHAUSTION_OUTS, 'net', 'ret', 'usual'].map(k => [k, new Array(n).fill(null)])), W = count(p.window, 5, 1), M = count(p.seen, 5, 1), N = count(p.usual_len, 120, 5), TR = count(p.trend, 20, 2), HD = count(p.held_days, 1, 1), on = ON.map(k => p[k] !== false);
  const net: Col = C.map((_, i) => T?.has[i] ? T.bv[i] - T.sv[i] : null), z = distance(C, count(p.avg_len, 50, 2)), part = (v: unknown) => (+(v as number) || 0) / 100;
  const flow = on[0] ? rolled(net, W) : null, held = on[1] ? absorbed({ fu:net, c:C } as any, { roll:HD, moved:p.held_moved, big_pct:p.held_pct, big_len:N }, n) : null;
  const worth: Col = C.map((x, i) => c.volume[i] === null || c.volume[i] === undefined ? null : x * c.volume[i]!), many = on[2] ? measure(worth, { ref:'Percentile', ref_pct:p.vol_pct, ref_len:N }) : null;

  const investors = (p.investors as string[]) ?? INVESTORS, both = p.scope === 'all' && investors.length > 1, top = count(p.top, 3, 1), bought: Col = new Array(n).fill(null), sold: Col = new Array(n).fill(null), abroad: Col = new Array(n).fill(null);
  const known = windowKnown(c, W);
  if (on[3] && !both) windows(R, W, chosen(c, p, investors), (t, x) => { if (!known(t)) return; if (p.scope === 'topn') { const sum = (ids: number[]) => ids.reduce((a, b) => a + x[b], 0); bought[t] = sum(largest(x, 1, top)); sold[t] = sum(largest(x, -1, top)) } else bought[t] = sold[t] = x.reduce((a, b) => a + b, 0) });
  if (on[4]) windows(R, W, chosen(c, { ...p, scope:'all' }, ['Foreign']), (t, x) => { if (known(t)) abroad[t] = x.reduce((a, b) => a + b, 0) });

  const sides = ([1, -1] as const).map(s => {
    const best = s > 0 ? H : L, sign: Told[] = ON.map(() => new Int8Array(n)), way = (i: number) => i > 0 && s * (C[i] - C[Math.max(0, i - M)]) > 0;
    if (flow) sign[0] = fading(flow, best, s, TR, M, part(p.fade_left)); if (on[3]) sign[3] = fading(s > 0 ? bought : sold, best, s, TR, M, part(p.brok_left)); if (on[4]) sign[4] = fading(abroad, best, s, TR, M, part(p.foreign_left));
    if (held) sign[1] = Int8Array.from(held.big, (x, i) => x === null ? -1 : +(x === 1 && s * held.net[i]! > 0));
    if (many) sign[2] = Int8Array.from(many.up, (x, i) => x === null ? -1 : +(many.st[i] === 1 && way(i)));
    return sideOf(z, s, p, sign, [false, true, true, false, false], M);
  }) as [Side, Side];
  tally(out, sides, z, p, Math.max(0, net.findIndex(x => x !== null)), ON);
  /* no figure of the absorption alone before the distance is known: the first value of any output is what a short history is told by ("Needs 50 days") */
  if (held) for (const k of ['net', 'ret', 'usual'] as const) out[k] = held[k].map((x, i) => out.far[i] === null ? null : x);

  /* the day of each candle: on an intraday chart the figures of a day stand on each of its candles, and who took it is asked by the day */
  out.day = out.far.map((x, i) => x === null ? null : i);
  /** read on the day that is asked for, so nothing is kept of the others */
  const keep = chosen(c, p, investors), took: Took = (t, s) => { if (!(R.has[t] === 1)) return []; const x = new Float64Array(R.brokers.length); for (let k = 0; k < R.n; k++) if (R.t[k] <= t && R.t[k] > t - HD && keep(k)) x[R.b[k]] += R.bv[k] - R.sv[k]; return largest(x, -s, 3).map(b => [R.brokers[b], -s * x[b]]) };
  return Object.assign(out, { _took:took }) as any;
}
