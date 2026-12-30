/* How near a condition is (UD961 1, the user 2026-12-27: "Go, pakai usulan Anda"): against the ticker's own last 30 days, so one rule
   serves every coin. 0.8 means nearer than on 80% of the readings of that time. A condition that holds is 1; one that cannot be
   measured yet (dist null) is farther than any distance, so 0. A reading looks back only: the readings after it never change it.

   The score: every condition is worth the same. In a sequence a met condition counts in full, the one in turn by how near it is, the
   ones after it nothing, and one that must be active at the signal by how near it is, whatever the triggers do; of conditions that hold together, the mean. */
import type { Compiled, Reading } from './engine.ts';
import type { Cond } from './kinds.ts';
import { STEP } from './bars.ts';

export const WINDOW_S = 30 * 86400;
/** the distances of a condition at its own readings (one per candle of its timeframe), kept once per series */
function past(c: Compiled, cond: Cond): { d: Float64Array; at: (i: number) => number } {
  const { x } = c, own = x.of(cond.spec.tf), key = `past|${JSON.stringify({ ...cond.spec, same_candle: undefined, early: undefined, active: undefined, at_least: undefined, gap: undefined })}`;
  const d = x.once(key, () => {
    const v = new Float64Array(own.b.t.length).fill(Infinity);
    // the reading of a higher candle is taken at the 5m candle that closed it
    for (let i = 0, j = -1; i < x.b.t.length; i++) { const k = own.at(i); if (k <= j) continue; j = k; const q = cond.dist(i); v[k] = q === null ? Infinity : q }
    return v;
  });
  return { d, at: own.at };
}
export function near(c: Compiled, cond: Cond, i: number): number { return cond.met(i) ? 1 : share(c, cond, i) }
/** the share of the readings of the last 30 days that were farther than the one at candle `i` */
function share(c: Compiled, cond: Cond, i: number): number {
  const { d, at } = past(c, cond), j = at(i);
  if (j < 0 || !Number.isFinite(d[j])) return 0;
  const from = Math.max(0, j - Math.round(WINDOW_S / cond.grid) + 1), v = d[j]; let far = 0;
  for (let k = from; k <= j; k++) if (d[k] > v) far++;
  return far / (j - from + 1);
}
/** a condition of several parts (dots, or the steps of a chain): `done` of `of`, and how near the next part is */
export interface Part { done: number; of: number; next: number }
/** condition `k` at candle `i` in a group with `count` events and `ptr` of its chains done */
export function slotPart(c: Compiled, k: number, i: number, count: number, ptr: readonly number[] | null): Part {
  const { chains } = c.slots[k];
  // the opener: the events it has, and how near the next one is. The event counted last still holds at `i`: it is not the next one, so its distance is read
  // an event that holds while no group counts it belongs to one that gave its signal: the next group cannot be measured before it is over
  if (k === c.chain[0]) { const cond = chains[0][0].cond, need = cond.spec.at_least as number; if (!count && cond.met(i)) return { done: 0, of: need, next: 0 }; return { done: Math.min(count, need - 1), of: need, next: count ? share(c, cond, i) : near(c, cond, i) } }
  return chains.map((ch, q): Part => { const done = ptr?.[q] ?? 0; return { done, of: ch.length, next: done < ch.length ? near(c, ch[done].cond, i) : 0 } }).reduce((a, b) => nearOf(b) > nearOf(a) ? b : a);
}
const nearOf = (p: Part) => Math.min(.99, (p.done + p.next) / p.of);
export const slotNear = (c: Compiled, k: number, i: number, count: number, ptr: readonly number[] | null): number => nearOf(slotPart(c, k, i, count, ptr));
export function scoreAt(c: Compiled, r: Reading, i: number): number {
  const n = c.slots.length, m = c.chain.length, k = m ? r.stage[i] : 0, on = c.active.map(q => c.slots[q].chains[0][0].cond), met = k >= m && on.every(q => q.met(i));
  // 100 is a signal and nothing else is
  return met ? 100 : Math.min(99, Math.round((k + (k < m ? slotNear(c, c.chain[k], i, r.count[i], k ? r.steps[i] ?? null : null) : 0) + on.reduce((s, q) => s + near(c, q, i), 0)) / n * 100));
}
/** the score every 15 minutes of the last 24 hours, oldest first, the last at candle `i` */
export function scores(c: Compiled, r: Reading, i: number, every = 900, span = 86400): { t: number; v: number }[] {
  const b = c.x.b, out: { t: number; v: number }[] = []; let next = b.t[i];
  for (let k = i; k >= 0 && b.t[i] - b.t[k] <= span; k--) if (b.t[k] <= next) { out.push({ t: b.t[k] + STEP, v: scoreAt(c, r, k) }); next = b.t[k] - every }
  return out.reverse();
}
