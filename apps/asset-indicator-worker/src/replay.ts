/* What the entry rules of the AI traders would have made on every candle EDGE has (the user 2026-12-30: each strategy has its statistics counted by EDGE beside those its AI counted). The rule is judged by the same
   function as live (alarm.ts `rings`): it goes in when all of it becomes true at a close, not while it stays so; stop, target and the longest time are laid as the engine lays them (apps/ai-gateway app/checks.py `laid`,
   engine/rules.py `through`). Where the 5-minute candles of the coin are there (some two months) a trade is followed on them as the engine follows it: in one candle after the close (the user 2026-12-30, "Ok": of one trade the count
   had the stop reached, and the trade itself, in five minutes later, had not); before that it goes in at the close itself, on the candles of the rule. Not in it: what an AI does with a trade meanwhile, and funding.
   Run as a process of its own (server.ts `askReplay`), so it holds up neither the sheets nor the alarms nor a trade: a question on stdin, the answer on stdout. */
import '@edge-lab';
import { pathToFileURL } from 'node:url';
import { all, alarmOf, placeOf, PRICE, priceOf, rings } from './alarm.ts';
import type { Alarm, Past } from './alarm.ts';
import { slice, STEP, TF_S, TIMEFRAMES, windowOf } from './bars.ts';
import type { Bars } from './bars.ts';
import { itemOf } from './catalog.ts';
import type { Item } from './catalog.ts';
import { compute } from './compute.ts';
import { loadConfig } from './config.ts';
import { AssetFiles } from './files.ts';
import type { Published } from './files.ts';
import { framesFor, pastInput, spanFrom } from './past.ts';
import { pastOf } from './room.ts';

export const MOST_RULES = 40, MOST_WAIT = 300;
/** what ended a trade: its target, its stop, or its longest time */
export type Why = 'target' | 'stop' | 'time';
export const ATR = 'atr'; const KINDS = ['stop', 'target'] as const;
type Kind = typeof KINDS[number];
interface Line { indicator: string; output: string | null; timeframe: string; gap: number }
export interface Rule { id: string; alarm: Alarm; up: 1 | -1; far: Record<Kind, number>; lines: Partial<Record<Kind | 'enter', Line>>; /** it goes in by an order: at its line, or at the close where it has none, and `away` ATR above it (below: negative), good for `within` candles of the rule */ enter?: { away: number; within: number }; /** no second trade on a coin while one is open */ alone: boolean; hours: number }
/** what the engine counts with: the cost of one side in percent, and the least Risk Reward a target at a line may leave */
export interface Terms { cost_pct: number; least_reward: number }
/** `from`: where the past of a coin and timeframe begins with its older files, "CRYPTO:BTC|1h": seconds */
/** the same entries with other stops (in ATR) and targets (in times the stop), to see which ways out would have paid (the user 2026-12-30: a table EDGE counts, so that an AI need not guess) */
export interface Grid { stops: number[]; times: number[] }
export interface Ask extends Terms { grid?: Grid; /** each trade with when it was over and what ended it (the statistics of the Setups table, EXEC UD1177) */ ends?: boolean; ticker: string; timeframe: string; rules: { id: string; entry: any; hours: number }[]; from: Record<string, number> }
/** trades: when each went in (seconds) and what it made after costs, in percent of the entry; since: the first close the rule could be judged at, null: never */
/** fine: from when on they are followed on 5-minute candles, null: none is */
/** signals: of a rule that goes in by an order, how often it came true, whether the price came to the order or not */
export type Told = { id: string; error: string } | { id: string; signals?: number; since: number | null; until: number; fine: number | null; trades: [number, number][]; /** of each trade: what it made in R, after costs, with every stop of the grid and every target of it, and last as the rule has it; null: not over yet */ grid?: (number | null)[][]; /** of each trade: when it was over (seconds) and by what */ ends?: [number, Why][] };

/** an entry rule as the engine keeps it, or the words of what is wrong with it */
export function ruleOf(x: Ask['rules'][number]): Rule | string {
  const e = x.entry ?? {}, alarm = alarmOf({ id: x.id, tickers: e.coins ?? null, timeframe: e.timeframe, match: e.match ?? 'all', conditions: e.conditions, ...(e.setup ? { setup: e.setup } : {}) }); if (typeof alarm === 'string') return alarm;
  if (e.side !== 'long' && e.side !== 'short') return `side is long or short, not ${e.side}.`; const far = { stop: e.stop_atr, target: e.target_atr }, lines: Rule['lines'] = {};
  if (!KINDS.every(k => far[k] > 0) || !(x.hours > 0)) return 'stop_atr, target_atr and hours are numbers above 0.';
  for (const k of KINDS) { const l = e[`${k}_at`]; if (!l) continue; const tf = l.timeframe ?? e.timeframe; if (!(tf in TF_S) || l.indicator !== PRICE && !itemOf(l.indicator)?.outs.some(o => o.k === l.output)) return `the line of the ${k} is not in the catalog.`; lines[k] = { indicator: l.indicator, output: l.output ?? null, timeframe: tf, gap: l.gap_atr ?? 0 } }
  const w = e.enter ?? null; if (w !== null) {
    const l = w.line ?? null, away = w.away_atr ?? 0; if (!Number.isFinite(away) || !Number.isInteger(w.within) || w.within < 1 || w.within > MOST_WAIT || !l && !away) return `an order stands at a line or away_atr from the close, for 1 to ${MOST_WAIT} candles.`;
    if (l) { const tf = l.timeframe ?? e.timeframe; if (!(tf in TF_S) || !itemOf(l.indicator)?.outs.some(o => o.k === l.output)) return 'the line of the order is not in the catalog.'; lines.enter = { indicator: l.indicator, output: l.output ?? null, timeframe: tf, gap: 0 } }
  }
  return { id: x.id, alarm, up: e.side === 'long' ? 1 : -1, far, lines, alone: !!e.one_at_a_time, hours: x.hours, ...(w ? { enter: { away: w.away_atr ?? 0, within: w.within } } : {}) };
}
/** where the stop and the target go: [distance, whether it is that of a line] of each, null: a target at its line stands too near */
export function laid(r: Rule, price: number, atr: number, at: Partial<Record<Kind, number | null>>, t: Terms): Record<Kind, [number, boolean]> | null {
  const cost = price * 2 * t.cost_pct / 100, wide = Math.max(1, cost / (atr * r.far.stop)), out: Record<Kind, [number, boolean]> = { stop: [atr * r.far.stop * wide, false], target: [atr * r.far.target * wide, false] };
  for (const [k, way] of [['stop', -r.up], ['target', r.up]] as const) {
    const line = at[k], away = line ? way * (line - price) : 0, gap = atr * (r.lines[k]?.gap ?? 0), there = k === 'stop' ? Math.max(cost, away + gap) : away - gap; if (!(away > 0 && there < out[k][0])) continue;
    if (k === 'target' && Math.round(100 * there / out.stop[0]) / 100 < t.least_reward) return null; out[k] = [there, true];
  }
  return out;
}
/** an order as the engine keeps it (apps/ai-gateway engine/rules.py `touched`): `before`: the price it was given at, so whether it is met from below or from above; until: when it is taken back (seconds) */
export interface Order { price: number; before: number; until: number }
/** [the candle an order goes in at, from candle a on, and the price]; 'over': its time passed first; 'waits': the candles end before either */
function met(b: Bars, a: number, q: Order): [number, number] | 'over' | 'waits' {
  const up = q.price >= q.before ? 1 : -1; for (let k = a; k < b.t.length; k++) { if (b.t[k] >= q.until) return 'over'; if (up * (b.o[k] - q.price) >= 0) return [k, b.o[k]]; if (up * ((up > 0 ? b.h[k] : b.l[k]) - q.price) >= 0) return [k, q.price] } return 'waits';
}
/** the candle an order went in at, somewhere between its open and its close (engine/rules.py `through_after`): for the trade counts only what is certain to have come after, against it also what may have */
function inside(b: Bars, k: number, up: 1 | -1, stop: number, goal: number, rising: boolean): number | null {
  const worst = up > 0 ? b.l[k] : b.h[k], best = up > 0 ? b.h[k] : b.l[k]; if (up * (worst - stop) <= 0 && (up * (b.o[k] - stop) > 0 || up * (b.c[k] - stop) <= 0)) return stop; return up * ((up > 0 === rising ? best : b.c[k]) - goal) >= 0 ? goal : null;
}
/** a trade on 5-minute candles as the engine has it (apps/ai-gateway engine/desk.py `follow`, `step`): in at the first that opens 5 minutes after the close or later, out at the stop, the target, or the open of the first after its time.
    `place`: where stop and target stand for an entry -> [what it made, when it was over], null and never over where its end is not in them, null and over at once where it never went in; null alone: they do not hold its entry, or nobody traded the coin for a whole candle of the rule */
function followed(f: Bars, up: 1 | -1, close: number, s: number, hours: number, cost: number, place: (p: number) => [number, number], order: Order | null): [number | null, number, Why?] | null {
  let a = 0, z = f.t.length; const from = close + STEP; while (a < z) { const m = (a + z) >> 1; if (f.t[m] < from) a = m + 1; else z = m } if (!f.t.length || close < f.t[0] || a === f.t.length || f.t[a] >= close + Math.max(s, 2 * STEP)) return null;
  const at = order ? met(f, a, order) : [a, f.o[a]] as [number, number]; if (typeof at === 'string') return [null, at === 'over' ? -Infinity : Infinity]; a = at[0];
  const p = at[1], [stop, goal] = place(p), over = f.t[a] + hours * 3600, made = (x: number) => 100 * (up * (x - p) - cost / 100 * (x + p)) / p; if (up * (p - stop) <= 0 || up * (goal - p) <= 0) return [null, -Infinity];
  for (let j = a; j < f.t.length; j++) {
    const o = f.o[j], worst = up > 0 ? f.l[j] : f.h[j], best = up > 0 ? f.h[j] : f.l[j], late = f.t[j] >= over;
    const x = j === a && p !== o ? inside(f, j, up, stop, goal, order!.price >= order!.before) : j > a && (late || up * (o - stop) <= 0 || up * (o - goal) >= 0) ? o : up * (worst - stop) <= 0 ? stop : up * (best - goal) >= 0 ? goal : null; if (x !== null) return [made(x), late ? f.t[j] : f.t[j] + STEP, late ? 'time' : up * (x - goal) >= 0 ? 'target' : 'stop'];
  }
  return [null, Infinity];
}
/** the trades of a rule that became true at the closes `at`: in at the next open, out at the stop, the target or when its time is over; the stop first where one candle reached both. One the candles do not follow to its end is
    left out. `line`: where a line of its stop or target stands at the close of candle i; `fine`: the 5-minute candles of the coin, by which those they hold are followed */
export const trades = (...x: Parameters<typeof walked>): [number, number][] => walked(...x).trades;
/** the same, and beside each what it would have made with the stops and targets of `grid` */
export function walked(r: Rule, b: Bars, at: readonly number[], atr: ArrayLike<number | null>, line: (k: Kind | 'enter', i: number) => number | null, t: Terms, fine: Bars | null = null, grid: Grid | null = null): { trades: [number, number][]; grid: (number | null)[][]; ends: [number, Why][] } {
  const s = TF_S[r.alarm.timeframe], opens = new Map(b.t.map((x, i) => [x, i])), hold = Math.max(1, Math.round(r.hours * 3600 / s)), out: [number, number][] = [], beside: (number | null)[][] = [], ends: [number, Why][] = [], up = r.up; let free = -Infinity;         // free: when the trade before is over
  /** the trade that goes in for the close `close`, the open of candle i -> [what it made in percent, when it was over, the same in R, what ended it]; null: its stop or its target is passed already */
  const end = (i: number, close: number, now: number, far: Record<Kind, [number, boolean]>, order: Order | null): [number | null, number, number | null, Why?] | null => {
    let risk = 0; const place = (p: number): [number, number] => { const stop = (far.stop[1] ? now : p) - up * far.stop[0]; risk = 100 * Math.abs(p - stop) / p + 2 * t.cost_pct; return [stop, (far.target[1] ? now : p) + up * far.target[0]] }, told = (made: number | null, over: number, why?: Why): [number | null, number, number | null, Why?] => [made, over, made === null ? null : made / risk, why];
    const got = fine && followed(fine, up, close, s, r.hours, t.cost_pct, place, order); if (got) return told(...got);
    const at = order ? met(b, i, order) : [i, b.o[i]] as [number, number]; if (typeof at === 'string') return told(null, at === 'over' ? -Infinity : Infinity); const [a, p] = at, [stop, goal] = place(p); if (up * (p - stop) <= 0 || up * (goal - p) <= 0) return null;
    let x: number | null = null, j = a, late = false;
    for (const last = a + hold; j < Math.min(last, b.t.length) && x === null; j++) {
      const o = b.o[j], worst = up > 0 ? b.l[j] : b.h[j], best = up > 0 ? b.h[j] : b.l[j];
      x = j === a && p !== o ? inside(b, j, up, stop, goal, order!.price >= order!.before) : j > a && (up * (o - stop) <= 0 || up * (o - goal) >= 0) ? o : up * (worst - stop) <= 0 ? stop : up * (best - goal) >= 0 ? goal : null; if (x === null && j === last - 1) { x = b.c[j]; late = true }
    }
    return x === null ? told(null, Infinity) : told(100 * (up * (x - p) - t.cost_pct / 100 * (x + p)) / p, b.t[j - 1] + s, late ? 'time' : up * (x - goal) >= 0 ? 'target' : 'stop');
  };
  for (const close of at) {
    const i = opens.get(close), a = i === undefined ? null : atr[i - 1]; if (i === undefined || !a || r.alone && close < free) continue;
    const base = r.lines.enter ? line('enter', i - 1) : b.c[i - 1]; if (base === null) continue; const now = r.enter ? base + r.enter.away * a : b.c[i - 1]; if (!(now > 0)) continue; const order: Order | null = r.enter ? { price: now, before: b.c[i - 1], until: close + r.enter.within * s } : null, far = laid(r, now, a, { stop: r.lines.stop && line('stop', i - 1), target: r.lines.target && line('target', i - 1) }, t); if (!far) continue;
    const got = end(i, close, now, far, order); if (!got) continue; free = Math.max(free, got[1]); if (got[0] === null) continue; out.push([close, got[0]]); ends.push([got[1], got[3]!]); if (!grid) continue;
    beside.push([...grid.stops.flatMap(stop => grid.times.map(n => end(i, close, now, laid({ ...r, far: { stop, target: stop * n }, lines: {} }, now, a, {}, t)!, order)?.[2] ?? null)), got[2]].map(v => v === null ? null : Math.round(1000 * v) / 1000));
  }
  return { trades: out, grid: beside, ends };
}
/** `read(ticker, timeframes, from)`: the publication of a coin, with its older files where `from` is a time */
export async function replay(q: Ask, read: (ticker: string, frames: readonly string[], from: number | null) => Promise<Published | null>): Promise<Told[]> {
  const rules = q.rules.map(x => ({ id: x.id, r: ruleOf(x) })), good = rules.flatMap(x => typeof x.r === 'string' ? [] : [x.r]), base = `${q.ticker}|${q.timeframe}`, need = new Map<string, Set<string>>([[base, new Set([ATR])]]);
  const put = (ticker: string, tf: string, key: string) => { const k = `${ticker}|${tf}`; if (!need.has(k)) need.set(k, new Set()); if (key !== PRICE) need.get(k)!.add(key) };
  for (const r of good) { for (const c of all(r.alarm)) { const p = placeOf(r.alarm, c, q.ticker); put(p.ticker, p.tf, c.indicator); if (c.than) put(c.than.ticker ?? p.ticker, p.tf, c.than.indicator) } for (const l of Object.values(r.lines)) put(q.ticker, l.timeframe, l.indicator) }
  const five = `${q.ticker}|5m`; if (!need.has(five)) need.set(five, new Set());
  const held = new Map<string, Past>(), wrong = new Map<string, string>();
  for (const [k, keys] of need) {
    const [ticker, tf] = k.split('|'), items = [...keys].map(x => itemOf(x)!) as Item[], from = q.from[k] ?? null;
    try {
      const p = await read(ticker, framesFor(tf, [...keys]), from); if (!p) throw new Error('nothing is published'); const bars = p.bars[tf], input = pastInput(p, tf, items); if (!input.contract && items.some(x => x.source === 'contract')) throw new Error('its contract has no published past');
      const { values, failed } = compute(input, items); if (failed.length) throw new Error(failed.map(f => `${f.key}: ${f.error}`).join('; '));
      let first = bars.t.length - pastOf(p, tf); while (from !== null && first < bars.t.length && bars.t[first] < from) first++; held.set(k, { tf, bars, values, from: first, n: windowOf(tf) });
    } catch (e) { if (k === base) throw e; wrong.set(k, `${ticker} ${tf}: ${(e as Error).message}`) }              // another coin or timeframe that is away costs the rules that read it, not the others
  }
  // from the candle on that a past of them gives (past.ts), not from those its formulas settle in: a test that is handed that past follows the same trades on them
  const own = held.get(base)!, near = held.get(five), fine = near && near.from < near.bars.t.length ? slice(near.bars, near.from) : null, atr = own.values.get(ATR)!.atr, until = own.bars.t.at(-1)! + TF_S[q.timeframe];
  return rules.map(({ id, r }) => {
    if (typeof r === 'string') return { id, error: r };
    const lost = [...need.keys()].find(k => wrong.has(k) && (k === five || all(r.alarm).some(c => { const p = placeOf(r.alarm, c, q.ticker); return k === `${p.ticker}|${p.tf}` || k === `${c.than?.ticker}|${p.tf}` }) || Object.values(r.lines).some(l => k === `${q.ticker}|${l.timeframe}`))); if (lost) return { id, error: wrong.get(lost)! };
    const of = all(r.alarm).map(c => { const p = placeOf(r.alarm, c, q.ticker), past = held.get(`${p.ticker}|${p.tf}`)!; return c.than?.ticker ? { ...past, than: held.get(`${c.than.ticker}|${p.tf}`)! } : past }), got = rings(r.alarm, own.bars, of, own.from, 0);
    const done = walked(r, own.bars, got.at, atr, (k, i) => lineAt(r.lines[k]!, held.get(`${q.ticker}|${r.lines[k]!.timeframe}`)!, own.bars.t[i] + TF_S[q.timeframe]), q, fine, q.grid ?? null); return { id, ...(r.enter ? { signals: got.at.length } : {}), since: got.since, until, fine: fine?.t[0] ?? null, trades: done.trades, ...(q.grid ? { grid: done.grid } : {}), ...(q.ends ? { ends: done.ends } : {}) };
  });
}
/** a line at a close, from the candle of its timeframe that had closed last */
function lineAt(l: Line, p: Past, close: number): number | null { const s = TF_S[l.timeframe], t = p.bars.t; let a = 0, z = t.length; while (a < z) { const m = (a + z) >> 1; if (t[m] + s <= close) a = m + 1; else z = m } if (!a) return null; if (l.indicator === PRICE) return priceOf(p.bars, l.output, a - 1); const v = p.values.get(l.indicator)?.[l.output!]?.[a - 1]; return typeof v === 'number' && Number.isFinite(v) ? v : null }

/** the question of a request, or the words of what is wrong with it */
export function askOf(x: any): Omit<Ask, 'from'> | string {
  if (typeof x?.ticker !== 'string' || !TIMEFRAMES.includes(x.timeframe)) return `ticker is a coin and timeframe one of ${TIMEFRAMES.join(', ')}.`;
  if (![x.cost_pct, x.least_reward].every(v => Number.isFinite(v) && v >= 0)) return 'cost_pct and least_reward are numbers from 0.';
  const list = (v: unknown) => Array.isArray(v) && v.length > 0 && v.length <= 8 && v.every(n => Number.isFinite(n) && n > 0); if (x.grid !== undefined && !(list(x.grid?.stops) && list(x.grid.times))) return 'grid has stops and times, lists of up to 8 numbers above 0.';
  if (x.ends !== undefined && typeof x.ends !== 'boolean') return 'ends is true or false.';
  if (!Array.isArray(x.rules) || !x.rules.length || x.rules.length > MOST_RULES || x.rules.some((r: any) => typeof r?.id !== 'string' || r?.entry?.timeframe !== x.timeframe)) return `rules is a list of 1 to ${MOST_RULES}, each with an id and an entry rule of this timeframe.`;
  return { ticker: x.ticker, timeframe: x.timeframe, rules: x.rules, cost_pct: x.cost_pct, least_reward: x.least_reward, ...(x.grid ? { grid: { stops: x.grid.stops, times: x.grid.times } } : {}), ...(x.ends ? { ends: true } : {}) };
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    let s = ''; for await (const part of process.stdin) s += part; const cfg = loadConfig(), files = new AssetFiles({ url: cfg.terminalUrl, proxyKey: cfg.proxyKey, fileOrigin: cfg.fileOrigin });
    process.stdout.write(JSON.stringify(await replay(JSON.parse(s), (ticker, frames, from) => files.read(ticker, '', frames, from === null ? undefined : spanFrom(from)))));
  } catch (e) { process.stderr.write((e as Error).message); process.exitCode = 1 }
}
