/* Breakout Quality on the price (breakout.ts counts, this draws): the levels that were broken, how each ended and its retest, and the ones a close would have to be beyond next */
import type { Params } from '../../../calc/indicators';
import { numberFormat } from '../../../data/intlCache';
import { markOf } from './exhaustion';

const TENTH = numberFormat('en-US', { maximumFractionDigits:1 }), WHOLE = numberFormat('en-US', { maximumFractionDigits:0 });
/** a price as short as it can be told */
export const priceText = (v: number): string => v >= 20000 ? WHOLE.format(v) : v >= 1000 ? TENTH.format(v) : String(+v.toPrecision(5));
/** the lines of the broken levels, one for each breakout: from the high (low) that was broken to where it is known how it ended. `daily`: an intraday chart of a day's figures has no candle to begin from */
export interface Level { from: number; to: number; price: number; up: boolean; strong: boolean; end: number; /** a level not broken yet, by its name */ next?: string; /** the candle that came back to it, and whether it held there */ retest?: { at: number; ok: boolean } }
export function levels(raw: any, p: Params, daily = false): Level[] {
  if (!raw?.play) return []; const out: Level[] = [], n = raw.play.length, mark = markOf(p), z = n - 1;
  if (p.next !== false && z >= 0) for (const [k, f, up, name] of [['hi', 'hi_from', true, 'Resistance'], ['low', 'low_from', false, 'Support']] as const) if ((raw[k][z] ?? null) !== null) out.push({ from:daily ? Math.max(0, n - 40) : raw[f][z], to:z, price:raw[k][z], up, strong:false, end:0, next:`${name} ${priceText(raw[k][z])}` });
  if (p.level === false) return out;
  /* a retest that held at first and whose breakout failed after it is one that failed */
  const came = new Map<number, { at: number; ok: boolean; touched: boolean }>(); if (raw.re) for (let i = 0; i < n; i++) if (raw.re[i]) { const id = raw.re_i[i], had = came.get(id); if (!had) came.set(id, { at:i, ok:raw.re[i] > 0, touched:raw.re[i] > 0 }); else if (raw.re[i] < 0) had.ok = false }
  for (let i = 0; i < n; i++) { const id = raw.play[i]; if (id === null) continue; let j = i; while (j + 1 < n && raw.play[j + 1] === id) j++; const strong = Math.abs(raw.bar[i]) >= mark; if (p.marks !== 'Strong' || strong) out.push({ from:daily ? i : raw.origin[i], to:j, price:raw.level[i], up:raw.side[i] > 0, strong, end:raw.state[j], ...(came.has(id) && (came.get(id)!.touched || raw.state[j] >= 0) ? { retest:came.get(id) } : {}) }); i = j }
  return out;
}
/** what of it is drawn on the price: its marks, the broken levels or the next ones */
export const drawsOnPrice = (p: Params): boolean => p.marks !== 'Off' || p.level !== false || p.next !== false;
