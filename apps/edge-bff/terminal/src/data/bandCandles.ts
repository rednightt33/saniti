/* EXEC-REFINE-23DEC D26 (the user 2026-12-23: "candle yang keluar dari band ... men-spotlight ketika harga itu keluar, maka
   mana-mana saja yang segera bounce back atau mana-mana saja yang lanjut turun"; UD530 1B 2A, UD531 V1 with the label on hover,
   UD532 label 2): which candles left a band, and what the price did next. Pure rules, no DOM; the lab build alone draws them
   (app/bandCandles/). The outcome reads the closes after the candle, so it is a look back for the chart only: never an alert,
   a Screener or a Backtest condition. */
type N = number | null | undefined;
const num = (v: N): v is number => typeof v === 'number' && Number.isFinite(v);

export interface BandLook { on: boolean; inside: string; bounced: string; continued: string; after: number; label: boolean; at?: number }
export const BAND_LOOK: Readonly<BandLook> = { on:false, inside:'#bdbdbd', bounced:'#2962ff', continued:'#f57c00', after:5, label:true };
/** a candle whose outcome is not known yet (fewer candles than "Judged after"), or whose close came back to the same price */
export const PENDING = '#6b6b6b';
export const lookOf = (s: Partial<BandLook> | undefined): BandLook => ({ ...BAND_LOOK, ...(s || {}) });

/** The two outputs that make a band on the price chart: a line named `upper…` with its `lower…` partner (Bollinger, Keltner,
    Donchian, VWAP's bands, the moving averages' Bollinger smoothing, the deviation bands of a Flow line). Derived from the
    names, so a new band indicator is covered; null for a panel's bounds (they are no prices). */
export function bandKeys(reg: { zone?: string; outs?: { k: string; r?: string }[] } | undefined): [string, string] | null {
  if (!reg || reg.zone !== 'overlay') return null;
  const lines = new Set((reg.outs || []).filter(o => o.r === 'line').map(o => o.k));
  for (const k of lines) if (/(^|_)upper/.test(k) && lines.has(k.replace('upper', 'lower'))) return [k, k.replace('upper', 'lower')];
  return null;
}

/** A side that holds the candle's own high (low) by its definition, as Donchian's channel does: no candle can ever leave it,
    so a candle is read against the side of the candle before (ERRORS M950, the rule of the alerts and the Backtest; the
    Screener's registry measures it the same way). Read from the values: never crossed, and met exactly at a new extreme. */
export function holdsOwnBar(side: N[], ext: N[], up: boolean): boolean {
  let met = false;
  for (let i = 0; i < side.length; i++) { const b = side[i], x = ext[i]; if (!num(b) || !num(x)) continue;
    if (up ? x > b : x < b) return false;
    if (x === b) met = true }
  return met;
}

export interface BandMark {
  side: 'upper' | 'lower';
  /** the band's level the candle is read against, and the close minus it (price, and % of the level) */
  band: number; gap: number; pct: number;
  /** the candle left the band but closed back inside it */
  inside: boolean;
  outcome: 'bounced' | 'continued' | 'pending';
}

/** One mark per candle, null inside the band (or without a band). A candle is out when any part of it touches or passes a
    side; out on both, the side its close is nearer to. Candles in a row out on the same side are one exit: its outcome is the
    close `after` candles past the exit's first candle against that candle's close: back towards the band "bounced", on in the
    same direction "continued", not that far yet (or the same close) "pending". */
export function bandMarks(bars: { H: N[]; L: N[]; C: N[] }, upper: N[], lower: N[], after: number): (BandMark | null)[] {
  const n = bars.C.length, out: (BandMark | null)[] = new Array(n).fill(null);
  const lagU = holdsOwnBar(upper, bars.H, true), lagL = holdsOwnBar(lower, bars.L, false), k = Math.max(1, Math.floor(after) || BAND_LOOK.after);
  let run: BandMark['side'] | null = null, outcome: BandMark['outcome'] = 'pending';
  for (let i = 0; i < n; i++) {
    const h = bars.H[i], l = bars.L[i], c = bars.C[i], u = lagU ? upper[i - 1] : upper[i], d = lagL ? lower[i - 1] : lower[i];
    if (!num(h) || !num(l) || !num(c)) { run = null; continue }
    const up = num(u) && h >= u, lo = num(d) && l <= d;
    if (!up && !lo) { run = null; continue }
    const side = up && lo ? (Math.abs((u as number) - c) <= Math.abs(c - (d as number)) ? 'upper' : 'lower') : up ? 'upper' : 'lower';
    if (side !== run) { const z = bars.C[i + k]; run = side;
      outcome = !num(z) || z === c ? 'pending' : (z < c) === (side === 'upper') ? 'bounced' : 'continued' }
    const band = (side === 'upper' ? u : d) as number, gap = c - band;
    out[i] = { side, band, gap, pct:band ? gap / band * 100 : 0, inside:side === 'upper' ? c < band : c > band, outcome };
  }
  return out;
}

export const markColor = (m: BandMark | null, look: BandLook) => !m ? look.inside : m.outcome === 'bounced' ? look.bounced : m.outcome === 'continued' ? look.continued : PENDING;
const sign = (v: number, t: string) => (v < 0 ? '−' : v > 0 ? '+' : '') + t;
/** "−115 (−4.3%)"; a candle that closed back inside the band says so */
export const markText = (m: BandMark, price: (v: number) => string) => `${sign(m.gap, price(Math.abs(m.gap)))} (${sign(m.pct, Math.abs(m.pct).toFixed(1))}%)${m.inside ? ' inside' : ''}`;
