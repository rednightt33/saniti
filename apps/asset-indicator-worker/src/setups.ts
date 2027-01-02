/* The strategies of the AI traders the owner put on the Setups table (EXEC-STRATEGY-ENGINE UD1120, the user 2026-12-31: "Ok"): how near each is on each of its coins, its signals, where the prices end its paper trades, and the chart of
   it. edge-bff (app/strategy.py) asks every few seconds with the rules it keeps, as it asks the strategy-worker for its own setups, and the answers have one shape. Nothing is stored here.

   A rule is judged by alarm.ts, as live for an AI trader and as in the count of its past (replay.ts): a signal is the close at which all of it becomes true. A paper trade goes in and out as in that count: at the open of the first 5-minute
   candle 5 minutes after the close, out at the stop or the target where a candle reaches it (the stop first where one candle reaches both), or at the open of the first candle after its time. The figures the owner chose it by are of
   those trades (tests/setups.test.ts holds the two together).

   What a row shows between two closes is how it would stand if the candle that runs now closed at this price: the prices of that candle are the coin's 5 minutes so far, every indicator stands where it closed last. */
import { all, either, judge, KNOWS, ofContract, others, placeOf, PRICE, priceOf, rings, steps, trackOf, windowOfIts } from './alarm.ts';
import type { Alarm, Condition, Past, Setup, Track } from './alarm.ts';
import { STEP, TF_S, windowOf } from './bars.ts';
import type { Bars } from './bars.ts';
import { itemOf } from './catalog.ts';
import type { Item } from './catalog.ts';
import { place, pointAt } from './relative.ts';
import { ATR, laid, ruleOf } from './replay.ts';
import type { Rule, Terms } from './replay.ts';
import { contractHole, contractRead } from './room.ts';
import { looksAt } from './compute.ts';
import type { Frame, Room } from './room.ts';
import { figures, FLAG_OF, flagEdge, LINE_OF, named, out, sentence, span } from './setup-words.ts';

type Nn = number | null;
/** one strategy as edge-bff keeps it: the entry rule of one version, the longest time a trade is held, and the coins it is watched on */
export interface AskRule { id: string; version: number; name: string; coins: string[]; entry: any; hours: number }
/** a running paper trade: `held` once it went in */
export interface AskTrade { id: string; ticker: string; setup: string; signal_t: number; atr: number; extreme: number; held: { side: 'long' | 'short'; entry_t: number; stop: number; target: number; until: number } | null }
export interface CondRow { n: number; name: string; rule: string; met: boolean; turn: boolean; near: number; now: string; needs: string; val: string; short: string; at: Nn; ind: string; ind_s?: string; ind_a: string; ind_f?: string; ev: string; tf: string; holds: boolean; active?: true; /** with others of the same words: all of them together on one earlier candle */ grp?: string; /** which step before the signal's own it is of, 1 the last of them: two steps may have the same words */ step?: number; /** a trigger that stood at the candle before already: it has to begin anew before the rule signals */ passed?: true; /** a marked trigger of a rule without a setup: the signal is the candle on which these begin to hold together */ begins?: true; /** of a step's condition: it may have held on any of so many candles */ span?: number }
export interface Mark { n: number; t: number; pane: Nn; v: number; below?: boolean }
export interface Facts { from: Nn; to: Nn; marks: Mark[]; segs: { n: number; a: number; b: number; v: number }[]; met: { name: string; t: number }[]; active?: string[] }
/** what the count of a past takes: 0.1% a side and no target nearer than it was tested with (apps/ai-gateway) */
export const TERMS: Terms = { cost_pct: .1, least_reward: 0 };
/** the rows of the table, one a coin of each strategy: what they hold comes out of the heap every coin of the worker shares (README.md "What it costs"; edge-bff refuses to add more, app/strategy_added.py) */
export const MOST_ROWS = 60, SCORE_EVERY = 900, SCORE_SPAN = 86400;
/** a question that cannot be answered as it stands */
export class Wrong extends Error {}
/** the others are answered between two rows: a rule on a coin takes some 50 ms when a candle closed */
const turn = () => new Promise(ok => setImmediate(ok));
/** where a stop ends a trade: at its price, on whatever candle reaches it. The strategy-worker's wait for a candle of a timeframe to close */
export const AT_TOUCH = 'touch';

/** a condition of the rule: its place in alarm.ts all(), the step it is of (0: the rule itself, 1: what comes before it, ...), its number on the page, and whether it is a trigger or must hold at the signal */
interface Spot { q: number; c: Condition; /** as the rule writes it, where `c` is the figure it is of: its words are of this one */ said?: Condition; d: number; n: number; active: boolean }
/** one rule on one coin, as it stands on the candles there are */
interface Read { ask: AskRule; coin: string; rule: Rule; a: Alarm; spots: Spot[]; b: Bars; five: Bars; pasts: Past[]; tracks: Track[]; atr: ArrayLike<Nn>; s: number; decimals: number; signals: number[]; /** the score every 15 minutes, kept while the candles are the same */ scores: Map<number, number>; gaps: Map<string, { from: number; of: Float64Array }> }
/** the rule at a moment: candle `p` of it, the running one (as if it closed at `price`) or the last closed; the judge of each step on it */
interface Moment { p: number; T: number; price: number; judges: ReturnType<typeof judge>[]; closed: boolean }

const crosses = (c: Condition) => c.op.startsWith('crosses'), upward = (c: Condition) => c.op === 'above' || c.op === 'crosses_above', ownOf = (a: Alarm, c: Condition, coin: string) => { const p = placeOf(a, c, coin); return p.ticker === coin && p.tf === a.timeframe };
export const decimalsOf = (p: number): number => p >= 1000 ? 2 : p >= 1 ? 3 : Math.min(10, 3 - Math.floor(Math.log10(p)));
/** the last place at which `t[i] + s <= T`; -1: none */
function closedBy(t: readonly number[], s: number, T: number): number { let a = 0, z = t.length; while (a < z) { const m = (a + z) >> 1; if (t[m] + s <= T) a = m + 1; else z = m } return a - 1 }

/** the conditions in the order the page shows them: what comes first, then the triggers of the rule itself, then what must hold at the signal. Without a setup all of them hold together at the signal, so all are of that kind */
export function spotsOf(a: Alarm): Spot[] {
  const S = steps(a); let q = 0; const at = S.map((s, d) => s.conditions.map(c => { const x = { q, c, d }; q += either(c).length; return x })), own = at[0], trigger = (c: Condition) => S.length > 1 && (crosses(c) || !!c.than?.setup || !!c.trigger);
  // a rule whose own step has no crossing goes in at the first candle all of it holds: its conditions are then only of the kind that must hold
  return [...at.slice(1).reverse().flat().map(x => ({ ...x, active: false })), ...own.filter(x => trigger(x.c)).map(x => ({ ...x, active: false })), ...own.filter(x => !trigger(x.c)).map(x => ({ ...x, active: true }))].map((x, k) => ({ ...x, n: k + 1 }));
}
/** the conditions a flag of a price indicator stands for, as figures: "WT1 is oversold" is WT1 under its Oversold level. A flag says only yes or no; its figure says how near it is, and is what the chart draws (UD1170). None: the flag has no one figure, or is the
    moment of an event. Shown by it alone: a signal is the rule's own (Setups.read) */
function zonesOf(c: Condition): Condition[] | null {
  if (!c.output || c.compare !== 'value' || c.over || c.than || c.level === null || c.level <= 0 || c.level >= 1 || crosses(c)) return null; const on = upward(c), k = `${c.indicator}.${c.output}`, p = itemOf(c.indicator)?.params ?? {}, { or: _, ...own } = c;
  const side = (output: string, above: boolean, level: number, than?: Condition['than']): Condition => ({ ...own, output, op: above === on ? 'above' : 'below', level: than ? null : level, ...(than ? { than } : {}) }), z = /^alpha_smi_mtf\.(smi[123])_(ob|os|out)$/.exec(k);
  if (k === 'alpha_sma_band.above_upper') return [side('upper', true, 0)]; if (k === 'alpha_sma_band.below_lower') return [side('lower', false, 0)]; if (k === 'alpha_stochastic.in_ob') return [side('wt1', true, p.ob_level as number)]; if (k === 'alpha_stochastic.in_os') return [side('wt1', false, p.os_level as number)];
  if (k === 'alpha_volatile.outside_up') return [side('distance', true, 0, { indicator: c.indicator, output: 'upper_z' })]; if (k === 'alpha_volatile.outside_down') return [side('distance', false, 0, { indicator: c.indicator, output: 'lower_z' })]; if (!z) return null;
  // beyond either end: one of two, which "at 3 of the last 8 candles" and "not" cannot be said of
  const ob = side(z[1], true, p.ob_level as number), os = side(z[1], false, p.os_level as number); return z[2] === 'ob' ? [ob] : z[2] === 'os' ? [os] : on && !((c.times ?? 1) > 1) ? [ob, os] : null;
}
/** the alarm with every such flag as its figure: true at the same candles */
export function figured(a: Alarm): Alarm {
  let any = false; const one = (c: Condition): Condition => { const q = either(c).map(x => zonesOf(x) ?? (x === c ? [(({ or: _, ...own }) => own)(c)] : [x])); if (either(c).some(x => zonesOf(x))) any = true; else return c; const [first, ...or] = q.flat(); return or.length ? { ...first, or } : first };
  const step = (u: Setup): Setup => ({ ...u, conditions: u.conditions.map(one), ...(u.setup ? { setup: step(u.setup) } : {}) }), to: Alarm = { ...a, conditions: a.conditions.map(one), ...(a.setup ? { setup: step(a.setup) } : {}) }; return any ? to : a;
}
/** the rule from step d on, as an alarm of its own */
const from = (a: Alarm, d: number): Alarm => { const s = steps(a)[d] as Setup; return d ? { id: a.id, tickers: a.tickers, timeframe: a.timeframe, match: 'all', conditions: s.conditions, ...(s.setup ? { setup: s.setup } : {}) } : a };

/** the condition's track with the candle that runs now laid over it as candle `p`: its prices so far, and every indicator where it closed last */
function running(t: Track, c: Condition, own: boolean, p: number, bar: Record<'open' | 'high' | 'low' | 'close' | 'volume', number>, lastOther: number, fresh: boolean): Track {
  if (!own) return { ...t, spot: i => i === p ? lastOther : t.spot(i) };
  // an indicator of the contract closes up to a minute after the price: the candle before it stands until then, and no longer. What has not come five minutes after the close is missing (ERRORS M2062)
  const carried = (raw: Track['raw'], ind: string, k: string | null) => raw(ind, k, p - 1) ?? (fresh ? raw(ind, k, p - 2) : null), o = out(c);
  const raw: Track['raw'] = (ind, k, j) => j !== p ? t.raw(ind, k, j) : ind === PRICE ? bar[(k ?? 'close') as 'close'] : carried(t.raw, ind, k);
  return { spot: i => i, raw, point: j => { if (j !== p) return t.point(j); const last = t.point(p - 1) ?? (fresh ? t.point(p - 2) : null); if (!last || o?.kind !== 'line') return last; const y = carried(t.raw, c.indicator, c.output); return y ? { ...last, x: 100 * (bar.close / y - 1) } : last },
    ...(t.than ? { than: { ...t.than, raw: (ind: string, k: string | null, j: number) => j !== p ? t.than!.raw(ind, k, j) : t.than!.raw(ind, k, p - 1) } } : {}) };
}

/** what is read of each coin and timeframe (`coin|timeframe`): its indicators, and of each the outputs */
type Wanted = Map<string, Map<string, Set<string>>>;
function want(to: Wanted, id: string, key: string, ...outs: (string | null | undefined)[]): void { let of = to.get(id); if (!of) to.set(id, of = new Map()); if (key === PRICE) return; let o = of.get(key); if (!o) of.set(key, o = new Set()); for (const k of outs) if (k) o.add(k) }
/** all a rule reads on a coin: what its conditions compare, the figure a flag is of, the line a distance is from, and its ATR */
function readsOf(a: Alarm, coin: string, to: Wanted = new Map()): Wanted {
  want(to, `${coin}|${a.timeframe}`, ATR, 'atr');
  for (const c of all(a)) { const p = placeOf(a, c, coin), o = `${c.indicator}.${c.output}`; want(to, `${p.ticker}|${p.tf}`, c.indicator, c.output, FLAG_OF[o]?.[0], LINE_OF[o]); if (c.than) want(to, `${c.than.ticker ?? p.ticker}|${p.tf}`, c.than.indicator, c.than.output) }
  return to;
}

interface Answer { /** the fields of a condition this version judges */ fields: readonly string[]; tickers: unknown[]; rows: unknown[]; signals: unknown[]; trades: unknown[]; errors: Record<string, string>; /** every coin there is, for the window that adds a strategy */ coins: string[] }
/** of two moments the one before; none is before every other */
/** how long after a close a row says that it waits for another coin's candle: until then a signal may still be bought (apps/edge-bff/app/strategy.py LATE_SECONDS) */
const GIVES_UP = 600;
const older = (a: Nn, b: Nn): Nn => a === null || b === null ? null : Math.min(a, b);
/** its rule, or why it cannot be followed: one that is broken costs no other row (ERRORS M1914) */
const ruled = (ask: AskRule): ReturnType<typeof ruleOf> => { try { return ruleOf({ id: ask.id, entry: { ...ask.entry, coins: null }, hours: ask.hours }) } catch (e) { return `It cannot be read: ${(e as Error).message}` } };
export class Setups {
  private readonly room: Room; private readonly reads = new Map<string, { sides: (object | null)[]; /** its signals are read from here on */ back: number; read: Read }>();
  private readonly pasts = new Map<string, { sides: readonly [object, object | null]; of: Map<string, Set<string>>; past: Past }>();
  /** what the whole table reads: a coin and timeframe is computed once for all of its rules */
  private wanted: Wanted = new Map(); private last: Promise<unknown> = Promise.resolve();
  private readonly clock: () => number;
  constructor(room: Room, clock = () => Date.now() / 1000) { this.room = room; this.clock = clock }

  /** every candle held of a coin and timeframe with the values the table reads of it, computed anew when one of them closed or another output is asked for */
  private past(id: string, reads: Map<string, Set<string>>): Past | null {
    const [ticker, tf] = id.split('|'), sides = this.room.sides(ticker, tf), had = this.pasts.get(id); if (!sides) return null;
    if (had && had.sides[0] === sides[0] && had.sides[1] === sides[1] && [...reads].every(([k, outs]) => { const o = had.of.get(k); return o && [...outs].every(x => o.has(x)) })) return had.past;
    const one: Wanted = new Map([[id, new Map()]]); for (const q of [this.wanted.get(id), reads]) for (const [k, outs] of q ?? []) want(one, id, k, ...outs);
    const of = one.get(id)!, past = this.room.pastFor(ticker, tf, [...of.keys()].map(k => itemOf(k)!) as Item[], of); if (!past) return null; this.pasts.set(id, { sides, of, past }); return past;
  }
  /** the rule on the coin, or the words of why it cannot be read. `back`: signals are read from this moment on */
  read(ask: AskRule, coin: string, back: number): Read | string {
    const rule = ruled(ask); if (typeof rule === 'string') return rule; if (rule.enter || rule.lines.stop || rule.lines.target) return 'It goes in by a waiting order, or its stop or target follows a line: Setups cannot follow that yet.';
    const raw = rule.alarm, a = figured(raw), need = readsOf(raw, coin, readsOf(a, coin));
    const five = this.room.coins.get(coin)?.frames.get('5m'); if (!five?.bars.t.length) return `${coin.split(':').pop()} is not read right now.`;
    const sides = [...need].flatMap(([k]) => { const [t, tf] = k.split('|'); return this.room.sides(t, tf) ?? [null, null] }), id = `${ask.id}|${ask.version}|${coin}`, had = this.reads.get(id);
    if (had && had.back <= back && had.sides.length === sides.length && had.sides.every((x, i) => x === sides[i])) { had.read.ask = ask; had.read.five = five.bars; return had.read }
    const held = new Map<string, Past>(); for (const [k, outs] of need) { const [t, tf] = k.split('|'), p = this.past(k, outs); if (!p) return `${t.split(':').pop()} has no ${tf} candles right now.`; held.set(k, p) }
    const own = held.get(`${coin}|${a.timeframe}`)!, b = own.bars, s = TF_S[a.timeframe], pastsOf = (q: Alarm): Past[] => all(q).map(c => { const p = placeOf(q, c, coin), past = held.get(`${p.ticker}|${p.tf}`)!; return c.than?.ticker ? { ...past, than: held.get(`${c.than.ticker}|${p.tf}`)! } : past }), pasts = pastsOf(a);
    const tracks = all(a).map((c, k) => trackOf(c, pasts[k], b, s, true)), first = Math.max(own.from, closedBy(b.t, s, back) - 2), T = b.t.at(-1)! + s;
    // another coin, or a longer timeframe, whose candle had closed by then and is not here: no close is judged on the candle before it (ERRORS M1909), however long it takes (M2060), and a row that waits for one says so
    const lacks = (t: number) => [...held].find(([, p]) => { const w = TF_S[p.tf]; return p.bars.t.at(-1)! + w < Math.floor(t / w) * w }), behind = lacks(T), waits = !!behind;
    if (behind) { const [k, p] = behind, w = TF_S[p.tf], due = Math.floor(T / w) * w; if (Math.max(...[...this.room.coins.values()].map(c => c.readAt)) >= (due + GIVES_UP) * 1000) return `${k.split('|')[0].split(':').pop()} has no ${p.tf} candle of ${new Date(due * 1000).toISOString().slice(0, 16).replace('T', ' ')} UTC yet, and without it the rule cannot be judged.` }
    const signals = (a === raw ? rings(a, b, pasts, first, 0, tracks, true) : rings(raw, b, pastsOf(raw), first, 0, undefined, true)).at.filter(t => t > back && !lacks(t));
    const read: Read = { ask, coin, rule, a, spots: a === raw ? spotsOf(a) : (said => spotsOf(a).map((x, i) => ({ ...x, said: said[i].c })))(spotsOf(raw)), b, five: five.bars, pasts, tracks, atr: own.values.get(ATR)!.atr as ArrayLike<Nn>, s, decimals: decimalsOf(b.c[b.c.length - 1]), signals, scores: new Map([...(had?.read.scores ?? [])].filter(([t]) => t <= (had!.read.b.t.at(-1) ?? 0))), gaps: new Map() };
    if (waits) this.reads.delete(id); else this.reads.set(id, { sides, back, read }); return read;
  }

  /** the rule at the moment T: the candle that runs then, or with `closed` the one that had closed last. `price`: of that moment, else the close of the 5 minutes before it */
  private moment(r: Read, T: number, closed = false, price?: number): Moment {
    const n = closedBy(r.b.t, r.s, T), judgesOf = (tracks: Track[]) => { let q = 0; return steps(r.a).map((s, d) => { const mine = tracks.slice(q); q += s.conditions.flatMap(either).length; return judge(from(r.a, d), mine) }) };
    if (closed) return { p: n, T: r.b.t[n] + r.s, price: r.b.c[n], judges: judgesOf(r.tracks), closed };
    const p = n + 1, open = r.b.t[n] + r.s, f = r.five, z = closedBy(f.t, STEP, T); let a = z; while (a > 0 && f.t[a - 1] >= open) a--;
    const some = z >= 0 && f.t[z] >= open, last = price ?? (some ? f.c[z] : r.b.c[n]), bar = { open: some ? f.o[a] : last, high: Math.max(last, ...(some ? f.h.slice(a, z + 1) : [])), low: Math.min(last, ...(some ? f.l.slice(a, z + 1) : [])), close: last, volume: some ? f.v.slice(a, z + 1).reduce((x, y) => x + y, 0) : 0 };
    return { p, T, price: last, closed, judges: judgesOf(all(r.a).map((c, k) => { const own = ownOf(r.a, c, r.coin), q = r.pasts[k]; return running(r.tracks[k], c, own, p, bar, own ? p : closedBy(q.bars.t, TF_S[q.tf], T), T - open < STEP) })) };
  }

  /* ---- how near ---- */
  /** how far a condition was from being true at each of its own candles: 0 or less where it was. A condition beside the setup's candle is held against the same figure as many candles back */
  private gap(r: Read, j: ReturnType<typeof judge>, x: Spot, q: number, k: number, setup: number, known = k): number {
    const c = x.c, flag = FLAG_OF[`${c.indicator}.${c.output}`]; if (flag && out(c)!.kind === 'flag') { const at = this.standing(r, x, known), edge = flagEdge(c.indicator); if (at === null) return Infinity; const g = flag[1] === 'high' ? 100 - edge - at : at - edge; return upward(c) ? g : -g }
    const [v, y] = j.said(q, k, setup); if (v === null || y === null) return Infinity; const g = upward(c) ? y - v : v - y; return c.indicator === PRICE && c.compare === 'value' && !c.over?.how.startsWith('change') && c.over?.how !== 'place' && v ? 100 * g / Math.abs(v) : g;
  }
  /** of a flag of the contract: where the figure it is of stands in its own past, 0 the lowest to 100 the highest */
  private standing(r: Read, x: Spot, k: number): Nn {
    const f = FLAG_OF[`${x.c.indicator}.${x.c.output}`]; if (!f) return null; const past = r.pasts[x.q], v = past.values.get(x.c.indicator)?.[f[0]]; if (!v) return null; let i = Math.min(k, past.bars.t.length - 1); while (i > 0 && i > k - 3 && !Number.isFinite(v[i] as number)) i--;
    const p = pointAt(q => { const y = v[q]; return typeof y === 'number' && Number.isFinite(y) ? y : null }, i, 1, windowOfIts(x.c)); return p && place(p);
  }
  /** the candle of the condition's own timeframe that candle `p` of the rule reads */
  private spot(r: Read, m: Moment, x: Spot): number { return ownOf(r.a, x.c, r.coin) ? m.p : m.closed ? r.tracks[x.q].spot(m.p) : closedBy(r.pasts[x.q].bars.t, TF_S[r.pasts[x.q].tf], m.T) }
  /** the last candle of the condition's own that had closed at the moment: of one that still ran nothing is known but its prices so far, also when the moment is past and the candle is there whole (ERRORS M1874) */
  private known(r: Read, m: Moment, x: Spot): number { return this.spot(r, m, x) - (!m.closed && ownOf(r.a, x.c, r.coin) ? 1 : 0) }
  /** 1: it holds. Else the share of its last 30 days on which it was farther than now; of a crossing that is over already, half of how near it is to going back, for it has two steps to go */
  private near(r: Read, m: Moment, x: Spot, met: boolean, setup: number): number {
    if (met) return 1; const base = steps(r.a).slice(0, x.d).reduce((n, s) => n + s.conditions.flatMap(either).length, 0), j = m.judges[x.d], q = x.q - base, k = this.spot(r, m, x), known = this.known(r, m, x), one = this.gap(r, j, x, q, k, setup, known), lag = x.c.than?.setup ? m.p - setup : 0;
    if (!Number.isFinite(one)) return 0; const id = `${x.q}|${lag}`; let all_ = r.gaps.get(id), n = r.pasts[x.q].bars.t.length;
    if (!all_) { const own = judge(from(r.a, x.d), r.tracks.slice(base)), tf = r.pasts[x.q].tf, i0 = Math.max(1, n - windowOf(tf) - SCORE_SPAN / TF_S[tf] - 2 - lag); all_ = { from: i0, of: Float64Array.from({ length: Math.max(0, n - i0) }, (_, i) => this.gap(r, own, x, q, i0 + i, i0 + i - lag)) }; r.gaps.set(id, all_) }
    const last = Math.min(known, n - 1), W = windowOf(r.pasts[x.q].tf), over = one <= 0; let far = 0, seen = 0; for (let i = Math.max(all_.from, last - W + 1); i <= last; i++) { const g = all_.of[i - all_.from]; if (Number.isNaN(g)) continue; seen++; if (over ? g <= one : g > one) far++ }
    const share = seen ? far / seen : 0; return Math.min(.99, over ? crosses(x.c) ? .5 * (1 - share) : .99 : share);
  }

  /* ---- a row ---- */
  /** which step's turn it is at the moment, and the candle that stood for the step before: `d` the step (0: the rule itself), `j` that candle, -1 where nothing comes before */
  private stage(r: Read, m: Moment): { d: number; j: number } {
    const S = steps(r.a); for (let d = 0; d < S.length - 1; d++) {
      const within = (S[d + 1] as Setup).within, at: number[] = []; for (let j = m.p - 1; j >= Math.max(0, m.p - within); j--) if (m.judges[d + 1].at(j).met) at.push(j); if (!at.length) continue;
      // several candles may stand for it: the one the rule's own trigger is nearest to
      const x = r.spots.find(x => x.d === d && x.c.than?.setup); if (!x || at.length < 2) return { d, j: at[0] }; const g = at.map(j => this.gap(r, m.judges[d], x, x.q - S.slice(0, d).reduce((n, s) => n + s.conditions.flatMap(either).length, 0), m.p, j)); return { d, j: at[g.indexOf(Math.min(...g))] };
    }
    return { d: S.length - 1, j: -1 };
  }
  /** a rule at a moment, as a row: its conditions with where they stand, the score, and the time the wait has left */
  private told(r: Read, m: Moment, /** the alternatives to tell, where a trade's own are asked for */ pick?: readonly number[]): { conditions: CondRow[]; /** which of a condition's alternatives its figures are of */ alts: number[]; /** how many candles before it each was true */ agos: number[]; score: number; left: Nn; stage: number; at: { d: number; j: number } } {
    const S = steps(r.a), at = this.stage(r, m), seen = m.judges.map(j => j.at(m.p)), base = S.map((_, d) => S.slice(0, d).reduce((n, s) => n + s.conditions.flatMap(either).length, 0)); let end = Infinity, windows = 0;
    // the candle that stood for each step that is over: step d + 1 at j, and what came before that one at a candle before j
    const stood: number[] = new Array(S.length).fill(-1); for (let d = at.d + 1, j = at.j; d < S.length; d++) { stood[d] = j; if (d + 1 < S.length) { let q = j - 1; while (q >= 0 && q >= j - (S[d + 1] as Setup).within && !m.judges[d + 1].at(q).met) q--; j = q } }
    if (at.j >= 0) end = r.b.t[at.j] + r.s * ((S[at.d + 1] as Setup).within + 1);
    // the triggers stood at the candle before already and stand now: what else comes true opens no signal, they have to begin anew
    const opened = m.judges[0].opened, passed = !m.closed && !!opened && opened(m.p - 1) !== false && opened(m.p) === true;
    const alts: number[] = [], agos: number[] = [], conditions = r.spots.map((x, i): CondRow => {
      const tf = x.c.timeframe ?? r.a.timeframe, w = named(x.said ?? x.c, r.coin), rule = sentence(x.said ?? x.c, tf, r.coin), before = x.d > at.d, k0 = S[x.d].conditions.indexOf(x.c), grp = x.d ? { grp: (S[x.d] as Setup).within > 1 ? S[x.d].conditions.length > 1 ? `On one candle, in the last ${(S[x.d] as Setup).within}` : `In the last ${(S[x.d] as Setup).within} candles` : 'On the candle before', step: x.d } : {}, o = { decimals: r.decimals, place: null as Nn, ago: 0 };
      const p = before ? stood[x.d] : m.p, one = before ? m.judges[x.d].at(p) : seen[x.d], holds = before || one.each[k0], late = passed && !!x.c.trigger, met = before || holds && !late && (x.d === 0 && (x.active || m.closed)), k = before ? r.tracks[x.q].spot(p) : this.spot(r, m, x), setup = x.d === at.d ? at.j : stood[x.d + 1] ?? -1;
      // where none of its alternatives holds, the nearest
      const nears = before || holds || !x.c.or ? [] : either(x.c).map((c, e) => this.near(r, m, { ...x, c, q: x.q + e }, false, setup)), alt = pick?.[i] ?? (nears.length ? nears.indexOf(Math.max(...nears)) : one.by[k0]), shownBy = either(x.c)[alt] ?? x.c, mine = ownOf(r.a, shownBy, r.coin), so = (before || holds) && (!pick || alt === one.by[k0]);
      // the candle that runs has no figure of its own yet and stands on the last one that closed: what held there held a candle ago (ERRORS M2054)
      const ago = so ? one.ago[k0] || (!m.closed && !before && mine && x.c.within && shownBy.indicator !== PRICE && (out(shownBy)?.kind !== 'line' || shownBy.over || shownBy.than) ? 1 : 0) : 0; agos.push(ago);
      const [v, y] = m.judges[x.d].said(x.q - base[x.d] + alt, k, setup), f = figures(shownBy, v, y, { ...o, met: so, place: out(shownBy)?.kind === 'flag' && (v !== null || before || m.closed) ? this.standing(r, { ...x, c: shownBy, q: x.q + alt }, before ? k : this.known(r, m, x)) : null, ago, price: mine ? before ? r.b.c[p] : m.price : null });
      if (x.active && x.c.within && holds && !m.closed) { windows++; end = Math.min(end, r.b.t[m.p - 1] + r.s * (1 + x.c.within - ago)) }
      alts.push(alt); const turn = !met && x.d === at.d, near = met ? 1 : Math.round(1000 * (late ? .5 : holds ? .99 : nears[alt] ?? this.near(r, m, x, false, setup))) / 1000;
      return { n: x.n, name: `${f.ev} ${tf}`, rule, met, turn: x.active ? !met : turn, near, now: !met && holds ? `${f.now} ✓` : f.now, needs: f.needs, val: f.val, short: met ? '✓' : f.now, at: before ? r.b.t[p] + r.s : null, ...w, ev: f.ev, tf, holds, ...(late ? { passed: true as const } : {}), ...(x.active ? { active: true as const } : {}), ...(x.active && x.c.trigger ? { begins: true as const } : {}), ...grp, ...(x.d && (x.c.within ?? 1) > 1 ? { span: x.c.within } : {}) };
    });
    const T = conditions.filter(c => !c.active), over = T.filter(c => c.met).length, first = r.spots.filter(x => !x.active && x.d === at.d), turnOf = conditions.filter((_, i) => first.includes(r.spots[i]) && !conditions[i].met);
    const done = conditions.every(c => c.met), score = done && m.closed ? 100 : Math.min(99, Math.round(100 * (over + turnOf.reduce((n, c) => n + c.near, 0) + conditions.filter(c => c.active).reduce((n, c) => n + c.near, 0)) / conditions.length));
    return { conditions, alts, agos, score, left: Number.isFinite(end) ? Math.max(0, end - m.T) : null, stage: T.length ? over : windows, at };
  }
  /** the newest 5 minutes that closed, and the price of this moment */
  private now(coin: string): { t: number; close: number; price: number } { const f = this.room.coins.get(coin)!.frames.get('5m')!, n = f.bars.t.length - 1; return { t: f.bars.t[n], close: f.bars.c[n], price: f.forming ?? f.bars.c[n] } }
  private planOf(r: Read, price: number, i: number) { const atr = r.atr[i]; if (!atr) return null; const far = laid(r.rule, price, atr, {}, TERMS); if (!far) return null; const u = r.rule.up; return { price, stop: price - u * far.stop[0], dist_pct: far.stop[0] / price * 100, target: price + u * far.target[0], emergency: null, too_far: false } }
  row(r: Read) {
    // the close of the newest 5 minutes, or of the rule's own candle where nobody traded the pair in its last minutes
    const now = this.now(r.coin), T = Math.max(now.t + STEP, r.b.t[r.b.t.length - 1] + r.s), signal = r.signals.at(-1) === T, m = this.moment(r, T, signal, signal ? undefined : now.price), x = this.told(r, m), scores: { t: number; v: number }[] = [];
    for (let t = Math.ceil((T - SCORE_SPAN) / SCORE_EVERY) * SCORE_EVERY; t < T; t += SCORE_EVERY) { let v = r.scores.get(t); if (v === undefined) { const rang = r.signals.includes(t); v = closedBy(r.b.t, r.s, t) < windowOf(r.a.timeframe) / 2 ? 0 : rang ? 100 : this.told(r, this.moment(r, t)).score; r.scores.set(t, v) } scores.push({ t, v }) }
    for (const t of r.scores.keys()) if (t < T - SCORE_SPAN) r.scores.delete(t); scores.push({ t: T, v: x.score });
    // a trigger that has passed gave its signal, or came while something else was missing (ERRORS M2024); and where all of it holds on the candle that runs, it signalled at a close before, or will at this one (ERRORS M2051)
    let given: boolean | null = null; if (!signal) { if (x.conditions.some(c => c.passed)) { let k = m.p - 1; while (k > 0 && m.judges[0].opened!(k - 1) !== false) k--; given = m.judges[0].at(k).met } else if (x.conditions.every(c => c.met)) given = m.judges[0].at(m.p - 1).met }
    return { ...(given === null ? {} : { given }), ticker: r.coin, setup: r.ask.id, name: r.ask.name, side: r.rule.up > 0 ? 'long' : 'short', order: r.spots.some(s => !s.active) ? 'sequence' : 'together', stage: x.stage, score: x.score, signal, left_s: signal ? null : x.left, conditions: x.conditions, scores, plan: this.planOf(r, m.price, signal ? m.p : m.p - 1), tf: r.a.timeframe, hours: r.rule.hours, contracts: this.contracts(r, T) };
  }
  /** {coin: the open of the newest 5 minutes with every figure of its contract the rule reads}: without them it gives no signal. Of conditions of which one is enough, the one whose figures are the newest; one that reads no contract needs none */
  private contracts(r: Read, T: number): Record<string, Nn> {
    const out: Record<string, Nn> = {}, old = (v: Record<string, Nn>) => Math.min(Infinity, ...Object.values(v).map(t => t ?? -Infinity));
    const list = all(r.a), of = (c: Condition) => {
      const v: Record<string, Nn> = {}, past = r.pasts[list.indexOf(c)], w = TF_S[past.tf], close = Math.floor(T / w) * w, add = (indicator: string, output: string | null, coin: string) => {
        if (!ofContract({ indicator })) return; const q = this.room.coins.get(coin), reads = looksAt(itemOf(indicator)!), y = (coin === (c.ticker ?? r.coin) ? past : past.than ?? past).values.get(indicator)?.[output!]?.[past.bars.t.lastIndexOf(close - w)];
        // the candle that closed last has no figure, for five minutes of it have none: it never came, whatever came after it, and this close was not judged (ERRORS M2062)
        const read = contractRead(q, reads), hole = T > close && !Number.isFinite(y as number) ? contractHole(q, reads, close - w, close) : null; v[coin] = hole === null ? read : older(read, hole - STEP);
      };
      add(c.indicator, c.output, c.ticker ?? r.coin); if (c.than) { const t = c.than.ticker ?? c.ticker ?? r.coin, had = v[t]; add(c.than.indicator, c.than.output, t); if (had !== undefined) v[t] = older(had, v[t]) } return v };
    for (const c of steps(r.a).flatMap(s => s.conditions)) for (const [coin, t] of Object.entries(either(c).map(of).reduce((a, b) => old(b) > old(a) ? b : a))) out[coin] = coin in out ? older(out[coin], t) : t; return out;
  }

  /* ---- signals and trades ---- */
  private signal(r: Read, close: number) {
    const i = closedBy(r.b.t, r.s, close), atr = r.atr[i], p = this.planOf(r, r.b.c[i], i); if (!atr || !p) return null; const m = this.moment(r, close, true), x = this.told(r, m);
    return { ticker: r.coin, setup: r.ask.id, version: r.ask.version, side: r.rule.up > 0 ? 'long' : 'short', t: close - STEP, close: r.b.c[i], /** the price the distance of the stop was taken at: `follow` reads it */ extreme: r.b.c[i], atr, dist_pct: Math.round(p.dist_pct * 1e4) / 1e4, too_far: false, facts: this.facts(r, m, x) };
  }
  /** what became of a paper trade: where it went in, and where the prices ended it */
  private follow(t: AskTrade, ask: AskRule | undefined): { id: string; by?: number; none?: true; entry?: object; end?: object; error?: string } {
    const frame = this.room.coins.get(t.ticker)?.frames.get('5m'), f = frame && mended(frame); if (!f?.t.length) return { id: t.id, error: 'its 5-minute candles are not there' }; let h = t.held, entry: object | undefined; const runs = frame!.next;
    if (!h) {
      const rule = ask && ruled(ask); if (!rule || typeof rule === 'string') return { id: t.id, error: 'its rule is not there' };
      const go = t.signal_t + 2 * STEP, by = goesInBy(t, TF_S[rule.alarm.timeframe]), i = closedBy(f.t, 1, go) + 1;        // the first candle that opens 5 minutes after the close or later: its open is known while it still runs (ERRORS M1928)
      const open = i < f.t.length ? { t: f.t[i], price: f.o[i] } : runs && runs.t >= go ? { t: runs.t, price: runs.o } : null; if (!open) return { id: t.id, by }; if (open.t >= by) return { id: t.id, by, none: true };
      const far = laid(rule, t.extreme, t.atr, {}, TERMS)!, stop = open.price - rule.up * far.stop[0], target = open.price + rule.up * far.target[0];
      h = { side: rule.up > 0 ? 'long' : 'short', entry_t: open.t, stop, target, until: open.t + rule.hours * 3600 }; entry = { t: open.t, price: open.price, stop, target, emergency: null, until: h.until, close_tf: AT_TOUCH, dist_pct: Math.abs(open.price - stop) / open.price * 100, too_far: false };
    }
    const told = { id: t.id, ...(entry ? { entry } : {}) }; if (h.entry_t < f.t[0]) return { ...told, error: 'the candle it went in at is not held any more' };
    // where a later publication has no candle for the one it went in at, the trade is followed on those after it (ERRORS M1907)
    for (let j = closedBy(f.t, 1, h.entry_t) + 1; j < f.t.length; j++) { const end = endedIn(h, { t: f.t[j], o: f.o[j], h: f.h[j], l: f.l[j] }, null); if (end) return { ...told, end } }
    const end = runs && runs.t > f.t.at(-1)! && runs.t >= h.entry_t ? endedIn(h, runs, this.clock()) : null; return end ? { ...told, end } : told;
  }

  /* ---- the answers ---- */
  private ticker(coin: string) {
    const c = this.room.coins.get(coin), i = c?.published?.instrument, f = c?.frames.get('5m'), n = (f?.bars.t.length ?? 0) - 1, price = n >= 0 ? f!.forming ?? f!.bars.c[n] : null;
    return { ticker: coin, symbol: i?.symbol ?? coin.split(':').pop(), name: i?.name ?? coin, pair: i?.pair ?? '', venue: i?.venue ?? '', /** none while no candle of it is held: two would write a coin under a cent as 0.00 */ decimals: price === null ? null : decimalsOf(f!.bars.c[n]), candle_t: n >= 0 ? f!.bars.t[n] : null, heard_t: n >= 0 ? Math.max(f!.bars.t[n], (c!.live?.through ?? 0) - STEP) : null, first_t: n >= 0 ? f!.bars.t[0] : null, price, forming: null, live: !!f && !f.gap && !c!.error, error: c ? c.error : 'it is not read' };
  }
  /** every row, the signals of the closes since `since`, and what became of the running trades */
  exchange(body: any): Promise<Answer> { const run = this.last.then(() => this.answer(body)); this.last = run.catch(() => {}); return run }       // one at a time: a caller that no longer waits asks again
  private async answer(body: any): Promise<Answer> {
    const rules = body?.rules as AskRule[], trades = (body?.trades ?? []) as AskTrade[], since = body?.since; if (!Array.isArray(rules) || !Array.isArray(trades) || !Number.isFinite(since) || rules.some(r => typeof r?.id !== 'string' || !Number.isInteger(r.version) || !Array.isArray(r.coins))) throw new Wrong('rules is a list, each with id, version, name, coins, entry and hours; trades is a list and since a time in seconds.');
    const many = rules.reduce((n, r) => n + r.coins.length, 0); if (many > MOST_ROWS) throw new Wrong(`The rules stand on ${many} coins together; the table holds at most ${MOST_ROWS} rows.`);
    const rows: unknown[] = [], signals: unknown[] = [], errors: Record<string, string> = {}, coins = new Set([...rules.flatMap(r => r.coins), ...trades.map(t => t.ticker)]), live = new Set<string>();
    this.wanted = new Map(); for (const ask of rules) { const r = ruled(ask); if (typeof r !== 'string') for (const coin of ask.coins) { readsOf(r.alarm, coin, this.wanted); readsOf(figured(r.alarm), coin, this.wanted) } }
    for (const ask of rules) for (const coin of ask.coins) { live.add(`${ask.id}|${ask.version}|${coin}`); try { const r = this.read(ask, coin, since); if (typeof r === 'string') { errors[`${coin}|${ask.id}`] = r; continue } rows.push(this.row(r)); for (const t of r.signals) if (t > since) { const s = this.signal(r, t); if (s) signals.push(s) } } catch (e) { errors[`${coin}|${ask.id}`] = `It could not be judged: ${(e as Error).message}` } await turn() }
    for (const k of this.reads.keys()) if (!live.has(k)) this.reads.delete(k); for (const k of this.pasts.keys()) if (!this.wanted.has(k)) this.pasts.delete(k);
    return { fields: KNOWS, tickers: [...coins].map(c => this.ticker(c)), rows, signals, trades: trades.map(t => { try { return this.follow(t, rules.find(r => r.id === t.setup)) } catch (e) { return { id: t.id, error: `It could not be followed: ${(e as Error).message}` } } }), errors, coins: [...this.room.coins.keys()] };
  }
  /** the 5-minute candles of a coin, up to the moment `to` */
  bars(ticker: string, to: Nn): unknown | null {
    const f = this.room.coins.get(ticker)?.frames.get('5m')?.bars; if (!f?.t.length) return null; const z = to === null ? f.t.length - 1 : closedBy(f.t, STEP, to); if (z < 0) return null; const skip: [number, number][] = []; for (let i = 1; i <= z; i++) { const m = (f.t[i] - f.t[i - 1]) / STEP - 1; if (m > 0) skip.push([i, m]) }
    const s = (v: number[]) => v.slice(0, z + 1); return { ticker, decimals: decimalsOf(f.c[z]), t0: f.t[0], step: STEP, n: z + 1, skip, o: s(f.o), h: s(f.h), l: s(f.l), c: s(f.c) };
  }
  /** where the conditions of a row stood, or of a signal */
  private facts(r: Read, m: Moment, x: ReturnType<Setups['told']>): Facts {
    const S = steps(r.a), called = (c: CondRow) => `${c.ind} ${c.tf}`, none: Facts = { from: null, to: null, marks: [], segs: [], met: [] }, A = r.spots.flatMap((s, i) => s.active ? [called(x.conditions[i])] : []), out_: Facts = { ...none, ...(m.closed && A.length ? { active: A } : {}) }; if (x.at.j < 0) return out_;
    const u = r.rule.up, five = r.five; out_.from = r.b.t[x.at.j] + r.s; out_.to = m.closed ? m.T : out_.from + r.s * (S[x.at.d + 1] as Setup).within;
    r.spots.forEach((z, i) => {
      const s: Spot = { ...z, c: either(z.c)[x.alts[i]] ?? z.c, q: z.q + x.alts[i] }, c = x.conditions[i]; if (s.active || !c.met) return; const j = s.d ? closedBy(r.b.t, r.s, c.at!) : m.p, open = r.b.t[j]; out_.met.push({ name: called(c), t: open + r.s });
      // a condition of "in the last 7 candles" is marked on the candle it held on, not on the one that made its step whole (ERRORS M2052)
      const mine = ownOf(r.a, s.c, r.coin), ago = x.agos[i], jj = mine ? Math.max(0, j - ago) : j, at = r.b.t[jj], k0 = r.tracks[s.q].spot(j) - ago;
      const pane = this.paned(s.c, r.coin); if (pane) { const v = m.judges[s.d].said(s.q - S.slice(0, s.d).reduce((n, q) => n + q.conditions.flatMap(either).length, 0), k0, j)[0], y = pane === 'flag' ? this.standing(r, s, k0) : v; if (y !== null) out_.marks.push({ n: s.n, t: mine || !ago ? at : r.pasts[s.q].bars.t[k0], pane: s.n, v: y }); return }
      // on the candles: under the lowest price of the candle, or over its highest, at the 5 minutes that made it
      const low = s.d ? !upward(s.c) : u > 0; let k = -1; for (let q = closedBy(five.t, 0, at); q >= 0 && q < five.t.length && five.t[q] < at + r.s; q++) if (five.t[q] >= at && (k < 0 || (low ? five.l[q] < five.l[k] : five.h[q] > five.h[k]))) k = q;
      out_.marks.push({ n: s.n, t: k < 0 ? at : five.t[k], pane: null, v: low ? r.b.l[jj] : r.b.h[jj], ...(low ? { below: true } : {}) });
      const t = s.c.than; if (s.d && t?.indicator === PRICE && t.over && (t.over.how === 'min' || t.over.how === 'max') && !t.ticker) { const v = priceBound(r.b, t.output, t.over, jj - (t.before ?? 0)); if (v) out_.segs.push({ n: s.n, a: r.b.t[v[0]], b: at + r.s, v: v[1] }) }
    });
    return out_;
  }
  /** whether a condition has a pane of its own under the candles; null: it is read on them */
  private paned(c: Condition, coin: string): 'figure' | 'flag' | null { const o = out(c); if (!o || o.kind === 'line' && !(c.ticker && c.ticker !== coin)) return null; if (LINE_OF[`${c.indicator}.${c.output}`] && (!c.ticker || c.ticker === coin)) return null; return o.kind === 'flag' && FLAG_OF[`${c.indicator}.${c.output}`] ? 'flag' : 'figure' }
  /** `signal`: of a trade, the close its signal came at: its panes are those of the alternatives that held then, for the marks stored with it stand on them (ERRORS M2053) */
  chart(ask: AskRule, coin: string, to: Nn, trade: boolean, signal: Nn = null): unknown | null {
    // from its last candle on, so that a chart asked for before the table is has the signal of that close too
    if (!this.room.coins.get(coin)?.frames.get('5m')?.bars.t.length) return null; const now = this.now(coin), r = this.read(ask, coin, now.t + STEP - 2 * (TF_S[ask.entry?.timeframe] ?? 0)); if (typeof r === 'string') return null; const newest = Math.max(now.t + STEP, r.b.t[r.b.t.length - 1] + r.s), T = to === null ? newest : Math.min(to, newest), rang = to === null && this.reads.get(`${ask.id}|${ask.version}|${coin}`)?.read.signals.at(-1) === T, m = this.moment(r, T, rang, rang || to !== null ? undefined : now.price), then = signal !== null && closedBy(r.b.t, r.s, signal) > 0 ? this.moment(r, signal, true) : null, x = this.told(r, m, then?.T === signal ? this.told(r, then).alts : undefined), start = r.five.t[0];
    const panes: unknown[] = [], lines: unknown[] = [], levels: { n: number; active?: true; v: number; word: string }[] = [], S = steps(r.a), dec = r.decimals, cut = (v: Nn, d: number): Nn => v === null || !Number.isFinite(v) ? null : Math.round(v * 10 ** d) / 10 ** d;
    r.spots.forEach((z, i) => {
      const s: Spot = { ...z, c: either(z.c)[x.alts[i]] ?? z.c, q: z.q + x.alts[i] }, title = x.alts[i] || z.said ? named(s.c, coin).ind : x.conditions[i].ind, c = x.conditions[i], q = r.pasts[s.q], w = TF_S[q.tf], t = q.bars.t, j0 = Math.max(0, closedBy(t, w, start)), j1 = closedBy(t, w, T), act = s.active ? { active: true as const } : {}, base = S.slice(0, s.d).reduce((n, z) => n + z.conditions.flatMap(either).length, 0), mine = !s.c.ticker || s.c.ticker === coin, line = out(s.c)?.kind === 'line' ? s.c.output! : LINE_OF[`${s.c.indicator}.${s.c.output}`];
      const own = judge(from(r.a, s.d), r.tracks.slice(base)), k = this.spot(r, m, s), setup = s.d === x.at.d ? x.at.j : -1, kind = this.paned(s.c, coin), bound = kind === 'flag' ? null : m.judges[s.d].said(s.q - base, k, setup)[1];
      if (line && mine) { const v = q.values.get(s.c.indicator)?.[line], name = LINE_OF[`${s.c.indicator}.${s.c.output}`] ? `SMA ${itemOf(s.c.indicator)!.params.sma_length ?? ''}`.trim() : title; if (v) { lines.push({ name: `${name} · ${q.tf}`, tf_s: w, t: t.slice(j0, j1 + 1), v: t.slice(j0, j1 + 1).map((_, a) => { const y = v[j0 + a]; return cut(typeof y === 'number' ? y : null, dec + 2) }) }); const y = v[j1]; if (s.d === 0 && !c.met && x.at.d === 0 && !s.active && typeof y === 'number') levels.push({ n: s.n, v: y, word: name }) } return }
      if (!kind) { if (trade || c.met || s.d !== x.at.d || s.d > 0 || bound === null || s.c.indicator !== PRICE || s.c.over) return; const o = s.c.than?.over; levels.push({ n: s.n, ...act, v: bound, word: o ? `${o.how === 'max' ? 'High' : o.how === 'min' ? 'Low' : 'Average'} of ${span(o.n, q.tf)}` : upward(s.c) ? 'Break above' : 'Break below' }); return }
      const above = upward(s.c), flag = FLAG_OF[`${s.c.indicator}.${s.c.output}`], v: Nn[] = [], met: [number, number][] = [], edge = flagEdge(s.c.indicator), at_ = placeOf(r.a, s.c, coin), rest = either(z.c).map((c, e): [Condition, number] => [c, z.q + e - base]).filter(([c]) => { const p = placeOf(r.a, c, coin); return c !== s.c && p.ticker === at_.ticker && p.tf === at_.tf });      // the strip is green where any of its alternatives holds
      for (let a = j0; a <= j1; a++) { let y: Nn, on: boolean; if (kind === 'flag') { y = this.standing(r, s, a); on = q.values.get(s.c.indicator)?.[s.c.output!]?.[a] === 1; if (!above) on = !on } else { const [n, b] = own.said(s.q - base, a, a); y = n; on = n !== null && b !== null && (above ? n > b : n < b) || rest.some(([c, e]) => { const [n, b] = own.said(e, a, a); return n !== null && b !== null && (upward(c) ? n > b : n < b) }) } v.push(cut(y, kind === 'flag' ? 1 : Math.abs(y ?? 1) >= 100 ? 1 : 6)); if (!on) continue; const e = met[met.length - 1]; if (e && e[1] === t[a]) e[1] += w; else met.push([t[a], t[a] + w]) }
      const big = Math.max(...v.map(y => Math.abs(y ?? 0))); panes.push({ n: s.n, ...act, ...(s.active ? { on: c.met } : {}), name: `${title} · ${q.tf}`, short: title, kind: 'line', tf_s: w, now: `${c.now.replace(' ✓', '')}, needs ${c.needs}`, decimals: kind === 'flag' || big >= 1000 ? 0 : big >= 10 ? 1 : big >= 1 ? 2 : 3, below: kind === 'flag' ? flag[1] === 'low' : !above, ref: kind === 'flag' ? flag[1] === 'low' ? edge : 100 - edge : bound, t: t.slice(j0, j1 + 1), v, band: null, hot: null, met });
    });
    return { ticker: coin, setup: ask.id, side: r.rule.up > 0 ? 'long' : 'short', candle_t: T - STEP, from_t: start, panes, lines, levels, facts: this.facts(r, m, x) };
  }
}
/** the lowest or highest of `n` candles up to candle k: [its candle, the price] */
function priceBound(b: Bars, output: string | null, o: { how: string; n: number }, k: number): [number, number] | null { let at = -1; for (let i = Math.max(0, k - o.n + 1); i <= k; i++) { const v = priceOf(b, output, i); if (v !== null && (at < 0 || (o.how === 'min' ? v < priceOf(b, output, at)! : v > priceOf(b, output, at)!))) at = i } return at < 0 ? null : [at, priceOf(b, output, at)!] }
/** the moment a trade has to be in by: the count of the past leaves out one whose coin nobody traded for a whole candle of its rule after the close (replay.ts `followed`) */
const goesInBy = (t: AskTrade, s: number): number => t.signal_t + STEP + Math.max(s, 2 * STEP);
/** the 5-minute candles of a coin with the live ones the publication lacks: a stop may have been touched in one (ERRORS M2057) */
const mended = ({ bars: b, lost }: Pick<Frame, 'bars'> & { lost?: Frame['lost'] }): Pick<Bars, 't' | 'o' | 'h' | 'l' | 'c'> => { if (!lost?.length) return b; const all_ = [...b.t.map((t, i) => ({ t, o: b.o[i], h: b.h[i], l: b.l[i], c: b.c[i] })), ...lost].sort((x, y) => x.t - y.t), of = (k: 't' | 'o' | 'h' | 'l' | 'c') => all_.map(x => x[k]); return { t: of('t'), o: of('o'), h: of('h'), l: of('l'), c: of('c') } };
/** how a candle of 5 minutes ends a trade, or null; the stop first where it reached both. `now`: the candle still runs. Then only what none of its later prices can change ends the trade: its open, or its stop. Its target waits for the close, for the
    same candle may reach the stop yet, and the trade would end otherwise than on the candles that are over (ERRORS M1918) */
function endedIn(h: { side: 'long' | 'short'; entry_t: number; stop: number; target: number; until: number }, k: { t: number; o: number; h: number; l: number }, now: number | null): { t: number; price: number; why: string } | null {
  const u = h.side === 'long' ? 1 : -1, over = now === null ? k.t + STEP : Math.floor(Math.min(k.t + STEP, Math.max(now, k.t))), late = k.t >= h.until;
  if (k.t > h.entry_t) { const at = late ? k.t : over; if (u * (k.o - h.stop) <= 0) return { t: at, price: k.o, why: 'stop' }; if (u * (k.o - h.target) >= 0) return { t: at, price: k.o, why: 'target' }; if (late) return { t: k.t, price: k.o, why: 'time' } }
  if (u * ((u > 0 ? k.l : k.h) - h.stop) <= 0) return { t: over, price: h.stop, why: 'stop' }; return now === null && u * ((u > 0 ? k.h : k.l) - h.target) >= 0 ? { t: over, price: h.target, why: 'target' } : null;
}
/** every coin a rule reads beside its own */
export const alsoReads = (ask: AskRule): string[] => { const r = ruled(ask); return typeof r === 'string' ? [] : others(r.alarm) };
