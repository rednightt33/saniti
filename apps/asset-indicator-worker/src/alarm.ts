/* An AI trader's alarm (EXEC-AI-TRADER, the user 2026-12-28: "Alarm itu AI yang set. Bukan kita"): conditions on the indicators of a coin at the close of a candle, all or any of them. One rule says
   whether it is true, for the candle that just closed (/v1/check) and for every candle of the past (/v1/rehearse), so what a rehearsal counts is what will ring. It is judged on every close in turn, for the last ones also when the engine was away meanwhile. It rings when it becomes true, not while
   it stays true; the engine (apps/ai-gateway) keeps the pause after a ring and calls the AI.
   A condition may read a longer timeframe or another coin than the alarm (the user 2026-12-28: "ya", to one alarm of two timeframes or two coins): its last candle that had closed by then. A crossing there stays true until that
   timeframe closes its next candle.
   The entry rule of a strategy is such an alarm (the user 2026-12-29, after 85 of 236 entries of the past had no ring: rules say "within the last 24 candles", "above the highest of the 18 before", "first this, then that", and an
   alarm knew only now). So a condition may hold a figure over its last candles (over), against another figure (than), at any of the last candles (within, times), and after a setup on an earlier candle (setup). One judge reads them
   for the candle that closed and for the past. */
import { TF_S } from './bars.ts';
import type { Bars } from './bars.ts';
import { itemOf } from './catalog.ts';
import type { Item } from './catalog.ts';
import type { Values } from './compute.ts';
import { sig } from './read.ts';
import { comparedOf, place, pointAt, pointsOf } from './relative.ts';
import type { Point, Window } from './relative.ts';

export const PRICE = 'price', PRICES = ['close', 'open', 'high', 'low', 'volume'] as const, COMPARE = ['value', 'average', 'sd', 'percentile'] as const, OPS = ['above', 'below', 'crosses_above', 'crosses_below'] as const;
export const HOW = ['change', 'sum', 'mean', 'min', 'max', 'place'] as const;
/** a figure over its last `n` candles, this one among them: its change since the one n before, their sum (of a flag: how often it was on), mean, lowest, highest, or its place between those two (0 to 100; the price's between the lowest
    low and the highest high). A figure read so, or beside another, is taken as it stands: a line is its own price, a running sum its sum. With `compare` it stands beside what it was at the candles before, as an indicator's own figure does */
export interface Over { how: typeof HOW[number]; n: number }
/** another figure of the same coin and timeframe in place of a level: `before` candles earlier, or at the candle of the alarm's setup; the level is then added to it */
export interface Than { indicator: string; output: string | null; over?: Over; before?: number; setup?: boolean }
export interface Condition { indicator: string; /** of the price: null, the close, or one of PRICES */ output: string | null; compare: typeof COMPARE[number]; op: typeof OPS[number]; /** null with 'average' */ level: number | null; /** a longer one than the alarm's; none: the alarm's own */ timeframe?: string; /** another coin than the one the alarm is judged for */ ticker?: string;
  over?: Over; than?: Than; /** true when it held at any of this many last candles, this one among them */ within?: number; /** at so many of them */ times?: number }
/** what had to be true, all of it at one candle, on one of the `within` candles before the alarm's */
export interface Setup { conditions: Condition[]; within: number }
export interface Alarm { id: string; /** null: every coin */ tickers: string[] | null; timeframe: string; match: 'all' | 'any'; conditions: Condition[]; setup?: Setup }
export const MOST_ALARMS = 200, MOST_CONDITIONS = 8, MOST_WITHIN = 100, MOST_OVER = 300;
/** every condition of an alarm, its setup's last */
export const all = (a: Alarm): Condition[] => a.setup ? [...a.conditions, ...a.setup.conditions] : a.conditions;

/** the alarm of a request, or the words of what is wrong with it */
export function alarmOf(x: any): Alarm | string {
  const bad = (s: string) => `Alarm ${String(x?.id ?? '?').slice(0, 40)}: ${s}`;
  if (typeof x?.id !== 'string' || !x.id || x.id.length > 40) return 'Every alarm has an id of up to 40 characters.';
  if (x.tickers !== null && !(Array.isArray(x.tickers) && x.tickers.length && x.tickers.every((t: unknown) => typeof t === 'string'))) return bad('tickers is a list of coins, or null for all.');
  if (!(x.timeframe in TF_S)) return bad(`${x.timeframe} is not a timeframe: ${Object.keys(TF_S).join(', ')}.`); if (x.match !== 'all' && x.match !== 'any') return bad('match is all or any.');
  if (!Array.isArray(x.conditions) || !x.conditions.length || x.conditions.length > MOST_CONDITIONS) return bad(`conditions is a list of 1 to ${MOST_CONDITIONS}.`);
  const setup = x.setup ?? undefined, whole = (v: unknown, a: number, z: number) => Number.isInteger(v) && (v as number) >= a && (v as number) <= z;
  if (setup !== undefined && (!Array.isArray(setup.conditions) || !setup.conditions.length || x.conditions.length + setup.conditions.length > MOST_CONDITIONS || !whole(setup.within, 1, MOST_WITHIN))) return bad(`setup has conditions, at most ${MOST_CONDITIONS} with the alarm's own, and within, 1 to ${MOST_WITHIN} candles.`);
  const outOf = (r: { indicator: string; output: string | null }): string | null => {
    if (r.indicator === PRICE) return r.output === null || PRICES.includes(r.output as any) ? null : `the price is its ${PRICES.join(', ')}.`;
    const o = itemOf(r.indicator)?.outs.find(o => o.k === r.output); return !o ? `${r.indicator}.${r.output} is not an output of the catalog (/v1/catalog).` : o.late ? `${r.indicator}.${r.output} comes a day late: there is nothing to wait for.` : null;
  }, overOf = (o: Over | undefined): string | null => o === undefined || HOW.includes(o?.how) && whole(o.n, o.how === 'change' ? 1 : 2, MOST_OVER) ? null : `over is one of ${HOW.join(', ')} and n, up to ${MOST_OVER} candles.`;
  for (const [k, c] of [...x.conditions, ...(setup?.conditions ?? [])].entries()) {
    if (!COMPARE.includes(c?.compare) || !OPS.includes(c.op)) return bad('a condition compares value, average, sd or percentile, and is above, below, crosses_above or crosses_below.');
    if (c.compare === 'average' ? c.level !== null : !(c.than !== undefined && c.level === null || Number.isFinite(c.level))) return bad('a condition has a level, and none with average.');
    const it = c.indicator === PRICE ? null : itemOf(c.indicator), wrong = outOf(c) ?? overOf(c.over) ?? (c.than === undefined ? null : outOf(c.than) ?? overOf(c.than?.over)); if (wrong) return bad(wrong);
    if (c.compare !== 'value' && c.over === undefined && (!it || ['state', 'flag'].includes(it.outs.find(o => o.k === c.output)!.kind))) return bad(`${c.indicator}.${c.output ?? 'close'} has no average, deviation or percentile here: compare its value.`);
    if (c.compare !== 'value' && c.than !== undefined) return bad('than compares the value.');
    if (c.within !== undefined && !whole(c.within, 2, MOST_WITHIN) || c.times !== undefined && !whole(c.times, 1, c.within ?? 1)) return bad(`within is 2 to ${MOST_WITHIN} candles, times how many of them.`);
    if (c.than?.before !== undefined && !whole(c.than.before, 0, MOST_WITHIN)) return bad(`before is up to ${MOST_WITHIN} candles.`);
    if (c.than?.setup && (!setup || k >= x.conditions.length || c.timeframe !== undefined || c.ticker !== undefined || c.than.before)) return bad("than reads the setup's candle in a condition of the alarm's own coin and timeframe, where the alarm has a setup.");
    if (c.timeframe !== undefined && !(c.timeframe in TF_S)) return bad(`${c.timeframe} is not a timeframe: ${Object.keys(TF_S).join(', ')}.`);
    if (c.timeframe !== undefined && TF_S[c.timeframe] < TF_S[x.timeframe]) return bad(`an alarm is judged at the closes of its own timeframe, ${x.timeframe}: a condition reads that one or a longer one, not ${c.timeframe}.`);
    if (c.ticker !== undefined && (typeof c.ticker !== 'string' || !c.ticker)) return bad('the ticker of a condition is a coin.');
  }
  return x as Alarm;
}
/** where a condition of an alarm is read, for the coin it is judged for */
export const placeOf = (a: Alarm, c: Condition, coin: string) => ({ ticker: c.ticker ?? coin, tf: c.timeframe ?? a.timeframe });
export const ofContract = (c: { indicator: string }): boolean => c.indicator !== PRICE && itemOf(c.indicator)!.source === 'contract';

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

/** where a condition is read for one coin. spot: its candle that had closed last at the close of candle i of the alarm; point: the number it compares there, beside the ones before; raw: any figure as it stands */
export interface Track { spot(i: number): number; point(k: number): Point | null; raw(indicator: string, output: string | null, k: number): number | null }
/** each: every condition, and last the setup where there is one; now: the number each compares; beside: what stands beside it where that is no fixed level */
export interface Seen { met: boolean; each: boolean[]; now: (number | null)[]; beside: (number | null)[] }

/** a figure at candle k, or over the candles up to it. A hole among them is left out, more than half of them missing is no number */
function figure(t: Track, r: { indicator: string; output: string | null; over?: Over }, k: number): number | null {
  const at = (q: number, output = r.output) => q < 0 ? null : t.raw(r.indicator, output, q), x = at(k), o = r.over; if (!o || x === null) return x;
  if (o.how === 'change') { const y = at(k - o.n); return y === null ? null : x - y }
  const price = r.indicator === PRICE && o.how === 'place'; let seen = 0, sum = 0, lo = Infinity, hi = -Infinity;
  for (let q = k; q > k - o.n; q--) { const y = at(q); if (y === null) continue; seen++; sum += y; lo = Math.min(lo, price ? at(q, 'low')! : y); hi = Math.max(hi, price ? at(q, 'high')! : y) }
  return 2 * seen < o.n ? null : o.how === 'sum' ? sum : o.how === 'mean' ? sum / seen : o.how === 'min' ? lo : o.how === 'max' ? hi : hi > lo ? 100 * (x - lo) / (hi - lo) : null;
}
const asItStands = (c: Condition) => c.over !== undefined || c.than !== undefined || c.indicator === PRICE;
/** a figure over candles beside its own past: the sum of 6 candles at percentile 95 of the sums before it (the user 2026-12-29: "bisa derive atau create. Kalkulasi sendiri") */
const besideItself = (c: Condition) => c.over !== undefined && c.compare !== 'value';
/** the window such a figure stands beside: the indicator's own; of the price, that of an indicator without one */
const windowOfIts = (c: Condition): Window => itemOf(c.indicator)?.window ?? { avg: 20, len: 100 };
/** what is judged at candle i of the alarm, for one coin. `tracks`: one a condition (all()) */
export function judge(a: Alarm, tracks: readonly Track[]): { at: (i: number) => Seen; known: (i: number) => boolean } {
  const list = all(a), own = a.conditions.length, held = list.map(() => new Map<number, boolean>()), ready = new Map<number, boolean>();
  /** a figure over candles, kept: the next candle stands beside the same ones. Read back as far as twice its window, for a hole is no figure */
  const sums = list.map(() => new Map<number, number | null>()), sum = (n: number, q: number) => { let v = sums[n].get(q); if (v === undefined) sums[n].set(q, v = figure(tracks[n], list[n], q)); return v };
  const beside = (n: number, k: number): Point | null => { const w = windowOfIts(list[n]), from = Math.max(0, k - 2 * w.len); return sum(n, k) === null ? null : pointAt(i => sum(n, i + from), k - from, 1, w) };
  /** the two numbers of a condition at its candle k; j: the candle of the setup */
  const pair = (n: number, k: number, j: number): [number | null, number | null] => { const c = list[n], t = tracks[n], y = c.than; return [figure(t, c, k), y ? add(figure(t, y, y.setup ? j : k - (y.before ?? 0)), c.level ?? 0) : c.level] };
  const on = (n: number, k: number, j: number): boolean | null => { const c = list[n]; if (besideItself(c)) return stands(c, beside(n, k)); if (!asItStands(c)) return stands(c, tracks[n].point(k)); const [x, y] = pair(n, k, j); return x === null || y === null ? null : c.op === 'above' || c.op === 'crosses_above' ? x > y : x < y };
  const once = (n: number, k: number, j: number) => { const c = list[n]; return asItStands(c) ? on(n, k, j) === true && (!c.op.startsWith('crosses') || on(n, k - 1, j) === false) : truth(c, tracks[n].point(k), tracks[n].point(k - 1)) };
  const holds = (n: number, k: number, j: number): boolean => {
    const c = list[n], one = (q: number) => { if (c.than?.setup) return once(n, q, j); let v = held[n].get(q); if (v === undefined) held[n].set(q, v = once(n, q, j)); return v }; if (!c.within) return one(k);
    let left = c.times ?? 1; for (let q = k; q > k - c.within && q >= 0; q--) if (one(q) && !--left) return true; return false;
  };
  const setUp = (j: number) => { let v = ready.get(j); if (v === undefined) ready.set(j, v = a.setup!.conditions.every((_, q) => holds(own + q, tracks[own + q].spot(j), j))); return v };
  return {
    known: i => list.every((c, n) => c.than?.setup ? true : on(n, tracks[n].spot(i), i) !== null),
    at: i => {
      const spots = a.conditions.map((_, n) => tracks[n].spot(i)), seen = (j: number) => a.conditions.map((_, n) => holds(n, spots[n], j)); let each = seen(-1), last = -1, set = !a.setup, ok = set && met(a, each);
      if (a.setup) for (let j = i - 1, first = true; !ok && j >= 0 && j >= i - a.setup.within; j--) if (setUp(j)) { const e = seen(j); if (first || met(a, e)) { each = e; last = j } first = false; set = true; ok = met(a, e) }
      const two = a.conditions.map((c, n) => besideItself(c) ? [shown(c, beside(n, spots[n])), null] : asItStands(c) ? pair(n, spots[n], last) : [shown(c, tracks[n].point(spots[n])), null]), short = (v: number | null) => v === null ? null : sig(v, 6);
      return { met: ok, each: a.setup ? [...each, set] : each, now: [...two.map(([x], n) => asItStands(a.conditions[n]) && !besideItself(a.conditions[n]) ? short(x) : x), ...(a.setup ? [null] : [])], beside: [...two.map(([, y], n) => a.conditions[n].than ? short(y) : null), ...(a.setup ? [null] : [])] };
    },
  };
}
const add = (x: number | null, y: number) => x === null ? null : x + y;

/** what a condition is read from in the past: the candles of its coin and timeframe, the values of its indicator, where they begin to be right, and how many candles back a reading may be */
export interface Past { tf: string; bars: Bars; values: ReadonlyMap<string, Values>; from: number; n: number }
/** where an alarm would have rung in the candles of `b`, those of the alarm's own coin and timeframe: the close of each candle it became true at, `quiet` seconds apart at least. `of`: the past of each condition (all()). since: the
    first close it could be judged at; null: never */
export function rings(a: Alarm, b: Bars, of: readonly Past[], from: number, quiet: number): { at: number[]; since: number | null; now: boolean } {
  const s = TF_S[a.timeframe], count = b.t.length, { at, known } = judge(a, all(a).map((c, k) => trackOf(c, of[k], b, s)));
  let since: number | null = null, before = false, last = -Infinity; const out: number[] = [];
  for (let i = Math.max(1, from); i < count; i++) { if (since === null) { if (!known(i)) continue; since = b.t[i] + s; before = at(i - 1).met } const on = at(i).met, close = b.t[i] + s; if (on && !before && close - last >= quiet) { out.push(close); last = close } before = on }
  return { at: out, since, now: before };
}
export const priceOf = (b: Bars, output: string | null, k: number): number | null => { const v = (output === 'open' ? b.o : output === 'high' ? b.h : output === 'low' ? b.l : output === 'volume' ? b.v : b.c)[k]; return Number.isFinite(v) ? v : null };
function trackOf(c: Condition, q: Past, b: Bars, s: number): Track {
  const raw = (indicator: string, output: string | null, k: number) => { if (indicator === PRICE) return priceOf(q.bars, output, k); const v = q.values.get(indicator)?.[output!]?.[k]; return typeof v === 'number' && Number.isFinite(v) ? v : null };
  const it = c.indicator === PRICE ? null : itemOf(c.indicator)!, v = it && q.values.get(c.indicator)?.[c.output!];
  const points = asItStands(c) || !v ? null : pointsOf(comparedOf(it.outs.find(o => o.k === c.output)!.kind, v, q.bars.c), q.bars.t.length, Math.max(0, q.from - 1), q.n, it.window);
  // the candle of the condition that had closed last at the close of candle i
  const own = q.bars === b, step = TF_S[q.tf], t = q.bars.t, idx = new Int32Array(own ? 0 : b.t.length); let j = -1; if (!own) for (let i = 0; i < b.t.length; i++) { while (j + 1 < t.length && t[j + 1] + step <= b.t[i] + s) j++; idx[i] = j }
  return { raw, point: k => points?.[k] ?? null, spot: own ? i => i : i => i < 0 ? -1 : idx[i] };
}
