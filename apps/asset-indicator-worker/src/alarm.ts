/* An AI trader's alarm (EXEC-AI-TRADER, the user 2026-12-28: "Alarm itu AI yang set. Bukan kita"): conditions on the indicators of a coin at the close of a candle, all or any of them. One rule says
   whether it is true, for the candle that just closed (/v1/check) and for every candle of the past (/v1/rehearse), so what a rehearsal counts is what will ring. It is judged on every close in turn, for the last ones also when the engine was away meanwhile. It rings when it becomes true, not while
   it stays true; the engine (apps/ai-gateway) keeps the pause after a ring and calls the AI.
   A condition may read a longer timeframe or another coin than the alarm (the user 2026-12-28: "ya", to one alarm of two timeframes or two coins): its last candle that had closed by then. A crossing there stays true until that
   timeframe closes its next candle.
   The entry rule of a strategy is such an alarm (the user 2026-12-29, after 85 of 236 entries of the past had no ring: rules say "within the last 24 candles", "above the highest of the 18 before", "first this, then that", and an
   alarm knew only now). So a condition may hold a figure over its last candles (over), against another figure (than), at any of the last candles (within, times), and after a setup on an earlier candle (setup). One judge reads them
   for the candle that closed and for the past. Since 2026-12-30 (what the AIs said stood in their way, the user: "Kerjakan juga"): a setup may itself come after one (setup.setup: a flush, then a bounce, then its failure), a condition
   may have others that count in its place (or), a change may be read in percent (change_pct), and the figure beside it may be another coin's (than.ticker: LIT weaker than BTC). The hour and the day are
   no condition (the user 2026-12-30): they are only shown. */
import { TF_S } from './bars.ts';
import type { Bars } from './bars.ts';
import { itemOf } from './catalog.ts';
import type { Item } from './catalog.ts';
import type { Values } from './compute.ts';
import { sig } from './read.ts';
import { comparedOf, place, pointAt, pointsOf, whole } from './relative.ts';
import type { Point, Window } from './relative.ts';

export const PRICE = 'price', PRICES = ['close', 'open', 'high', 'low', 'volume'] as const, COMPARE = ['value', 'average', 'sd', 'percentile'] as const, OPS = ['above', 'below', 'crosses_above', 'crosses_below'] as const;
export const HOW = ['change', 'change_pct', 'sum', 'mean', 'min', 'max', 'place'] as const;
/** a figure over its last `n` candles, this one among them: its change since the one n before (change_pct: in percent of what it was there), their sum (of a flag: how often it was on), mean, lowest, highest, or its place between those two (0 to 100; the price's between the lowest
    low and the highest high). A figure read so, or beside another, is taken as it stands: a line is its own price, a running sum its sum. With `compare` it stands beside what it was at the candles before, as an indicator's own figure does */
export interface Over { how: typeof HOW[number]; n: number }
/** another figure of the same coin and timeframe in place of a level: `before` candles earlier, or at the candle of the setup (`before` candles before that one); the level is then added to it. ticker: of another coin, at the candles that opened when this one's did */
export interface Than { indicator: string; output: string | null; over?: Over; before?: number; setup?: boolean; ticker?: string }
export interface Condition { indicator: string; /** of the price: null, the close, or one of PRICES */ output: string | null; compare: typeof COMPARE[number]; op: typeof OPS[number]; /** null with 'average' */ level: number | null; /** a longer one than the alarm's; none: the alarm's own */ timeframe?: string; /** another coin than the one the alarm is judged for */ ticker?: string;
  over?: Over; than?: Than; /** true when it held at any of this many last candles, this one among them */ within?: number; /** at so many of them */ times?: number; /** it counts as true, too, where one of these is */ or?: Condition[];
  /** with percentile or sd: how many candles the figure stands among, in place of the indicator's own window */ window?: number; /** of the rule's own step: the signal is the candle at which those marked so, together with the setup, become true; the others must hold on that candle and open no signal later */ trigger?: true }
/** what had to be true, all of it at one candle, on one of the `within` candles before the alarm's; and before that candle, the same way, its own */
export interface Setup { conditions: Condition[]; within: number; setup?: Setup }
export interface Alarm { id: string; /** null: every coin */ tickers: string[] | null; timeframe: string; match: 'all' | 'any'; conditions: Condition[]; setup?: Setup }
export const MOST_ALARMS = 200, MOST_CONDITIONS = 10, MOST_WITHIN = 100, MOST_OVER = 300, LEAST_WINDOW = 20, MOST_WINDOW = 300;
/** an alarm, then what had to come before it, the newest first */
export const steps = (a: Alarm): (Alarm | Setup)[] => { const out: (Alarm | Setup)[] = []; for (let s: Alarm | Setup | undefined = a; s; s = s.setup) out.push(s); return out };
/** a condition and those that count in its place */
export const either = (c: Condition): Condition[] => [c, ...(c.or ?? [])];
/** every condition of an alarm: its own, then those of what came before, each followed by the ones that count in its place */
export const all = (a: Alarm): Condition[] => steps(a).flatMap(s => s.conditions.flatMap(either));
/** how many candles before its own a condition reads: within, then over, or before and over of the figure beside it */
const deep = (c: Condition): number => (c.within ?? 1) - 1 + Math.max(overOf(c.over), (c.than?.before ?? 0) + overOf(c.than?.over)), overOf = (o: Over | undefined): number => !o ? 0 : o.how.startsWith('change') ? o.n : o.n - 1;
/** per condition of all(): how many candles before the alarm's the step it is of may lie */
const backs = (a: Alarm): number[] => { let n = 0; return steps(a).flatMap(s => { n += 'within' in s ? s.within : 0; return s.conditions.flatMap(either).map(() => n) }) };
/** the most candles back an alarm reads, with twice the window a figure over candles stands beside */
export const reach = (a: Alarm): number => { const back = backs(a); return 2 + Math.max(...all(a).map((c, k) => back[k] + deep(c) + 2 * windowOfIts(c).len)) };

/** every field a condition, what it stands beside and a setup may have. One that is not here is refused: passed over, the rule would go on as another one than was written (EXEC-STRATEGY-ENGINE UD1170) */
const FIELDS: { condition: Record<keyof Condition, true>; than: Record<keyof Than, true>; over: Record<keyof Over, true>; setup: Record<keyof Setup, true> } = {
  condition: { indicator: true, output: true, compare: true, op: true, level: true, timeframe: true, ticker: true, over: true, than: true, within: true, times: true, or: true, window: true, trigger: true },
  than: { indicator: true, output: true, over: true, before: true, setup: true, ticker: true }, over: { how: true, n: true }, setup: { conditions: true, within: true, setup: true } };
/** the fields of a condition this version judges: edge-bff takes no row of a rule that needs another (app/strategy_added.py `unfit`) */
export const KNOWS: readonly string[] = Object.keys(FIELDS.condition);
const strange = (v: unknown, of: keyof typeof FIELDS): string | null => { const k = v && typeof v === 'object' ? Object.keys(v).find(k => !(k in FIELDS[of])) : undefined; return k === undefined ? null : `${k.slice(0, 40)} is nothing a${of === 'over' ? 'n' : ''} ${of} has: ${Object.keys(FIELDS[of]).join(', ')}.` };

/** the alarm of a request, or the words of what is wrong with it */
export function alarmOf(x: any): Alarm | string {
  const bad = (s: string) => `Alarm ${String(x?.id ?? '?').slice(0, 40)}: ${s}`;
  if (typeof x?.id !== 'string' || !x.id || x.id.length > 40) return 'Every alarm has an id of up to 40 characters.';
  if (x.tickers !== null && !(Array.isArray(x.tickers) && x.tickers.length && x.tickers.every((t: unknown) => typeof t === 'string'))) return bad('tickers is a list of coins, or null for all.');
  if (!(x.timeframe in TF_S)) return bad(`${x.timeframe} is not a timeframe: ${Object.keys(TF_S).join(', ')}.`); if (x.match !== 'all' && x.match !== 'any') return bad('match is all or any.');
  if (!Array.isArray(x.conditions) || !x.conditions.length || x.conditions.length > MOST_CONDITIONS) return bad(`conditions is a list of 1 to ${MOST_CONDITIONS}.`);
  const whole = (v: unknown, a: number, z: number) => Number.isInteger(v) && (v as number) >= a && (v as number) <= z, list = (v: unknown): v is any[] => Array.isArray(v) && v.length > 0;
  let many = 0; for (let s = x; s; s = s.setup ?? undefined) {
    if (!list(s.conditions) || s.conditions.some(c => c?.or !== undefined && (!list(c.or) || c.or.some((o: any) => o?.or !== undefined)))) return bad('a setup has conditions, and or is a list of conditions without another or.');
    if (s !== x && !whole(s.within, 1, MOST_WITHIN)) return bad(`setup has within, 1 to ${MOST_WITHIN} candles.`);
    const odd = (s === x ? null : strange(s, 'setup')) ?? s.conditions.flatMap((c: any) => [c, ...(c?.or ?? [])]).map((c: any) => strange(c, 'condition') ?? strange(c?.over, 'over') ?? strange(c?.than, 'than') ?? strange(c?.than?.over, 'over')).find((w: string | null) => w); if (odd) return bad(odd);
    if ((many += s.conditions.reduce((n: number, c: any) => n + 1 + (c?.or?.length ?? 0), 0)) > MOST_CONDITIONS) return bad(`at most ${MOST_CONDITIONS} conditions, those of the setup and of or among them.`);
  }
  const outOf = (r: { indicator: string; output: string | null }): string | null => {
    if (r.indicator === PRICE) return r.output === null || PRICES.includes(r.output as any) ? null : `the price is its ${PRICES.join(', ')}.`;
    const o = itemOf(r.indicator)?.outs.find(o => o.k === r.output); return !o ? `${r.indicator}.${r.output} is not an output of the catalog (/v1/catalog).` : o.late ? `${r.indicator}.${r.output} comes a day late: there is nothing to wait for.` : null;
  }, overOf = (o: Over | undefined): string | null => o === undefined || HOW.includes(o?.how) && whole(o.n, o.how === 'change' ? 1 : 2, MOST_OVER) ? null : `over is one of ${HOW.join(', ')} and n, up to ${MOST_OVER} candles.`;
  for (const [c, after] of steps(x).flatMap(s => s.conditions.flatMap(either).map(c => [c, s.setup] as const))) {
    if (!COMPARE.includes(c?.compare) || !OPS.includes(c.op)) return bad('a condition compares value, average, sd or percentile, and is above, below, crosses_above or crosses_below.');
    if (c.compare === 'average' ? c.level !== null : !(c.than !== undefined && c.level === null || Number.isFinite(c.level))) return bad('a condition has a level, and none with average.');
    const it = c.indicator === PRICE ? null : itemOf(c.indicator), wrong = outOf(c) ?? overOf(c.over) ?? (c.than === undefined ? null : outOf(c.than) ?? overOf(c.than?.over)); if (wrong) return bad(wrong);
    if (c.compare !== 'value' && c.over === undefined && (!it || ['state', 'flag'].includes(it.outs.find(o => o.k === c.output)!.kind))) return bad(`${c.indicator}.${c.output ?? 'close'} has no average, deviation or percentile here: compare its value.`);
    if (c.compare !== 'value' && c.than !== undefined) return bad('than compares the value.');
    if (c.window !== undefined && !(whole(c.window, LEAST_WINDOW, MOST_WINDOW) && ['percentile', 'sd'].includes(c.compare))) return bad(`window is ${LEAST_WINDOW} to ${MOST_WINDOW} candles, of a percentile or sd.`);
    if (c.trigger !== undefined && (c.trigger !== true || !x.conditions.includes(c) || x.match !== 'all')) return bad('trigger is true, on a condition of the rule itself (not of its setup or an or), with match all.');
    if (c.within !== undefined && !whole(c.within, 2, MOST_WITHIN) || c.times !== undefined && !whole(c.times, 1, c.within ?? 1)) return bad(`within is 2 to ${MOST_WITHIN} candles, times how many of them.`);
    if (c.than?.before !== undefined && !whole(c.than.before, 0, MOST_WITHIN)) return bad(`before is up to ${MOST_WITHIN} candles.`);
    if (c.than?.setup && (!after || c.timeframe !== undefined || c.ticker !== undefined)) return bad("than reads the setup's candle in a condition of the alarm's own coin and timeframe, where a setup came before it.");
    if (c.timeframe !== undefined && !(c.timeframe in TF_S)) return bad(`${c.timeframe} is not a timeframe: ${Object.keys(TF_S).join(', ')}.`);
    if (c.timeframe !== undefined && TF_S[c.timeframe] < TF_S[x.timeframe]) return bad(`an alarm is judged at the closes of its own timeframe, ${x.timeframe}: a condition reads that one or a longer one, not ${c.timeframe}.`);
    if ([c.ticker, c.than?.ticker].some(t => t !== undefined && (typeof t !== 'string' || !t))) return bad('the ticker of a condition is a coin.');
  }
  return x as Alarm;
}
/** where a condition of an alarm is read, for the coin it is judged for */
export const placeOf = (a: Alarm, c: Condition, coin: string) => ({ ticker: c.ticker ?? coin, tf: c.timeframe ?? a.timeframe });
/** every coin an alarm names in a condition */
export const others = (a: Alarm): string[] => all(a).flatMap(c => [c.ticker, c.than?.ticker]).filter((t): t is string => t !== undefined);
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

/** where a condition is read for one coin. spot: its candle that had closed last at the close of candle i of the alarm; point: the number it compares there, beside the ones before; raw: any figure as it stands;
    than: the other coin a figure beside it is of, by the candles of this one: `spot` is its candle that opened with candle k, -1 where it has none */
export interface Track { than?: Track; spot(i: number): number; point(k: number): Point | null; raw(indicator: string, output: string | null, k: number): number | null }
/** each: every condition of the alarm's own, and last what came before where there is something; now: the number each compares; beside: what stands beside it where that is no fixed level; ago: of one that asks for something at one of the last candles, how many of its candles before this one it was true last, and then: the two numbers there; by: which of a condition and those in its
    place these two are of (0: itself), the first that is true; known: false where a figure is missing at this candle and the others leave it open whether the rule is true: that is not a rule that ended (audit 2026-12-30: one
    close without its open interest, and a rule that had stayed true rang again and opened a second position) */
export interface Seen { met: boolean; known: boolean; each: boolean[]; now: (number | null)[]; beside: (number | null)[]; by: number[]; ago: number[]; then: ([number | null, number | null] | null)[] }

const running = (r: { indicator: string; output: string | null }) => r.indicator !== PRICE && itemOf(r.indicator)?.outs.some(o => o.k === r.output && o.kind === 'running');
/** a figure at candle k, or over the candles up to it. A sum, and what a running sum changed by, is that of all of them or none; of an average, a highest, a lowest and a place a hole is left out, and more than half of them missing is no number */
function figure(t: Track, r: { indicator: string; output: string | null; over?: Over }, k: number): number | null {
  const at = (q: number, output = r.output) => q < 0 ? null : t.raw(r.indicator, output, q), x = at(k), o = r.over; if (!o || x === null) return x;
  if (o.how === 'change' || o.how === 'change_pct') { const y = at(k - o.n); return y === null || !whole(q => running(r) ? at(q) : 0, k, o.n) || o.how === 'change_pct' && !y ? null : o.how === 'change' ? x - y : 100 * (x - y) / Math.abs(y) }
  const price = r.indicator === PRICE && o.how === 'place'; let seen = 0, sum = 0, lo = Infinity, hi = -Infinity;
  for (let q = k; q > k - o.n; q--) { const y = at(q); if (y === null) continue; seen++; sum += y; lo = Math.min(lo, price ? at(q, 'low')! : y); hi = Math.max(hi, price ? at(q, 'high')! : y) }
  return 2 * seen < o.n || o.how === 'sum' && seen < o.n ? null : o.how === 'sum' ? sum : o.how === 'mean' ? sum / seen : o.how === 'min' ? lo : o.how === 'max' ? hi : hi > lo ? 100 * (x - lo) / (hi - lo) : null;
}
const asItStands = (c: Condition) => c.over !== undefined || c.than !== undefined || c.indicator === PRICE;
/** a figure over candles beside its own past: the sum of 6 candles at percentile 95 of the sums before it (the user 2026-12-29: "bisa derive atau create. Kalkulasi sendiri") */
const besideItself = (c: Condition) => c.over !== undefined && c.compare !== 'value';
/** the window such a figure stands beside: the indicator's own; of the price, that of an indicator without one */
export const windowOfIts = (c: Condition): Window => { const w = itemOf(c.indicator)?.window ?? { avg: 20, len: 100 }; return c.window === undefined ? w : { ...w, len: c.window } };
/** what is judged at candle i of the alarm, for one coin. `tracks`: one a condition (all()) */
/** said: the number condition n of all() compares at its own candle k and the one it is held against, on one scale; j: the candle of the setup */
export function judge(a: Alarm, tracks: readonly Track[]): { /** whether the triggers stood at candle i, after the setup, null: a figure of theirs is missing and nobody can tell; null instead of it: the rule marks none */ opened: ((i: number) => boolean | null) | null; at: (i: number) => Seen; known: (i: number) => boolean; said: (n: number, k: number, j: number) => [number | null, number | null] } {
  const list = all(a), held = list.map(() => new Map<number, boolean>()), ready = steps(a).map(() => new Map<number, boolean>());
  /** per step, per condition, the places in `list` of it and of those that count in its place */
  let next = 0; const groups = steps(a).map(s => s.conditions.map(c => either(c).map(() => next++))), back = steps(a).map(s => 'within' in s ? s.within : 0);
  /** a figure over candles, kept: the next candle stands beside the same ones. Read back as far as twice its window, for a hole is no figure */
  const sums = list.map(() => new Map<number, number | null>()), sum = (n: number, q: number) => { let v = sums[n].get(q); if (v === undefined) sums[n].set(q, v = figure(tracks[n], list[n], q)); return v };
  const beside = (n: number, k: number): Point | null => { const w = windowOfIts(list[n]), from = Math.max(0, k - 2 * w.len); return sum(n, k) === null ? null : pointAt(i => sum(n, i + from), k - from, 1, w) };
  /** the two numbers of a condition at its candle k; j: the candle of the setup */
  const pair = (n: number, k: number, j: number): [number | null, number | null] => { const c = list[n], t = tracks[n], y = c.than; return [figure(t, c, k), y ? add(figure(t.than ?? t, y, (y.setup ? j : k) - (y.before ?? 0)), c.level ?? 0) : c.level] };
  const on = (n: number, k: number, j: number): boolean | null => { const c = list[n]; if (besideItself(c)) return stands(c, beside(n, k)); if (!asItStands(c)) return stands(c, tracks[n].point(k)); const [x, y] = pair(n, k, j); return x === null || y === null ? null : c.op === 'above' || c.op === 'crosses_above' ? x > y : x < y };
  const once = (n: number, k: number, j: number) => { const c = list[n]; return asItStands(c) ? on(n, k, j) === true && (!c.op.startsWith('crosses') || on(n, k - 1, j) === false) : truth(c, tracks[n].point(k), tracks[n].point(k - 1)) };
  const holds = (n: number, k: number, j: number): boolean => {
    const c = list[n], one = (q: number) => { if (c.than?.setup) return once(n, q, j); let v = held[n].get(q); if (v === undefined) held[n].set(q, v = once(n, q, j)); return v }; if (!c.within) return one(k);
    let left = c.times ?? 1; for (let q = k; q > k - c.within && q >= 0; q--) if (one(q) && !--left) return true; return false;
  };
  /** whether a condition of step d is true at candle i, by itself or by one in its place; j: the candle of the step before */
  const one = (ns: readonly number[], i: number, j: number) => ns.some(n => holds(n, tracks[n].spot(i), j));
  /** the candles before i at which all of step d + 1 was true, the newest first */
  const before = function* (d: number, i: number) { for (let j = i - 1; j >= 0 && j >= i - back[d + 1]; j--) if (stood(d + 1, j)) yield j };
  const stood = (d: number, i: number): boolean => {
    let v = ready[d].get(i); if (v !== undefined) return v; const on = (j: number) => groups[d].every(ns => one(ns, i, j));
    if (d + 1 === groups.length) v = on(-1); else { v = false; for (const j of before(d, i)) if (on(j)) { v = true; break } } ready[d].set(i, v); return v;
  };
  const has = (ns: readonly number[], i: number) => ns.some(n => list[n].than?.setup ? true : on(n, tracks[n].spot(i), i) !== null), known = (i: number) => groups.every(s => s.every(ns => has(ns, i)));
  /** whether one condition of the rule itself is false for sure, whatever the missing ones say */
  const denied = (each: readonly boolean[], i: number) => a.match !== 'any' && groups[0].some((ns, q) => !each[q] && ns.every(n => !list[n].than?.setup && on(n, tracks[n].spot(i), i) !== null));
  const bound = (c: Condition) => c.compare === 'average' ? 0 : c.level;
  const marked = groups[0].filter((_, q) => a.conditions[q].trigger), opens = (i: number) => { const on = (j: number) => marked.every(ns => one(ns, i, j)); if (groups.length === 1) return on(-1); for (const j of before(0, i)) if (on(j)) return true; return false };
  /** a trigger with a figure that is missing neither stands nor is over: read as over, it would begin anew when the figure is back, and signal too late (ERRORS M2032, M2061) */
  const tells = (i: number): boolean | null => opens(i) ? true : marked.some(ns => !one(ns, i, -1) && ns.every(n => list[n].than?.setup || on(n, tracks[n].spot(i), i) !== null)) ? false : marked.every(ns => one(ns, i, -1)) && groups.slice(1).every(s => s.every(ns => has(ns, i))) ? false : null;
  return {
    opened: marked.length ? tells : null,
    known,
    said: (n, k, j) => { const c = list[n]; return besideItself(c) ? [shown(c, beside(n, k)), bound(c)] : !asItStands(c) ? [shown(c, tracks[n].point(k)), bound(c)] : pair(n, k, j) },
    at: i => {
      const seen = (j: number) => groups[0].map(ns => one(ns, i, j)); let each = seen(-1), last = -1, set = !a.setup, ok = set && met(a, each);
      if (a.setup) for (const j of before(0, i)) { const e = seen(j); if (!set || met(a, e)) { each = e; last = j } set = true; if (ok = met(a, e)) break }
      /** how many candles ago a condition that holds was true last */
      const age = (n: number, k: number) => { const c = list[n]; if (!c.within) return 0; let g = 0; while (g < c.within - 1 && !(c.than?.setup ? once(n, k - g, last) : held[n].get(k - g))) g++; return g };
      // of the alternatives that hold, the one that was true last (ERRORS M2054)
      const by = groups[0].map(ns => { let to = 0, least = Infinity; for (const [q, n] of ns.entries()) { const k = tracks[n].spot(i); if (!holds(n, k, last)) continue; const g = age(n, k); if (g < least) { to = q; least = g } if (!g) break } return to }), short = (v: number | null) => v === null ? null : sig(v, 6);
      const read = (n: number, k: number): [number | null, number | null] => { const c = list[n]; if (besideItself(c)) return [shown(c, beside(n, k)), null]; if (!asItStands(c)) return [shown(c, tracks[n].point(k)), null]; const [x, y] = pair(n, k, last); return [short(x), c.than ? short(y) : null] };
      const at_ = groups[0].map((ns, q) => [ns[by[q]], tracks[ns[by[q]]].spot(i)] as const), two = at_.map(([n, k]) => read(n, k)), ago = at_.map(([n, k], q) => each[q] ? age(n, k) : 0);
      const more = a.setup ? [null] : []; return { met: ok, known: ok || denied(each, i) || known(i), each: a.setup ? [...each, set] : each, now: [...two.map(([x]) => x), ...more], beside: [...two.map(([, y]) => y), ...more], by, ago: [...ago, ...more.map(() => 0)], then: [...at_.map(([n, k], q) => ago[q] ? read(n, k - ago[q]) : null), ...more] };
    },
  };
}
const add = (x: number | null, y: number) => x === null ? null : x + y;

/** what a condition is read from in the past: the candles of its coin and timeframe, the values of its indicator, where they begin to be right, and how many candles back a reading may be; than: the same of
    the other coin a figure beside it is of */
export interface Past { tf: string; bars: Bars; values: ReadonlyMap<string, Values>; from: number; n: number; than?: Past }
/** where an alarm would have rung in the candles of `b`, those of the alarm's own coin and timeframe: the close of each candle it became true at, `quiet` seconds apart at least. `of`: the past of each condition (all()). since: the
    first close it could be judged at; null: never. It is judged from where all it looks back over is there: of a rule that asks for something within 73 candles, the first three days had rings missing (claude-7, 2026-12-30: 3 for 7).
    `sure`: it begins only where the candle before is known not to have been true: of a strategy that trades, a signal that may be a candle late is none (ERRORS M2061) */
export function rings(a: Alarm, b: Bars, of: readonly Past[], from: number, quiet: number, given?: readonly Track[], sure = false): { at: number[]; since: number | null; now: boolean } {
  const s = TF_S[a.timeframe], count = b.t.length, list = all(a), tracks = given ?? list.map((c, k) => trackOf(c, of[k], b, s)), { at, known, opened } = judge(a, tracks), back = backs(a);
  let first = Math.max(1, from); while (first < count && list.some((c, k) => { const t = tracks[k], z = t.spot(first - back[k]) - deep(c); return z < of[k].from || t.than !== undefined && t.than.spot(z) < of[k].than!.from })) first++;
  let since: number | null = null, before = false, last = -Infinity; const out: number[] = [];
  for (let i = first; i < count; i++) { if (since === null) { if (!known(i)) continue; since = b.t[i] + s; const y = at(i - 1); before = y.met || sure && !y.known } const x = at(i), on = x.met, close = b.t[i] + s; if (on && !(opened ? opened(i - 1) !== false : before) && close - last >= quiet) { out.push(close); last = close } if (x.known) before = on; else if (sure) before = true }
  return { at: out, since, now: opened ? opened(count - 1) !== false : before };
}
export const priceOf = (b: Bars, output: string | null, k: number): number | null => { const v = (output === 'open' ? b.o : output === 'high' ? b.h : output === 'low' ? b.l : output === 'volume' ? b.v : b.c)[k]; return Number.isFinite(v) ? v : null };
/** `few`: only a few candles are asked about (a rule that is watched, setups.ts): a figure's place in its own past is then found when it is asked for. For a count of the past it is found for every candle at once, and held */
export function trackOf(c: Condition, q: Past, b: Bars, s: number, few = false): Track {
  const rawOf = (p: Past) => (indicator: string, output: string | null, k: number) => { if (indicator === PRICE) return priceOf(p.bars, output, k); const v = p.values.get(indicator)?.[output!]?.[k]; return typeof v === 'number' && Number.isFinite(v) ? v : null }, raw = rawOf(q);
  const same = q.than && matched(q.bars.t, q.than.bars.t), than = same && alongside(k => same[k] ?? -1, rawOf(q.than!));
  const it = c.indicator === PRICE ? null : itemOf(c.indicator)!, v = it && q.values.get(c.indicator)?.[c.output!];
  const own_ = asItStands(c) || !v ? null : comparedOf(it.outs.find(o => o.k === c.output)!.kind, v, q.bars.c), start = Math.max(0, q.from - 1), points = own_ && !few && pointsOf(own_, q.bars.t.length, start, q.n, windowOfIts(c));
  // the candle of the condition that had closed last at the close of candle i
  const own = q.bars === b, step = TF_S[q.tf], t = q.bars.t, idx = new Int32Array(own ? 0 : b.t.length); let j = -1; if (!own) for (let i = 0; i < b.t.length; i++) { while (j + 1 < t.length && t[j + 1] + step <= b.t[i] + s) j++; idx[i] = j }
  return { raw, than, point: k => !own_ || own_(k) === null ? null : points ? points[k] ?? null : k < start || k >= q.bars.t.length ? null : pointAt(own_, k, 1, windowOfIts(c)), spot: own ? i => i : i => i < 0 ? -1 : idx[i] };
}
/** another coin by the candles of this one */
export const alongside = (spot: (k: number) => number, raw: Track['raw']): Track => ({ spot, raw: (indicator, output, k) => { const j = spot(k); return j < 0 ? null : raw(indicator, output, j) }, point: () => null });
/** the place in `b` of each candle of `a` that opened at the same moment; -1: there is none */
function matched(a: readonly number[], b: readonly number[]): Int32Array { const out = new Int32Array(a.length).fill(-1); for (let i = 0, j = 0; i < a.length; i++) { while (j < b.length && b[j] < a[i]) j++; if (b[j] === a[i]) out[i] = j } return out }
