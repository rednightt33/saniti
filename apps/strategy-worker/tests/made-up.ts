/* Made-up candles and, beside the engine, the research's own reading of the four Merah setups (HYPEUSDT_STRATEGIES.md section 8, the
   script that measured them): written apart from src/engine.ts, so a mistake of one shows against the other. No market data. */
import { F, rma } from '../../edge-bff/terminal/src/calc/indicators.ts';
import '../../edge-bff/terminal/src/calc/edgeIndicators.ts';
import type { Bars } from '../src/bars.ts';
import { KIND_SPECS, Series } from '../src/kinds.ts';
import { loadBook, readBook } from '../src/setups.ts';
import type { Setup } from '../src/setups.ts';

export const T0 = Date.UTC(2026, 0, 1) / 1000;
/** a random walk with quiet and nervous spells, 5-minute candles from `t0` */
export function walk(seed: number, n: number, p0 = 62, vol = .00235, dec = 3, t0 = T0): Bars {
  let s = seed >>> 0; const r = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 };
  const g = () => { let u = 0; for (let i = 0; i < 6; i++) u += r(); return (u - 3) * 1.414 }, rd = (v: number) => +v.toFixed(dec);
  const b: Bars = { t: [], o: [], h: [], l: [], c: [] }; let x = Math.log(p0), v = 1, d = 0, o = rd(p0);
  for (let i = 0; i < n; i++) {
    if (r() < 1 / 160) d = g() * .055; d = d * .996 - (x - Math.log(p0)) * .0004; v = Math.max(.45, Math.min(2.6, v + (1 - v) * .03 + g() * .07));
    let hi = o, lo = o; for (let k = 0; k < 5; k++) { x += (g() * .45 * v + d) * vol; const p = rd(Math.exp(x)); hi = Math.max(hi, p); lo = Math.min(lo, p) }
    const c = rd(Math.exp(x)); b.t.push(t0 + i * 300); b.o.push(o); b.h.push(hi); b.l.push(lo); b.c.push(c); o = c;
  }
  return b;
}
export const slice = (b: Bars, a: number, z: number): Bars => ({ t: b.t.slice(a, z), o: b.o.slice(a, z), h: b.h.slice(a, z), l: b.l.slice(a, z), c: b.c.slice(a, z) });
export const without = (b: Bars, gone: (i: number) => boolean): Bars => { const k = b.t.map((_, i) => i).filter(i => !gone(i)); return { t: k.map(i => b.t[i]), o: k.map(i => b.o[i]), h: k.map(i => b.h[i]), l: k.map(i => b.l[i]), c: k.map(i => b.c[i]) } };
export const series = (b: Bars, dec = 3) => new Series(b, dec);
export const book = loadBook(KIND_SPECS);

/** setups the engine does not run today, as data only: the proof that it is not four setups written by hand */
export const EXTRA: Setup[] = readBook({ watch: [], setups: [
  // Short 3 of HYPEUSDT_STRATEGIES.md section 3: its four conditions, all at once, sold short
  { id: 'short_3', name: 'Short 3', version: 1, side: 'short', order: 'together', hold_hours: 85, conditions: [
    { kind: 'ema_side', tf: '1h', length: 100, side: 'below' }, { kind: 'divergence', tf: '5m', event: 'bear', within_hours: 4 }, { kind: 'candle_a', tf: '1h', side: 'below' }, { kind: 'ema_side', tf: '4h', length: 10, side: 'below' }],
    stop: { from: 'hours', hours: 8, min_pct: .3, max_pct: 12, close_tf: '1h', emergency_r: 1.5, overshoot: 1.3 }, target: { r: 2 }, paper: { risk_pct: 1, max_leverage: 2 } },
  // UD988: B then C in order, A and D active on the signal's own candle
  { id: 'mixed', name: 'Mixed', version: 1, side: 'short', order: 'sequence', standby_hours: 24, wait_hours: 6, hold_hours: 24, conditions: [
    { kind: 'ema_side', tf: '1h', length: 100, side: 'below', active: true }, { kind: 'outside_band', tf: '1h', side: 'above', ma: 50, lookback: 50, z: 2, at_least: 1, gap: 1 },
    { kind: 'oscillator_level', tf: '5m', tuner: 3, side: 'above', level: 30 }, { kind: 'ema_side', tf: '5m', length: 50, side: 'below', active: true }],
    stop: { from: 'since_first', min_pct: 1, max_pct: 9, close_tf: '1h', emergency_r: 2, overshoot: 1.75 }, target: { r: 2 }, paper: { risk_pct: 1, max_leverage: 2 } },
  // one trigger alone, of a kind that is not the red dots, beside three that must be active
  { id: 'one_trigger', name: 'One trigger', version: 1, side: 'short', order: 'sequence', standby_hours: 6, wait_hours: 2, hold_hours: 24, conditions: [
    { kind: 'cross_swing', tf: '15m', side: 'below', at_least: 1, gap: 0 }, { kind: 'ema_side', tf: '1h', length: 50, side: 'below', active: true }, { kind: 'candle_pattern', tf: '5m', pattern: 'bear_engulfing', active: true }, { kind: 'oscillator_level', tf: '5m', tuner: 3, side: 'below', level: 20, active: true }],
    stop: { from: 'since_first', min_pct: .5, max_pct: 9, close_tf: '1h', emergency_r: 2, overshoot: 1.5 }, target: null, paper: { risk_pct: 1, max_leverage: 2 } },
  // Merah A turned over: every kind on its other side
  { id: 'up_a', name: 'Up A', version: 1, side: 'short', order: 'sequence', standby_hours: 12, hold_hours: 24, conditions: [
    { kind: 'outside_band', tf: '1h', side: 'above', ma: 50, lookback: 50, z: 2, at_least: 1, gap: 1 }, { kind: 'cross_swing', tf: '5m', side: 'below' },
    { kind: 'oscillator_level', tf: '5m', tuner: 3, side: 'above', level: 50 }, { kind: 'candle_pattern', tf: '5m', pattern: 'bear_engulfing', same_candle: true }],
    stop: { from: 'since_first', min_pct: 1, max_pct: 2, close_tf: '1h', emergency_r: 2, overshoot: 1.75 }, target: { atr: 4, tf: '1h', length: 14 }, paper: { risk_pct: 1, max_leverage: 2 } }] }, KIND_SPECS).setups;

const JAM = 3600;
const CFG: Record<string, any> = { merah_a: { ma: 50, lb: 50, min: 2, sb: 12, tu: 3, os: -50 }, merah_c: { ma: 26, lb: 50, min: 1, sb: 24, tu: 3, os: -50 }, merah_d: { ma: 26, lb: 50, min: 1, sb: 12, tu: 8, os: -40, two: true }, merah_e: { ma: 26, lb: 100, min: 2, sb: 12, tu: 3, os: -50 } };
/** the research script's signals: the candle's open, the lowest low since the first dot, the distance of the stop, the 1h ATR */
export function reference(b: Bars, id: string): { t: number; low: number; dist: number; atr: number }[] {
  const c = CFG[id], h: number[][] = []; b.t.forEach((t, i) => { const q = t - t % JAM, l = h[h.length - 1]; if (l && l[0] === q) { l[2] = Math.max(l[2], b.h[i]); l[3] = Math.min(l[3], b.l[i]); l[4] = b.c[i] } else h.push([q, b.o[i], b.h[i], b.l[i], b.c[i]]) });
  const col = (k: number) => h.map(x => x[k]), HB = { O: col(1), H: col(2), L: col(3), C: col(4), V: h.map(() => 1) } as any, B = { O: b.o, H: b.h, L: b.l, C: b.c, V: b.c.map(() => 1) } as any;
  const vol = F.alpha_volatile(HB, { ma_length: c.ma, lookback_length: c.lb }).outside_down, tr = HB.C.map((x: number, i: number) => i ? Math.max(HB.H[i] - HB.L[i], Math.abs(HB.H[i] - HB.C[i - 1]), Math.abs(HB.L[i] - HB.C[i - 1])) : HB.H[i] - HB.L[i]), atr = rma(tr, 14) as number[];
  const at = new Map(h.map((x, i) => [x[0], i])), br = F.alpha_price_structure(B, {}).break_high, dv = F.alpha_divergence(B, {}), wt = F.alpha_stochastic(B, { pullback_tuner: c.tu }).wt1 as (number | null)[];
  let L: any[] = []; const out: any[] = [];
  for (let i = 1; i < b.t.length; i++) {
    const t = b.t[i];
    if (t % JAM === 0) { const j = at.get(t - JAM); if (j !== undefined && vol[j] === 1) { const ht = t - JAM; let g = L[L.length - 1]; if (!g || ht - g.last > 2 * JAM) { g = { low: h[j][3], last: ht, n: 0, s: -1, r: 0 }; L.push(g) } g.n++; g.last = ht; g.low = Math.min(g.low, h[j][3]); if (g.s === -1 && g.n >= c.min) g.s = 0 } }
    const os = wt[i] !== null && (wt[i] as number) < c.os, en = b.c[i - 1] < b.o[i - 1] && b.c[i] > b.o[i] && b.c[i] >= b.o[i - 1]; let sig: number | null = null;
    L = L.filter(g => t < g.last + (c.sb + 1) * JAM);
    for (const g of [...L].reverse()) { g.low = Math.min(g.low, b.l[i]); if (g.s === 0) { if (br[i] === 1) g.s = 1 } else if (g.s === 1 && os) g.s = 2;
      if (c.two && g.s < 9) { if (g.r === 2 && os) g.r = 3; if (g.r === 0 && dv.bull_div[i] === 1) g.r = 1; if (g.r === 1 && dv.buy_a[i] === 1) g.r = g.s === -1 ? 0 : 2 }
      if (g.s < 9 && (g.s === 2 || g.r === 3) && en) { g.s = 9; sig = sig === null ? g.low : Math.min(sig, g.low) } }
    if (sig !== null) { const cl = b.c[i], sl = Math.min(sig, cl * .99), end = t % JAM === 3300, j = at.get(t - t % JAM) as number; out.push({ t, low: sig, dist: (cl - sl) / cl * 100, atr: atr[end ? j : j - 1] }) }
  }
  return out;
}
