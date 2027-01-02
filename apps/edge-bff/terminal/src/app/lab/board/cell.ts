/* EXEC-INDICATOR-BOARD stage 1: what one cell of the Indicators tab says of one ticker: the figure of every candle and on which of them it is extreme. The formulas are the Terminal's
   (calc/, app/lab/deriv/formulas.ts), and so is the rule: extreme is what the Terminal draws in its full colour and calls unusual, by the indicator's own settings ("Hijau pekat artinya
   kondisi ekstrim"). Pure: no page and no network, so it runs in a worker. A figure at a candle reads that candle and the ones before it only. */
import { F } from '../../../calc/indicators';
import '../../../calc/edgeIndicators';
import { BANDS, measure, rolling, type ContractBars } from '../deriv/formulas';
import { DISTANCES, isContract, LEVELLED, type Params, SIGNALS } from './columns';

export type Col = (number | null)[];
/** a ticker's candles in one timeframe, oldest first, the running one last; `D`: its perpetual contract on them (data/derivativeRows.ts) */
export interface Bars { T: string[]; O: number[]; H: number[]; L: number[]; C: number[]; V: number[]; D?: ContractBars }
/** `v`: the figure; `side`: 1 extreme on its high side, -1 on its low side, 0 not; `up`, `lo`: the limits it is read against, for the chart; `raw`: every output of the indicator; `by`: what
    is held against a limit, where that is not the figure itself */
export interface Series { v: Col; side: Int8Array; up: Col | null; lo: Col | null; raw: Record<string, Col>; by?: { size: Col; limit: Col } }

const BOARD_ONLY = new Set(['show', 'dir', 'level', 'over', 'under', 'ref', 'ref_avg', 'ref_pct', 'ref_sd', 'ref_len']);
/** what the formula itself is given: a technical indicator does not know the settings the board adds to it */
const asked = (p: Params): Params => Object.fromEntries(Object.entries(p).filter(([k]) => !BOARD_ONLY.has(k)));
const run = (key: string, B: Bars, p: Params): Record<string, Col> => (F as any)[key](B, p);
const percent = (a: number, b: number) => 100 * (a / b - 1);
/** figures on two sides of a middle, bought or sold, longs or shorts: extreme on their own side of it only (`sides` below; formulas.ts barTone). What the middle is, in words */
const SIGNED = new Set(['delta', 'change', 'rate', 'paid']);
export const middleOf = (key: string, k: string): string | null => SIGNED.has(k) || key === 'dv_strength' ? '0' : /^dv_(trap|taker_)/.test(key) && k === 'share' ? '50%' : key === 'dv_trap' && k === 'ratio' ? '1' : null;
/** beyond a limit that is not Off and not an average: those say above or below, never extreme */
const limited = (p: Params) => p.ref === 'Percentile' || p.ref === 'Standard deviation';
/** whether a figure stands between limits, so that it can be said how far out it is. An average is one line and no limit; of the two figures of "All vs Top" one has the line */
export const banded = (key: string, k: string, p: Params): boolean => !SIGNALS.has(key) && (key === 'dv_ls_zscore' || LEVELLED.has(key) || key === 'alpha_stochastic' || (limited(p) ? key !== 'dv_ls_top' || (k === 'all') === (p.ref_of === 'All accounts') : key === 'dv_absorption' && (p.ref === 'Off' || p.ref === BANDS)));
/** how far out candle `i` is: 1 at the limit, 2 twice as far from the middle of its band; of a size, which has no middle, from nothing. Null: there is no limit there (too few candles yet, a
    scale that ends before it, or a limit of nothing, which any size is beyond) */
export function timesOut(s: Series, i: number, one: boolean): number | null {
  const v = (s.by?.size ?? s.v)[i]; if (v === null || v === undefined) return null; const u = (s.by?.limit ?? s.up)?.[i] ?? null, l = s.by ? null : s.lo?.[i] ?? null;
  if (one || s.by) { const line = Math.abs((v < 0 ? l : u) ?? 0); return line ? Math.abs(v) / line : null } if (u === null || l === null || !(u > l)) return null; return Math.abs(v - (u + l) / 2) / ((u - l) / 2);
}
/** how many standard deviations a figure is from the mean of its last `n`, itself among them, and the part of the others it is above, 0 to 1: what the Reference line is drawn by
    (formulas.ts measure), for one candle. `of`: the figure as it is read (a size without its sign) */
export function standOf(v: Col, i: number, n: number, of: (x: number) => number = x => x): { sd: number | null; above: number } | null {
  const x = v[i]; if (x === null || x === undefined) return null; const a = of(x); let m = 0, d = 0, dd = 0, under = 0;        // sums of the distance from the figure: those of billions would lose the spread
  for (let j = i; j >= 0 && m < n; j--) { const y = v[j]; if (y === null || y === undefined) continue; const q = of(y) - a; m++; d += q; dd += q * q; if (q < 0) under++ }
  if (m < 2) return null; const mean = d / m, sd = Math.sqrt(Math.max(0, dd / m - mean * mean)); return { sd: sd > 1e-12 * Math.max(1, Math.abs(a)) ? -mean / sd : null, above: under / (m - 1) };
}
const sides = (v: Col, of: (i: number, x: number) => number | null | undefined): Int8Array => Int8Array.from(v, (x, i) => x === null || x === undefined ? 0 : of(i, x) || 0);

/** beyond its limit and on its own side of the middle: above it and high, or below it and low */
const ownSide = (v: Col, st: Col): Int8Array => sides(v, (i, x) => st[i] === (x >= 0 ? 1 : -1) ? st[i] : 0);

/** Bollinger Bands stand around the average of the bars, which need not be zero: how far a bar is from that average on the figure's own side, against half the band */
const offMiddle = (v: Col, raw: Record<string, Col>, way: 1 | -1): NonNullable<Series['by']> => ({ size:v.map((x, i) => x === null || raw.mid[i] === null ? null : Math.max(0, (x - raw.mid[i]!) * way)), limit:v.map((_, i) => raw.up[i] === null ? null : raw.up[i]! - raw.mid[i]!) });
/** the flow of Absorption and what makes it large: the percentile of the flows whose time had ended when this one began, as formulas.ts absorbed() takes it */
function largeFlow(raw: Record<string, Col>, p: Params): NonNullable<Series['by']> {
  const size = raw.net.map((x, i) => x === null || raw.ret[i] === null ? null : Math.abs(x)), line = measure(size, { ref:'Percentile', ref_pct:p.big_pct, ref_len:Math.max(5, Math.floor(+p.big_len || 300)) }).up, back = rolling(p); let last: number | null = null;
  return { size, limit:size.map((x, i) => { if (i >= back && size[i - back] !== null) last = line[i - back]; return x === null ? null : last }) };
}

/** the futures and spot indicators: the side is read from what the formula gives the Terminal to colour by */
function ofContract(key: string, p: Params, k: string, B: Bars): Series {
  const raw = run(key, B, p), v = raw[k], one = (at: Col | undefined) => sides(v, (i, x) => at?.[i] === 1 && x !== 0 ? 1 : 0), tone = (at: Col) => sides(v, i => at[i] === 1 ? 1 : at[i] === 3 ? -1 : 0);
  const out = (side: Int8Array, line = true): Series => ({ v, side, up:line ? raw.up ?? null : null, lo:line ? raw.lo ?? null : null, raw });
  if (key === 'dv_ls_zscore') return out(tone(raw.bar));
  /* the Terminal stands the futures' bar on the spot's and draws one line for both; a cell holds one of the two, so it is read against a line of its own (the audit of 2026-12-30, A5: half
     the futures figures beyond their own usual were not coloured, and half of the coloured ones were within it) */
  if (key === 'dv_strength' && p.ref !== 'Off') { const m = measure(v, p), far = ownSide(v, m.st), own = v.map((x, i) => x === null ? null : (x >= 0 ? 0 : 2) + (far[i] ? 1 : 0)), at = (is: number): Col => own.map(x => x === null ? null : +(x === is)); return { v, side:p.ref === 'Average' ? new Int8Array(v.length) : far, up:m.up, lo:limited(p) ? m.lo : null, raw:{ ...raw, up:m.up, lo:limited(p) ? m.lo : v.map(() => null), own, far_a:at(1), far_b:at(3) } } }
  if (key === 'dv_exhaustion') return out(one(k === 'buy' ? raw.big_b : raw.big_s));                     // from the number of signs that is marked
  if (p.ref === 'Average') return out(new Int8Array(v.length));
  if (key === 'dv_absorption') { const s = out(sides(v, (i, x) => raw.big[i] === 1 && (k === 'took_l' ? x > 0 : x < 0) ? 1 : 0), p.ref !== 'Off'); return p.ref === 'Off' ? { ...s, by:largeFlow(raw, p) } : p.ref === BANDS ? { ...s, by:offMiddle(v, raw, k === 'took_l' ? 1 : -1) } : s }      // a size of its own ("Large flow") where the line is off
  if (!limited(p)) return out(new Int8Array(v.length), false);
  /* an imbalance stands out when what it comes to in money does: the net against its own range (EXEC UD1172), so how far out it is is the net's distance from the middle of that range */
  if (k === 'imb') return { ...out(sides(v, i => raw.st[i]), false), by:{ size:raw.net.map((x, i) => x === null || raw.up[i] === null ? null : Math.abs(x - (raw.up[i]! + raw.lo[i]!) / 2)), limit:raw.up.map((u, i) => u === null ? null : (u - raw.lo[i]!) / 2) } };
  const far = ({ dv_liquidations:{ short:raw.bar_s, long:raw.bar_l }, dv_trap:{ trap_l:raw.big_l, trap_s:raw.big_s }, dv_oi_flow:{ open_l:raw.far_a, close_l:raw.far_b }, dv_taker_futures:{ buy:raw.big_b, sell:raw.big_s }, dv_taker_spot:{ buy:raw.big_b, sell:raw.big_s } } as Record<string, Record<string, Col>>)[key]?.[k];
  if (far) return out(one(far));
  if (raw.tone) return out(tone(raw.tone));
  if (key === 'dv_ls_top') return (k === 'all') === (p.ref_of === 'All accounts') ? out(sides(v, i => raw.st[i])) : out(new Int8Array(v.length), false);             // the line is of one of the two
  /* a figure that is bought or sold on either side of zero is unusual on its own side only: a small sale because selling is weak is no unusual sale (formulas.ts barTone) */
  return out(SIGNED.has(k) ? ownSide(v, raw.st) : sides(v, i => raw.st[i]));
}

/** Y and N: what happened on a candle. EDGE Volatile: the dot is outside its band. Price Action: a break of the chosen level. Price Structure V2: a close beyond its last confirmed swing. Extract: 1 the last signal was BULL, -1 BEAR */
function ofSignal(key: string, p: Params, B: Bars): Series {
  const q = asked(p), n = B.C.length, side = new Int8Array(n);
  if (key === 'alpha_volatile') { const raw = run(key, B, q); return { v:raw.outside_any.map((x, i) => x === null ? null : side[i] = raw.outside_up[i] === 1 ? 1 : raw.outside_down[i] === 1 ? -1 : 0), side, up:null, lo:null, raw } }
  if (key === 'alpha_extract') { const raw = run(key, B, q); let last: number | null = null; return { v:raw.bull.map((x, i) => { if (x === 1) side[i] = last = 1; else if (raw.bear[i] === 1) side[i] = last = -1; return last }), side, up:null, lo:null, raw } }
  if (key === 'price_structure_break') {
    /* N once there is a swing to break; before the first one is confirmed nothing is known */
    const raw = run('alpha_price_structure_v2', B, q), high = p.dir !== 'Swing Low', low = p.dir !== 'Swing High', known = (x: number | null | undefined) => x !== null && x !== undefined;
    return { v:B.C.map((_, i) => !(high && known(raw.swing_high[i]) || low && known(raw.swing_low[i])) ? null : side[i] = high && raw.break_high[i] === 1 ? 1 : low && raw.break_low[i] === 1 ? -1 : 0), side, up:null, lo:null, raw };
  }
  const buy = run('price_action_buy', B, q), sell = run('price_action_sell', B, { ...q, break_source:q.break_source === 'Close' ? 'Close' : 'Low (wick)' });
  const keys = p.level === 'A or B' ? ['break_a', 'break_b'] : [{ A:'break_a', B:'break_b', 'Candle 1':'break_1' }[p.level as string]!], hit = (r: Record<string, Col>, i: number) => keys.some(k => r[k][i] === 1), known = (i: number) => buy.break_1[i] !== null;      // enough candles; a level the last ones do not have cannot be broken: N, not unknown
  const v = B.C.map((_, i) => !known(i) ? null : side[i] = p.dir !== 'Down' && hit(buy, i) ? 1 : p.dir !== 'Up' && hit(sell, i) ? -1 : 0);
  return { v, side, up:null, lo:null, raw:p.dir === 'Down' ? sell : buy };
}

/** every candle of one figure of an indicator with these settings */
export function seriesOf(key: string, p: Params, figure: string, B: Bars): Series {
  if (isContract(key)) return ofContract(key, p, figure, B);
  if (SIGNALS.has(key)) return ofSignal(key, p, B);
  const raw = run(key, B, asked(p));
  if (DISTANCES.has(key)) {
    /* how far the price has to go to a resistance (up) or fell short of a support (down), and how far it is above an average; below zero once it is past the level, or under the average */
    const line = key === 'ema' ? raw.ema : p.show === 'Support' ? raw.swing_low : raw.swing_high, away = line.map((x, i) => x === null || x === undefined ? null : key !== 'ema' && p.show !== 'Support' ? percent(x, B.C[i]) : percent(B.C[i], x));
    const m = measure(away, p); return { v:away, side:limited(p) ? sides(away, i => m.st[i]) : new Int8Array(away.length), up:p.ref === 'Off' ? null : m.up, lo:limited(p) ? m.lo : null, raw };
  }
  const v = raw[figure], [over, under] = LEVELLED.has(key) ? [+p.over, +p.under] : [+p.ob_level, +p.os_level];
  return { v, side:sides(v, (_, x) => x > over ? 1 : x < under ? -1 : 0), up:v.map(() => over), lo:v.map(() => under), raw };
}

export type Side = 'high' | 'low' | 'both';
/** when a column was last extreme: `ago` candles back (0: the running one) and on which side. `within`: how far back still counts ("Apakah ketika terdeteksi 1 sessions ago, 5 sessions ago ...
    harus bisa di-configurable on column level atau on specific cell level"). Null: not in that time. `at`: as it stood that many candles ago */
export function seen(s: Pick<Series, 'side'>, side: Side, within: number, at = 0): { ago: number; side: 1 | -1 } | null {
  const last = s.side.length - 1 - at;
  for (let ago = 0; ago <= within && ago <= last; ago++) { const x = s.side[last - ago]; if (x && (side === 'both' || (x > 0) === (side === 'high'))) return { ago, side:x > 0 ? 1 : -1 } }
  return null;
}
/** the word of a signal's cell: Y while it was seen within the time asked, else N; Extract says its last signal, whenever it was. '–': not known yet */
export function signalWord(key: string, s: Series, found: ReturnType<typeof seen>, at = 0): string {
  const x = s.v[s.v.length - 1 - at]; return found ? key === 'alpha_extract' ? found.side > 0 ? 'BULL' : 'BEAR' : 'Y' : x === null || x === undefined ? '–' : key === 'alpha_extract' ? x > 0 ? 'BULL' : 'BEAR' : 'N';
}
