/* An AI trader's alarm (EXEC-AI-TRADER, the user 2026-12-28: "Alarm itu AI yang set. Bukan kita"): conditions on the indicators of a coin at the close of a candle, all or any of them. One rule says
   whether it is true, for the candle that just closed (/v1/check) and for every candle of the past (/v1/rehearse), so what a rehearsal counts is what will ring. It is judged on every close in turn, for the last ones also when the engine was away meanwhile. It rings when it becomes true, not while
   it stays true; the engine (apps/ai-gateway) keeps the pause after a ring and calls the AI. */
import { TF_S } from './bars.ts';
import type { Bars } from './bars.ts';
import { itemOf } from './catalog.ts';
import type { Item } from './catalog.ts';
import type { Values } from './compute.ts';
import { sig } from './read.ts';
import { comparedOf, place, pointsOf } from './relative.ts';
import type { Point } from './relative.ts';

export const PRICE = 'price', COMPARE = ['value', 'average', 'sd', 'percentile'] as const, OPS = ['above', 'below', 'crosses_above', 'crosses_below'] as const;
export interface Condition { indicator: string; output: string | null; compare: typeof COMPARE[number]; op: typeof OPS[number]; /** null with 'average' */ level: number | null }
export interface Alarm { id: string; /** null: every coin */ tickers: string[] | null; timeframe: string; match: 'all' | 'any'; conditions: Condition[] }
export const MOST_ALARMS = 200, MOST_CONDITIONS = 6;

/** the alarm of a request, or the words of what is wrong with it */
export function alarmOf(x: any): Alarm | string {
  const bad = (s: string) => `Alarm ${String(x?.id ?? '?').slice(0, 40)}: ${s}`;
  if (typeof x?.id !== 'string' || !x.id || x.id.length > 40) return 'Every alarm has an id of up to 40 characters.';
  if (x.tickers !== null && !(Array.isArray(x.tickers) && x.tickers.length && x.tickers.every((t: unknown) => typeof t === 'string'))) return bad('tickers is a list of coins, or null for all.');
  if (!(x.timeframe in TF_S)) return bad(`${x.timeframe} is not a timeframe: ${Object.keys(TF_S).join(', ')}.`); if (x.match !== 'all' && x.match !== 'any') return bad('match is all or any.');
  if (!Array.isArray(x.conditions) || !x.conditions.length || x.conditions.length > MOST_CONDITIONS) return bad(`conditions is a list of 1 to ${MOST_CONDITIONS}.`);
  for (const c of x.conditions) {
    if (!COMPARE.includes(c?.compare) || !OPS.includes(c.op)) return bad('a condition compares value, average, sd or percentile, and is above, below, crosses_above or crosses_below.');
    if (c.compare === 'average' ? c.level !== null : !Number.isFinite(c.level)) return bad('a condition has a level, and none with average.');
    const it = c.indicator === PRICE ? null : itemOf(c.indicator); if (c.indicator !== PRICE && !it?.outs.some(o => o.k === c.output)) return bad(`${c.indicator}.${c.output} is not an output of the catalog (/v1/catalog).`);
    if (it?.outs.find(o => o.k === c.output)!.late) return bad(`${c.indicator}.${c.output} comes a day late: there is nothing to wait for.`);
    if (c.compare !== 'value' && (!it || ['state', 'flag'].includes(it.outs.find(o => o.k === c.output)!.kind))) return bad(`${c.indicator}.${c.output ?? 'close'} has no average, deviation or percentile here: compare its value.`);
  }
  return x as Alarm;
}
export const needsContract = (a: Alarm) => a.conditions.some(c => c.indicator !== PRICE && itemOf(c.indicator)!.source === 'contract');
export const itemsOf = (a: Alarm): Item[] => [...new Set(a.conditions.filter(c => c.indicator !== PRICE).map(c => itemOf(c.indicator)!))];

/** whether the number stands on the side the condition names; null: there is no such number */
function stands(c: Condition, p: Point | null): boolean | null {
  if (!p) return null; const up = c.op === 'above' || c.op === 'crosses_above', L = c.level!;
  if (c.compare === 'value') return up ? p.x > L : p.x < L;
  if (c.compare === 'average') return p.avg === null ? null : up ? p.x > p.avg : p.x < p.avg;
  if (c.compare === 'sd') return p.sd === null ? null : up ? p.sd > L : p.sd < L;
  return p.lo === null || p.hi === null ? null : up ? p.lo > L : p.hi < L;
}
/** a condition at a candle; `was`: its number a candle before. A crossing is true on the candle it happens on */
export function truth(c: Condition, p: Point | null, was: Point | null): boolean { const on = stands(c, p); return on === true && (!c.op.startsWith('crosses') || stands(c, was) === false) }
export const met = (a: Alarm, each: readonly boolean[]) => a.match === 'all' ? each.every(Boolean) : each.some(Boolean);
/** the number a condition compares, as a person reads it: the value, how far from the average, the deviations, the percentile */
export function shown(c: Condition, p: Point | null): number | null { const v = !p ? null : c.compare === 'value' ? p.x : c.compare === 'average' ? p.avg === null ? null : p.x - p.avg : c.compare === 'sd' ? p.sd : place(p); return v === null ? null : sig(v, c.compare === 'value' ? 6 : 3) }

/** where an alarm would have rung in the candles from `from` on: the close of each candle it became true at, `quiet` seconds apart at least. since: the first close it could be judged at; null: never */
export function rings(a: Alarm, b: Bars, values: ReadonlyMap<string, Values>, n: number, from: number, quiet: number): { at: number[]; since: number | null; now: boolean } {
  const s = TF_S[a.timeframe], count = b.t.length, points = a.conditions.map(c => { const it = c.indicator === PRICE ? null : itemOf(c.indicator)!, v = it && values.get(c.indicator)?.[c.output!]; if (it && !v) return null;
    return pointsOf(it ? comparedOf(it.outs.find(o => o.k === c.output)!.kind, v!, b.c) : i => b.c[i] ?? null, count, Math.max(0, from - 1), n, it ? it.window : { avg: 1, len: 2 }) });
  const at = (i: number) => met(a, a.conditions.map((c, k) => truth(c, points[k]?.[i] ?? null, points[k]?.[i - 1] ?? null))), known = (i: number) => a.conditions.every((c, k) => stands(c, points[k]?.[i] ?? null) !== null);
  let since: number | null = null, before = false, last = -Infinity; const out: number[] = [];
  for (let i = Math.max(1, from); i < count; i++) { if (since === null) { if (!known(i)) continue; since = b.t[i] + s; before = at(i - 1) } const on = at(i), close = b.t[i] + s; if (on && !before && close - last >= quiet) { out.push(close); last = close } before = on }
  return { at: out, since, now: before };
}
