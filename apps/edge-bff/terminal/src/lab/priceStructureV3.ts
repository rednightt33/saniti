/* EDGE Price Structure V3 (EXEC UD1160, the user 2027-01-01: "Dasarnya adalah H price structure V2 ... kita akan meremark yang namanya retest, support, dan resistant dengan lebih rapi lagi dan lebih cantik", the mock-up's "V3 sudah OK"). The swings and the
   breaks are V2's, number for number (calc/edgeIndicators.ts); whether a break held, failed, and its retest are Breakout Quality's rule with V2's levels and none of its supports (calc/breakoutRule.ts). The prices alone, so on every timeframe of every instrument.

   An output is known on its candle; what is drawn on an earlier one (a swing's name, a level from its swing on) is the drawing's alone and no output. */
import { DEFAULTS, DRAWINGS, F, SAYS, def, pineGt, unitOf, type Bars, type Params, type Series } from '../calc/indicators';
import { swingsV2, type SwingV2 } from '../calc/edgeIndicators';
import { BREAKOUT, breakout, endedAt, levelsOf, retestAt } from '../calc/breakoutRule';

const KEY = 'alpha_price_structure_v3', V2 = 'alpha_price_structure_v2';
/** how it is drawn: no value reads these, and the alerts, the Screener and the Backtest do not know them */
const DRAWN = { words:'HH / HL', line:true, next:true, level:'All', retest:true };
DEFAULTS[KEY] = { hold:5, retest_within:20, ...DEFAULTS[V2] };
const OUTS = ['break_high', 'break_low', 'held_high', 'held_low', 'failed_high', 'failed_low', 'retest_high', 'retest_low', 'confirmed_high', 'confirmed_low', 'swing_high', 'swing_low', 'high_unbroken', 'low_unbroken', 'high_class', 'low_class', 'structure'];
/** V2's own answer for these candles, its settings taken out of p */
const v2Of = (B: { C: ArrayLike<number> }, p: Params) => F[V2]({ ...B } as unknown as Bars, Object.fromEntries(Object.keys(DEFAULTS[V2]).map(k => [k, p[k]])) as Params) as Record<string, Series>;
/** the Breakout's run over V2's levels, without supports */
const runOf = (B: { C: ArrayLike<number>; H: ArrayLike<number>; L: ArrayLike<number> }, p: Params, out: Record<string, Series>, swings: SwingV2[]) => breakout(B.C, B.H, B.L, { ...BREAKOUT, smi_k_length:p.smi_k_length, smi_d_length:p.smi_d_length, smi_ema_length:p.smi_ema_length, smi_threshold:p.smi_threshold, one_signal_per_level:p.one_signal_per_level, hold:p.hold, retest_within:p.retest_within,
  level_by:'V2 Structure', show:'Score', marks:'All', mark:1, retest:true }, [], undefined, undefined, { out, swings }) as unknown as Record<string, Series>;
/** a swing higher than the one before it on its side, by V2's own comparison of prices */
const higher = (v: number, before: number): boolean => pineGt(v, before, unitOf(v));

F[KEY] = def(KEY, OUTS, () => 'HLC', (B, p) => {
  const s = v2Of(B, p), o = runOf(B, p, s, swingsV2(B as unknown as Bars, p).swings), n = B.N;
  const out: Record<string, Series> = Object.fromEntries(OUTS.map(k => [k, s[k] ?? new Array(n).fill(null)])), flag = (k: string, f: (i: number) => boolean) => { for (let i = 0; i < n; i++) out[k][i] = s.break_high[i] === null ? null : +f(i) };
  for (const [side, k] of [[1, 'high'], [-1, 'low']] as const) { flag(`held_${k}`, i => endedAt(o, i, side, 1)); flag(`failed_${k}`, i => endedAt(o, i, side, -1)); flag(`retest_${k}`, i => retestAt(o, i, side)) }
  /* 2 bullish (the last high higher, the last low higher), 0 bearish (both lower), 1 mixed: from the second swing of each side on */
  let high: number | null = null, low: number | null = null, hh: boolean | null = null, hl: boolean | null = null, open = false;
  for (let i = 0; i < n; i++) {
    if (s.confirmed_high[i] === 1) { const v = s.swing_high[i]!; if (high !== null) hh = higher(v, high); high = v }
    if (s.break_low[i] === 1) open = false; if (s.confirmed_low[i] === 1) { const v = s.swing_low[i]!; if (low !== null) hl = higher(v, low); low = v; open = true }
    out.low_unbroken[i] = low === null ? null : +open; out.high_class[i] = hh === null ? null : +hh; out.low_class[i] = hl === null ? null : +hl; out.structure[i] = hh === null || hl === null ? null : hh && hl ? 2 : !hh && !hl ? 0 : 1;
  }
  return out;
});

DRAWINGS[KEY] = (B: Bars, p0: Params) => {
  const p = { ...DEFAULTS[KEY], ...DRAWN, ...p0 } as any, { swings:all, forming } = swingsV2(B, p), last: Record<string, number | undefined> = {};
  const named = (x: { i: number; price: number; high: boolean }, open = false) => { const k = String(x.high), before = last[k]; if (!open) last[k] = x.price; return { ...x, up:before === undefined ? null : higher(x.price, before), ...(open ? { open } : {}) } };
  const swings = all.map(x => named(x)); if (forming) swings.push(named(forming, true));
  const raw = runOf(B as never, p, v2Of(B, p), all), all_ = p.level === 'All', levels = levelsOf(raw, { ...p, next:p.next !== false, level:p.level !== 'Off', marks:'All', mark:1 }).map(l => ({ from:l.from, to:l.to, price:l.price, up:l.up, end:l.end, ...(l.next ? { next:l.next } : {}), ...(l.retest && p.retest !== false ? { retest:l.retest } : {}), lost:p.retest !== false && !!l.retest && !l.retest.ok }));
  /* a level whose retest was lost is a level that did not hold, whatever its first candles said */
  const kept = levels.filter(l => l.next || all_ || l.end >= 0 && !l.lost).map(({ lost, ...l }) => lost ? { ...l, end:-1 } : l), breaks: { i: number; up: boolean; failed: boolean }[] = [], n = raw.play.length;
  if (p.level !== 'Off') for (let i = 0; i < n; i++) { if (raw.dot[i] === null) continue; let j = i; while (j + 1 < n && raw.play[j + 1] === i) j++; const failed = raw.state[j] === -1 || levels.some(l => !l.next && l.to === j && l.lost); if (all_ || !failed) breaks.push({ i, up:raw.dot[i]! > 0, failed }) }
  return { marks:[], structure:{ swings, levels:kept, breaks, words:p.words, line:p.line !== false } };
};

SAYS[KEY] = (o, i, price) => {
  const of = (k: string) => o[k]?.[i] ?? null, s = of('structure'), high = of('swing_high'), low = of('swing_low'), hb = of('high_unbroken') === 0, lb = of('low_unbroken') === 0; if (high === null && low === null) return [{ t:'No swing yet' }];
  return [...(s === null ? [] : [s === 2 ? { t:'Bullish (HH + HL)', ink:lb ? 'plain' as const : 'up' as const } : s === 0 ? { t:'Bearish (LH + LL)', ink:hb ? 'plain' as const : 'down' as const } : { t:`Mixed (${of('high_class') ? 'HH + LL' : 'LH + HL'})`, ink:'plain' as const }]),
    ...(high === null ? [] : [hb ? { t:`resistance ${price(high)} broken`, ink:'up' as const } : { t:`resistance ${price(high)}` }]), ...(low === null ? [] : [lb ? { t:`support ${price(low)} broken`, ink:'down' as const } : { t:`support ${price(low)}` }])];
};
