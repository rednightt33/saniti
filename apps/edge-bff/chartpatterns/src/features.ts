/* EXEC-CHART-PATTERNS: the indicator series a fingerprint reads, and the small helpers every detector's fingerprint
   shares. The formulas are the Terminal's own (calc/indicators.ts F): no second copy. Every helper reads bars up to the
   bar it is asked about; "view" figures are seen from the side the pattern breaks to (1 = that side), so a bearish
   pattern's mirror the bullish one's. */
import { F, type Bars } from '../../terminal/src/calc/indicators.ts';

type S = (number | null)[];
export interface Feats { pctb: S; bw: S; rvol: S; ema50: S; adx: S; adx7: S; plusDi: S; minusDi: S; ema20: S; roc: S; tsi: S; macdH: S; natr: S; rsi: S; bbU: S; bbL: S; kU: S; kL: S; atr: S;
  V: ArrayLike<number | null | undefined>; H: ArrayLike<number | null | undefined>; L: ArrayLike<number | null | undefined> }
export function features(B: Bars, atr: S): Feats {
  const bb = F.bollinger(B, {}), kc = F.keltner(B, {}), dmi = F.adx(B, {});
  return { pctb: F.bollinger_pctb(B, {}).percent_b, bw: F.bollinger_width(B, {}).bandwidth, rvol: F.rvol(B, {}).rvol,
    ema50: F.ema(B, { length: 50 }).ema, adx: dmi.adx,
    /* the series the phase profile reads (pole.ts phaseChanges): the directional lines, a short EMA, ROC, TSI (the
       registry's formula behind the "SMI Ergodic" reading), the MACD histogram and ATR as a percent of the close */
    plusDi: dmi.plus_di, minusDi: dmi.minus_di, ema20: F.ema(B, { length: 20 }).ema, roc: F.roc(B, {}).roc, tsi: F.tsi(B, {}).tsi,
    macdH: F.macd(B, {}).histogram, natr: F.natr(B, {}).natr,
    /* the short ADX reads a pole (round 1's pole study: length 7 follows the pole's size best and moves while it forms;
       length 14 hardly moves over a pole of some 15 bars) */
    adx7: F.adx(B, { di_length: 7, adx_smoothing: 7 }).adx, rsi: F.rsi(B, {}).rsi, bbU: bb.upper, bbL: bb.lower,
    kU: kc.upper, kL: kc.lower, atr, V: B.V, H: B.H, L: B.L };
}
export const num = (v: unknown): number | null => typeof v === 'number' && Number.isFinite(v) ? v : null;
export const ratio = (a: number | null, b: number | null) => a !== null && b !== null && b !== 0 ? a / b : null;
export const mean = (lo: number, hi: number, a: ArrayLike<number | null | undefined>) => { let s = 0, k = 0; for(let x = lo; x <= hi; x++){ const w = a[x]; if(typeof w === 'number' && Number.isFinite(w)) { s += w; k++ } } return k ? s / k : null };
export const maxOver = (lo: number, hi: number, g: (x: number) => number | null) => { let m: number | null = null; for(let x = lo; x <= hi; x++){ const w = g(x); if(w !== null && (m === null || w > m)) m = w } return m };
/** %B seen from the breakout side (1 = the band on that side) */
export const viewPctb = (f: Feats, d: 1 | -1, x: number) => { const w = num(f.pctb[x]); return w === null ? null : d === 1 ? w : 1 - w };
/** RSI seen from the breakout side (100 - x for a bearish pattern) */
export const viewRsi = (f: Feats, d: 1 | -1, x: number) => { const w = num(f.rsi[x]); return w === null ? null : d === 1 ? w : 100 - w };
export const squeeze = (f: Feats, x: number) => num(f.bbU[x]) !== null && num(f.kU[x]) !== null ? ((f.bbU[x] as number) < (f.kU[x] as number) && (f.bbL[x] as number) > (f.kL[x] as number) ? 1 : 0) : null;
/** the close's place in the range of the last 250 bars, seen from the breakout side; `viewClose` is the view's close */
export function position52w(f: Feats, d: 1 | -1, viewClose: number, ref: number): number | null {
  let hi = -Infinity, lo = Infinity;
  for(let x = Math.max(0, ref - 249); x <= ref; x++){ const h = f.H[x] as number, l = f.L[x] as number; if(h > hi) hi = h; if(l < lo) lo = l }
  return hi > lo ? (d === 1 ? (viewClose - lo) / (hi - lo) : (hi + viewClose) / (hi - lo)) : null;
}
