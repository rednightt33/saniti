/* Mockup v2: made-up candles, and the setups' real rules run on them (HYPEUSDT_STRATEGIES.md section 8; the indicators are the Terminal's own
   formulas), so the table, the score, the chart's marks and the trades come from one calculation. No market data. */
import { F, ema, rma } from '../../../../apps/edge-bff/terminal/src/calc/indicators.ts';
import '../../../../apps/edge-bff/terminal/src/calc/edgeIndicators.ts';
export type Nn = number | null;
export interface Bars { t: number[]; o: number[]; h: number[]; l: number[]; c: number[] }
export const HOUR = 3600, STEP = 300;
/** a random walk with quiet and nervous spells, 5-minute candles ending at `end` */
export function walk(seed: number, n: number, p0: number, vol: number, end: number, dec: number): Bars {
  let s = seed >>> 0; const r = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 };
  const g = () => { let u = 0; for (let i = 0; i < 6; i++) u += r(); return (u - 3) * 1.414 }, rd = (v: number) => +v.toFixed(dec);
  const b: Bars = { t: [], o: [], h: [], l: [], c: [] }; let x = Math.log(p0), v = 1, d = 0, o = rd(p0);
  for (let i = 0; i < n; i++) {
    if (r() < 1 / 160) d = g() * .055; d *= .996; v = Math.max(.45, Math.min(2.6, v + (1 - v) * .03 + g() * .07));
    let hi = o, lo = o; for (let k = 0; k < 5; k++) { x += (g() * .45 * v + d) * vol; const p = rd(Math.exp(x)); hi = Math.max(hi, p); lo = Math.min(lo, p) }
    const c = rd(Math.exp(x)); b.t.push(end - (n - 1 - i) * STEP); b.o.push(o); b.h.push(hi); b.l.push(lo); b.c.push(c); o = c;
  }
  return b;
}
export function hours(b: Bars): Bars & { at: Map<number, number> } {
  const q: Bars = { t: [], o: [], h: [], l: [], c: [] }, at = new Map<number, number>();
  for (let i = 0; i < b.t.length; i++) { const h = b.t[i] - b.t[i] % HOUR, j = at.get(h);
    if (j === undefined) { at.set(h, q.t.length); q.t.push(h); q.o.push(b.o[i]); q.h.push(b.h[i]); q.l.push(b.l[i]); q.c.push(b.c[i]) } else { q.h[j] = Math.max(q.h[j], b.h[i]); q.l[j] = Math.min(q.l[j], b.l[i]); q.c[j] = b.c[i] } }
  return { ...q, at };
}
export type Key = 'A' | 'C' | 'D' | 'E';
export interface Rule { ma: number; lb: number; min: number; standby: number; tuner: number; os: number; hold: number; target: 'atr' | 'r' | null; two?: boolean }
export const RULES: Record<Key, Rule> = {
  A: { ma: 50, lb: 50, min: 2, standby: 12, tuner: 3, os: -50, hold: 24, target: 'atr' }, C: { ma: 26, lb: 50, min: 1, standby: 24, tuner: 3, os: -50, hold: 48, target: 'r' },
  D: { ma: 26, lb: 50, min: 1, standby: 12, tuner: 8, os: -40, hold: 72, target: null, two: true }, E: { ma: 26, lb: 100, min: 2, standby: 12, tuner: 3, os: -50, hold: 48, target: 'r' } };
const B = (b: Bars) => ({ O: b.o, H: b.h, L: b.l, C: b.c, V: b.c.map(() => 1) });
export interface Ind { b: Bars; h: ReturnType<typeof hours>; atr: Nn[]; brk: Nn[]; sh: Nn[]; sl: Nn[]; bull: Nn[]; bear: Nn[]; buyA: Nn[]; wt: Map<number, Nn[]>; vol: Map<string, { d: Nn[]; lo: Nn[]; hi: Nn[]; out: Nn[] }>; ema100: Nn[] }
export function indicators(b: Bars): Ind {
  const h = hours(b), tr = h.c.map((_, i) => i ? Math.max(h.h[i] - h.l[i], Math.abs(h.h[i] - h.c[i - 1]), Math.abs(h.l[i] - h.c[i - 1])) : h.h[i] - h.l[i]);
  const ps = F.alpha_price_structure(B(b)), dv = F.alpha_divergence(B(b));
  return { b, h, atr: rma(tr, 14), brk: ps.break_high, sh: ps.swing_high, sl: ps.swing_low, bull: dv.bull_div, bear: dv.bear_div, buyA: dv.buy_a, wt: new Map(), vol: new Map(), ema100: ema(h.c, 100) };
}
export const wtOf = (x: Ind, tuner: number) => { let v = x.wt.get(tuner); if (!v) x.wt.set(tuner, v = F.alpha_stochastic(B(x.b), { pullback_tuner: tuner }).wt1); return v };
export const volOf = (x: Ind, ma: number, lb: number, z = 2) => { const k = `${ma}|${lb}|${z}`; let v = x.vol.get(k); if (!v) { const f = F.alpha_volatile(B(x.h), { ma_length: ma, lookback_length: lb, z_multiplier: z }); x.vol.set(k, v = { d: f.distance, lo: f.lower_z, hi: f.upper_z, out: f.outside_down }) } return v };
/** one cluster of red dots on its way through the four conditions */
export interface Grp { low: number; from: number; last: number; dots: number[]; s: number; r: number; iBrk: number; lvl: number; iDiv: number; iOs: number; iSig: number; used: boolean }
export interface Trade { key: Key; g: Grp; i: number; e: number; p: number; sl: number; tp: number | null; x: number | null; xi: number; why: '' | 'Take profit' | 'Stop loss' | 'Time limit'; until: number; skip: boolean; dist: number }
/** `seen` takes the stage (0 to 4) at every candle: how many conditions, in their order, stood met */
export function run(x: Ind, key: Key, now: number, start = 1, seen?: Int8Array) {
  const prog = (g: Grp) => g.s === 9 ? 4 : g.s === -1 ? 0 : Math.max(g.s, g.r >= 2 ? g.r - 1 : 0) + 1;
  const c = RULES[key], { b, h } = x, vol = volOf(x, c.ma, c.lb).out, wt = wtOf(x, c.tuner); let L: Grp[] = []; const T: Trade[] = [];
  for (let i = Math.max(1, start); i <= now; i++) { const t = b.t[i];
    if (t % HOUR === 0) { const j = h.at.get(t - HOUR); if (j !== undefined && vol[j] === 1) { const ht = t - HOUR; let g = L[L.length - 1];
      if (!g || ht - g.last > 2 * HOUR) { g = { low: h.l[j], from: ht, last: ht, dots: [], s: -1, r: 0, iBrk: -1, lvl: 0, iDiv: -1, iOs: -1, iSig: -1, used: false }; L.push(g) }
      g.dots.push(j); g.last = ht; g.low = Math.min(g.low, h.l[j]); if (g.s === -1 && g.dots.length >= c.min) g.s = 0 } }
    const os = wt[i] !== null && (wt[i] as number) < c.os, en = b.c[i - 1] < b.o[i - 1] && b.c[i] > b.o[i] && b.c[i] >= b.o[i - 1];
    L = L.filter(g => t < g.last + (c.standby + 1) * HOUR);
    for (const g of [...L].reverse()) { g.low = Math.min(g.low, b.l[i]);
      if (g.s === 0) { if (x.brk[i] === 1) { g.s = 1; g.iBrk = i; g.lvl = x.sh[i] as number } } else if (g.s === 1 && os) { g.s = 2; g.iOs = i }
      if (c.two && g.s < 9) { if (g.r === 2 && os) { g.r = 3; if (g.iOs < 0) g.iOs = i } if (g.r === 0 && x.bull[i] === 1) { g.r = 1; g.iDiv = i } if (g.r === 1 && x.buyA[i] === 1) { g.r = g.s === -1 ? 0 : 2; if (g.r === 2 && g.iBrk < 0) { g.iBrk = i; g.lvl = b.c[i] } } }
      if (g.s < 9 && (g.s === 2 || g.r === 3) && en) { g.s = 9; g.iSig = i; g.used = true; const cl = b.c[i], sl0 = Math.min(g.low, cl * .99), dist = (cl - sl0) / cl * 100, end = t % HOUR === HOUR - STEP, j = h.at.get(t - t % HOUR)!, a = x.atr[end ? j : j - 1] as number;
        const p = i + 1 < b.o.length ? b.o[i + 1] : cl, sl = Math.min(g.low, p * .99), two = T[T.length - 1];
        if (two && two.i === i) { if (g.low < two.g.low) { two.g = { ...g }; two.sl = sl; two.dist = dist; two.skip = dist > 2; if (c.target === 'r') two.tp = p + 6 * (p - sl) } continue }   // two clusters on one candle are one buy, with the lower low
        T.push({ key, g: { ...g }, i, e: i + 1, p, sl, tp: c.target === 'atr' ? p + 4 * a : c.target === 'r' ? p + 6 * (p - sl) : null, x: null, xi: -1, why: '', until: i + c.hold * 12, skip: dist > 2, dist }) } }
    if (seen) for (const g of L) if (!g.used || g.iSig === i) seen[i] = Math.max(seen[i], prog(g));
    for (const q of T) if (!q.skip && q.x === null && i >= q.e) { if (q.tp !== null && b.h[i] >= q.tp) { q.x = Math.max(b.o[i], q.tp); q.xi = i; q.why = 'Take profit' } else if (t % HOUR === HOUR - STEP && b.c[i] < q.sl) { q.x = b.c[i]; q.xi = i; q.why = 'Stop loss' } else if (i >= q.until) { q.x = b.c[i]; q.xi = i; q.why = 'Time limit' } }
  }
  const live = L.filter(g => !g.used || g.iSig === now);
  live.sort((p, q) => prog(q) - prog(p) || q.last - p.last);
  return { grp: live[0] ?? null, stage: live[0] ? prog(live[0]) : 0, trades: T };
}
