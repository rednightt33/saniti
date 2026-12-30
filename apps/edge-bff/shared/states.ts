/* What an indicator's figure is on each candle, in the words a person marks a chart by (EXEC UD1052, the user 2026-12-30: "extreme, normal, what else? dan kita samakan saja unless user state yang lain ... extreme bisa <30 >70 unless user stated"): beyond its
   limits, inside them, over or under its middle, going up or down, turned, back inside, the highest or the lowest of its time. The limits are the indicator's own (screener-table/src/states.ts says which); here a figure is held against them, candle by
   candle, by the Terminal's own reading of a reference line (calc/flow.ts refRead), so a marked candle is one the chart colours. Nothing here knows an indicator by name. */
import { refRead, type RefChoice } from '../terminal/src/calc/flow.ts';

import { BACK, LONGEST, type State } from './state-names.ts';
export { BACK, LONGEST, STATES, isState, type Lim, type State } from './state-names.ts';

/** Its limits: two numbers; a line or a band of its own past, as the chart's Reference line has it; or two lines beside it (`beside`: their values stand in `Told.lo` and `hi`). `mid`: its middle, where it has one */
export interface Limits { lo?: number; hi?: number; ref?: RefChoice; beside?: 1; mid?: number }
type Col = ArrayLike<number | null | undefined>;
export interface Told { /** the figure */ v: Col; /** what stands under and over it, for limits that are lines; what is held against them where it is not the figure itself (the price against a band) */ lo?: Col; hi?: Col; own?: Col; /** a coin's contract: on which side of its reference line it stands, by the formula of its own indicators */ side?: Col }

const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
/** On which side of its limits a figure stands: 1 over them, -1 under, 0 between; null where that is not known */
export function sideOf(x: Told, l: Limits): (number | null)[] {
  const N = x.v.length, at = (c: Col, k: number) => { const y = c[k]; return num(y) ? y : null }, all = Array.from({ length: N }, (_, k) => at(x.v, k));
  if (x.side) return all.map((v, k) => v === null ? null : at(x.side!, k)); if (l.beside) { const own = x.own ?? x.v; return all.map((_, k) => { const y = at(own, k), a = x.lo ? at(x.lo, k) : null, b = x.hi ? at(x.hi, k) : null; return y === null || a === null && b === null ? null : b !== null && y > b ? 1 : a !== null && y < a ? -1 : 0 }) }
  if (l.ref) { const r = refRead(all, l.ref), two = l.ref.kind === 'sd'; return all.map((_, k) => r.above[k] === null || r.above[k] === undefined ? null : r.above[k] ? 1 : two && r.below[k] ? -1 : 0) }
  return all.map(v => v === null ? null : l.hi !== undefined && v > l.hi ? 1 : l.lo !== undefined && v < l.lo ? -1 : 0);
}
/** Its middle on each candle: the number it has; nothing where it goes below nothing; else its average of the LONGEST candles before */
export function middleOf(v: Col, l: Limits): (number | null)[] {
  const N = v.length; if (l.mid !== undefined) return Array(N).fill(l.mid); let under = false, over = false; for (let k = 0; k < N; k++) { const y = v[k]; if (num(y)) { under ||= y < 0; over ||= y > 0 } } if (under && over) return Array(N).fill(0);
  const out: (number | null)[] = Array(N).fill(null); let s = 0, n = 0; const q: number[] = []; for (let k = 0; k < N; k++) { if (n >= 20) out[k] = s / n; const y = v[k]; if (num(y)) { q.push(y); s += y; if (++n > LONGEST) { s -= q.shift()!; n-- } } } return out;
}
/** The candles on which the figure is so: 1 on the high side or going up, -1 on the low side or going down, 2 inside, 0 not; null where it is not known */
export function stateOn(x: Told, s: State, l: Limits): (number | null)[] {
  const v = x.v, N = v.length, at = (k: number) => k >= 0 && num(v[k]) ? v[k] as number : null, each = (f: (k: number, y: number) => number | null) => Array.from({ length: N }, (_, k) => { const y = at(k); return y === null ? null : f(k, y) });
  if (s === 'positive' || s === 'negative' || s === 'turns' || s === 'turns_up' || s === 'turns_down') { const m = middleOf(v, l), side = (k: number): number | null => { const y = at(k), c = k >= 0 ? m[k] : null; return y === null || c === null ? null : Math.sign(y - c) }, up = s === 'positive' || s === 'turns_up' ? 1 : -1;
    return each(k => { const a = side(k); if (a === null) return null; if (s === 'positive' || s === 'negative') return a === up ? up : 0; const b = side(k - 1); return b === null ? null : s === 'turns' ? a && a !== b ? a : 0 : a === up && b !== up ? up : 0 }) }
  if (s === 'rising' || s === 'falling') { const up = s === 'rising' ? 1 : -1; return each((k, y) => { const b = at(k - BACK); return b === null ? null : Math.sign(y - b) === up ? up : 0 }) }
  if (s === 'highest' || s === 'lowest') { const up = s === 'highest' ? 1 : -1; return each((k, y) => { if (k < LONGEST - 1) return null; for (let j = k - LONGEST + 1; j < k; j++) { const b = at(j); if (b === null) return null; if ((b - y) * up >= 0) return 0 } return up }) }
  // a line that stands over a figure alone has no low side: what is low is then under the same line's mirror, the percentile from below or the average itself
  const low = l.ref && l.ref.kind !== 'sd' && s === 'extreme_low' ? refRead(Array.from({ length: N }, (_, k) => at(k)), l.ref.kind === 'pctl' ? { ...l.ref, q: 100 - l.ref.q } : l.ref).below : null; if (low) return each(k => low[k] === null || low[k] === undefined ? null : low[k] ? -1 : 0);
  const o = sideOf(x, l); if (s === 'normal') return o.map(y => y === null ? null : y === 0 ? 2 : 0); if (s === 'back_to_normal') return o.map((y, k) => { const b = k ? o[k - 1] : null; return y === null || b === null ? null : y === 0 && b !== 0 ? -b : 0 });
  return o.map(y => y === null ? null : s === 'extreme' ? y : s === 'extreme_high' ? y > 0 ? 1 : 0 : y < 0 ? -1 : 0);
}
