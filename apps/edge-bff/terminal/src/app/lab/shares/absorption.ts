/* Absorption of a share: a large net HAKA (HAKI) that moved the price less than such a flow usually does (the coin's rule, lab/deriv/formulas.ts absorbed), and which brokers stood on the other side.
   HAKA/HAKI is published as a day's total, of nobody in particular: the names are the largest net buyers of a day whose selling was absorbed, never the counterparties of single trades */
import type { Params } from '../../../calc/indicators';
import { count } from '../deriv/exhaustion';
import { absorbed, BANDS, bands, flowView, inFlow, type Col } from '../deriv/formulas';
import { chosen, largest, type Days } from './exhaustion';

export const ABSORB_OUTS = ['took_l', 'took_s', 'dot', 'held', 'dotted', 'big', 'took', 'net', 'ret', 'usual', 'few', 'up', 'lo', 'mid', 'flow', 'part', 'effort'];
export interface Taken { names: [string, number][]; /** their part of all net buying (selling) under the same filters */ part: number }
export function shareAbsorption(c: Days, p: Params): Record<string, Col> & { _taken: (t: number) => Taken } {
  const R = c.rows, n = R.N, C = c.close.map((x, i, a) => x ?? a[i - 1] ?? 0) as number[], T = c.trade, roll = count(p.roll, 1, 1), top = count(p.top, 3, 1), investors = (p.investors as string[]) ?? ['Foreign', 'Domestic'];
  const a = absorbed({ fu:C.map((_, i) => T?.has[i] ? T.bv[i] - T.sv[i] : null), c:C } as any, { roll, moved:p.moved, big_pct:p.big_pct, big_len:p.usual_len }, n), line = p.band === BANDS && !flowView(p) /* that view has no reference line */ ? bands(a.took, { ref_avg:p.band_len, ref_sd:p.band_sd }) : null, days: number[][] = Array.from({ length:n }, () => []), every = chosen(c, { ...p, scope:'all' }, investors), mine = chosen(c, p, investors); for (let k = 0; k < R.n; k++) if (every(k)) days[R.t[k]].push(k);
  const memo = new Map<number, Taken>(), taken = (t: number): Taken => { const had = memo.get(t); if (had) return had; const s = a.net[t]! > 0 ? -1 : 1, all = new Float64Array(R.brokers.length), own = new Float64Array(R.brokers.length); for (let d = Math.max(0, t - roll + 1); d <= t; d++) for (const k of days[d]) { const v = R.bv[k] - R.sv[k]; all[R.b[k]] += v; if (mine(k)) own[R.b[k]] += v }
    const total = all.reduce((x, v) => x + Math.max(0, s * v), 0), ids = largest(p.scope === 'selected' ? own : all, s, top), out: Taken = { names:ids.map(b => [R.brokers[b], Math.abs((p.scope === 'selected' ? own : all)[b])]), part:total ? ids.reduce((x, b) => x + s * (p.scope === 'selected' ? own : all)[b], 0) / total : 0 }; memo.set(t, out); return out };
  /** too few days before it to know a usual move; with days enough and none, the price has not gone with the flow (its line through zero does not rise) */
  let had = 0; const need = Math.max(5, Math.floor(+(p.usual_len as number) || 120)) + roll, few = a.net.map((x, i) => x === null || a.ret[i] === null ? null : +(++had <= need));
  if (line) a.big = line.big;                               // with the band a bar is marked beyond it, and not by the two limits; before the band stands nothing is known (`shown`)
  /* with brokers chosen, only what they took in is marked */
  const shown = a.big.map((x, i) => line && line.up[i] === null ? null : x === 1 && R.has[i] === 1 && p.scope === 'selected' && !taken(i).names.length ? 0 : x);
  const none:Col = a.took.map(() => null); return Object.assign({ took_l:a.took.map(x => x === null ? null : Math.max(0, x)), took_s:a.took.map(x => x === null ? null : Math.min(0, x)), dot:a.took.map((x, i) => shown[i] === 1 ? x : null), held:a.took.map((x, i) => shown[i] === 1 ? x : null), dotted:shown, big:a.big, took:a.took, net:a.net, ret:a.ret, usual:a.usual, ...inFlow(a), few, up:line?.up ?? none, lo:line?.lo ?? none, mid:line?.mid ?? none, day:a.took.map((x, i) => x === null ? null : i) }, { _taken:taken }) as any;
}
