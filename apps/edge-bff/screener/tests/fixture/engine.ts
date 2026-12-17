/* FIXTURE ONLY: the worker's computation on the prototype's synthetic market (data.ts) and its broker rows (broker.ts),
   so the page can be seen and smoke-tested without the worker and meets what production computes (QA5 unit B item 4,
   the 20-question test B). Every number, cell and refusal is the screener core's own, called as the worker calls it
   (apps/screener-worker/src/run.ts normalize and runTask, preview.ts runPreview):
   - validate.ts validateDefinition: the worker's normalize, so its refusals (parameters, K1 broker depth, a flow
     indicator while the broker data loads, METRIC_UNAVAILABLE) are the fixture's too;
   - screen.ts runScreen: the universe (S0), the rank of operator 11 over the S0 survivors (the user's filtered
     universe, decision C), every pattern, transform, cross-section and flow indicator, the pruning of a non-exhaustive
     run;
   - screen.ts previewCells and condition.ts conditionSignal: a preview's cells, status, overlays and markers.
   The fixture adds the envelope (versions, data, timings) and the ScreenEnv over its own bars: one series cache and one
   Calc per ticker for every fixture market (all are built from the same seeded data; a hostile market differs in its
   names only). It is not the worker (no queue, budget, cost model or result cache) and is never part of the production
   bundle (tests/bundle). */
import type { Bars } from '../../../terminal/src/calc/indicators.ts';
import type { Cell, ConditionDef, Definition, EventTest, Grouping, PreviewResponse, RowRemark, RunOptions, RunResponse, UniverseRow, Versions } from '../../src/core/contract.ts';
import { PERF_PERIODS, PREVIEW_BARS, UNIVERSE_DEFAULTS } from '../../src/core/contract.ts';
import { METRICS_CATALOG } from '../../src/core/catalog.ts';
import { conditionSignal } from '../../src/core/condition.ts';
import { SeriesCache, series, tailLength, tickerCalc } from '../../src/core/metrics.ts';
import type { ResolvedIndicator, ResolvedSeries, TickerBars, TickerCalc } from '../../src/core/metrics.ts';
import { previewCells, runScreen } from '../../src/core/screen.ts';
import type { ScreenEnv, ScreenFrame } from '../../src/core/screen.ts';
import { asOf } from '../../../backtest/src/core/datafile.ts';
import { DAILY } from '../../../backtest/src/core/timekey.ts';
import { availabilityMap, validateDefinition } from '../../src/core/validate.ts';
import type { ValidateContext } from '../../src/core/validate.ts';
import type { FlowBindContext } from '../../src/core/flowmetrics.ts';
import { tickerFlow } from './broker.ts';
import type { StockListsBlock } from '../../src/core/contract.ts';
import { stockListsOf } from '../../../../screener-worker/src/stocklists.ts';
import type { StockListsRef } from '../../../../screener-worker/src/stocklists.ts';

export interface Tk {
  ticker: string; name: string; sector: string | null; industry: string | null;
  d: string[]; o: number[]; h: number[]; l: number[]; c: number[]; v: number[];
  remarks: RowRemark[]; breakAt: number | null;
}
export interface Market { tickers: Tk[]; byTicker: Map<string, Tk>; days: string[]; ihsg: number[]; evalDate: string }
/** What the fixture's publication holds besides the bars: its broker window (complete, or still loading), the
    groupings the validation checks sector and industry names against and (EXEC-SCREENER-STOCK-LISTS) the stock-lists
    file as the worker's refresh reads it (absent: as a publication without it); stockListsBlock gives its catalog block. */
export interface FixtureData { flow: FlowBindContext; groupings: readonly Grouping[]; lists?: StockListsRef;
  /** EXEC-MULTI-TIMEFRAME (the static preview of the page, 2026-12-10): the intraday timeframes whose synthetic bars
      the publication holds (frames below); absent: none, and a screen on one is refused as a publication without it */
  intraday?: readonly string[];
  /** EXEC-MCAP M5-4: the publication carries the mcap file (the worker's snapshot.ts OPTIONAL_FILES): each row's cap
      (fixtureCap), and the catalog's cap entry AVAILABLE; absent: a publication before it */
  mcap?: boolean }
/** The xsection index of the fixture's publication as availabilityMap reads it: the mcap file when it carries one. */
export const fixtureIndex = (fx: Pick<FixtureData, 'mcap'>): Record<string, { columns: string[] }> => fx.mcap ? { mcap:{ columns:['t', 'market_cap', 'free_float_pct'] } } : {};
/** FIXTURE ONLY: a stock's market cap, its last close times a share count drawn from its ticker (1 to 200 billion
    shares); every 9th listing has none (a stock without a share count at the source). */
export function fixtureCap(t: Tk, i: number): number | null {
  if (i % 9 === 8) return null;
  let h = 0; for (const ch of t.ticker) h = (h * 31 + ch.charCodeAt(0)) % 199;
  return t.c[t.c.length - 1] * (h + 1) * 1e9;
}
/** The universe rows of a market with the indices and groups of `fx.lists` (the worker's stocklists.ts stockListsOf,
    as its snapshot build runs it), and the catalog block it gives. */
export function universeRows(m: Market, fx: FixtureData): { rows: UniverseRow[]; block: StockListsBlock } {
  const rows = m.tickers.map((t, i) => fx.mcap ? { ...universeRow(m, t), cap:fixtureCap(t, i) } : universeRow(m, t));
  return { rows, block: stockListsOf(fx.lists, rows) };
}

/** the worker's limits the fixture's catalog states (tests/fixture/api.ts LIMITS) and its cap budget (the core tests') */
export const LIMITS = { max_conditions: 20, max_metric_filters: 8, within_max: 130 };
export const CAP_BUDGET_MS = 2000;

const isN = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const sma = (a: number[], n: number): (number | null)[] => a.map((_, i) => { if (i < n - 1) return null; let s = 0; for (let j = i - n + 1; j <= i; j++) s += a[j]; return s / n });

/* ---- the series path: the worker's (metrics.ts series over a SeriesCache and a Calc per ticker) -------------------- */
const SCTX = { versions:{ price_data:'f'.repeat(64), screener_engine:'e'.repeat(16) }, tailLength:tailLength(LIMITS.within_max), cache:new SeriesCache(1 << 30) };
const BARS = new Map<string, TickerBars>(), CALCS = new Map<string, TickerCalc>();
function barsOf(t: Tk): TickerBars {
  let b = BARS.get(t.ticker);
  if (!b) { b = { ticker:t.ticker, dates:t.d, bars:{ O:t.o, H:t.h, L:t.l, C:t.c, V:t.v, T:t.d }, flow:tickerFlow(t.ticker, t.d) }; BARS.set(t.ticker, b) }
  return b;
}
function calcOf(b: TickerBars): TickerCalc {
  let c = CALCS.get(b.ticker);
  if (!c) { c = tickerCalc(b); CALCS.set(b.ticker, c) }
  return c;
}
/** IHSG as the index series (vs_index, market_sessions_ago): the fixture's index level, no volume */
const indexOf = (m: Market): TickerBars => {
  const ih = m.ihsg.map(x => x * 7000);
  return { ticker:'IHSG', dates:m.days, bars:{ O:ih, H:ih, L:ih, C:ih, V:ih.map(() => null), T:m.days } as unknown as Bars };
};
/* ---- EXEC-MULTI-TIMEFRAME: intraday frames of the synthetic market (FixtureData.intraday) ----------------------------
   Each day of a stock is cut into the exchange's slots of the timeframe (session 1 09:00-12:00, session 2 13:30-16:00 on
   the WIB clock; 1h and 4h start on the hour as the data source's bars do), its path from the day's open to its close
   staying inside the day's high and low, its volume spread over the slots. The frame holds the newest
   FIXTURE_WINDOW_BARS bars of each stock (the publisher's window, UD176 A) and IHSG's bars from the index level, and is
   read as the worker reads its frame (run.ts screenEnv frame): its own series cache entries, the window start, session E. */
const slotsOf = (from: number, to: number, step: number) => { const out: string[] = []; for (let t = from; t < to; t += step) out.push(`${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`); return out };
export const FIXTURE_SLOTS: Record<string, string[]> = {
  '5m':[...slotsOf(540, 720, 5), ...slotsOf(810, 960, 5)], '15m':[...slotsOf(540, 720, 15), ...slotsOf(810, 960, 15)],
  '1h':['09:00', '10:00', '11:00', '13:00', '14:00', '15:00'], '4h':['09:00', '13:00'],
};
export const FIXTURE_WINDOW_BARS = 1500;
/** the bars per year of a fixture timeframe (its slots times 250 sessions), as the publisher states them */
export const fixtureBarsPerYear = (tf: string): number | null => FIXTURE_SLOTS[tf] ? FIXTURE_SLOTS[tf].length * 250 : null;
const r2 = (x: number) => Math.round(x * 100) / 100;
/** one day cut into n slots: a smooth path from o to c inside [l, h] (a seeded phase per stock and day) */
function daySlots(o: number, h: number, l: number, c: number, v: number, n: number, seed: number) {
  const hiRoom = Math.max(0, h - Math.max(o, c)), loRoom = Math.max(0, Math.min(o, c) - l), ph = (seed % 628) / 100;
  const closes: number[] = [];
  for (let k = 1; k <= n; k++) {
    const f = k / n, s = Math.sin(2 * Math.PI * f + ph) * Math.sin(Math.PI * f);
    closes.push(o + (c - o) * f + (s > 0 ? s * hiRoom : s * loRoom));
  }
  const O: number[] = [], H: number[] = [], L: number[] = [], C: number[] = [], V: number[] = [];
  let w = 0; const ws: number[] = []; for (let k = 0; k < n; k++) { const x = 1.6 - Math.sin(Math.PI * (k + .5) / n); ws.push(x); w += x }
  for (let k = 0; k < n; k++) {
    const op = k ? closes[k - 1] : o, cl = closes[k], wig = Math.abs(Math.sin(seed + k * 1.7)) * .35;
    O.push(r2(op)); C.push(r2(cl)); H.push(r2(Math.min(h, Math.max(op, cl) + hiRoom * wig))); L.push(r2(Math.max(l, Math.min(op, cl) - loRoom * wig)));
    V.push(Math.round(v * ws[k] / w));
  }
  return { O, H, L, C, V };
}
const hashOf = (s: string) => { let x = 7; for (let i = 0; i < s.length; i++) x = (x * 31 + s.charCodeAt(i)) % 1000003; return x };
/** a stock's (or IHSG's) bars of a timeframe: its newest days cut into slots, the newest FIXTURE_WINDOW_BARS kept */
function intradayOf(ticker: string, tf: string, d: string[], o: number[], h: number[], l: number[], c: number[], v: number[]): { bars: TickerBars; cut: boolean } {
  const slots = FIXTURE_SLOTS[tf], days = Math.min(d.length, Math.ceil(FIXTURE_WINDOW_BARS / slots.length) + 1);
  const T: string[] = [], O: number[] = [], H: number[] = [], L: number[] = [], C: number[] = [], V: (number | null)[] = [];
  for (let i = d.length - days; i < d.length; i++) {
    const x = daySlots(o[i], h[i], l[i], c[i], v[i], slots.length, hashOf(ticker + d[i]));
    for (let k = 0; k < slots.length; k++) { T.push(`${d[i]}T${slots[k]}`); O.push(x.O[k]); H.push(x.H[k]); L.push(x.L[k]); C.push(x.C[k]); V.push(ticker === 'IHSG' ? null : x.V[k]) }
  }
  const from = Math.max(0, T.length - FIXTURE_WINDOW_BARS), cut = from > 0 || days < d.length;
  const sl = <X>(a: X[]) => a.slice(from);
  const dates = sl(T);
  return { bars: { ticker, dates, bars:{ O:sl(O), H:sl(H), L:sl(L), C:sl(C), V:sl(V), T:dates } as unknown as Bars }, cut };
}
const FRAMES = new WeakMap<Market, Map<string, ScreenFrame>>();
const FRAME_CALCS = new Map<string, TickerCalc>();
function frameOfMarket(m: Market, tf: string): ScreenFrame {
  let byTf = FRAMES.get(m); if (!byTf) FRAMES.set(m, byTf = new Map());
  const known = byTf.get(tf); if (known) return known;
  const held = new Map<string, { bars: TickerBars; cut: boolean }>();
  const of = (ticker: string) => {
    let x = held.get(ticker);
    if (!x) { const t = m.byTicker.get(ticker); if (!t) return undefined; held.set(ticker, x = intradayOf(t.ticker, tf, t.d, t.o, t.h, t.l, t.c, t.v)) }
    return x;
  };
  const ih = m.ihsg.map(x => x * 7000), io = ih.map((x, i) => i ? ih[i - 1] : x);
  const index = intradayOf('IHSG', tf, m.days, io, ih.map((x, i) => Math.max(x, io[i]) * 1.002), ih.map((x, i) => Math.min(x, io[i]) * .998), ih, ih.map(() => 0)).bars;
  const ctx = { versions:{ price_data:('i' + tf).padEnd(64, '0'), screener_engine:'e'.repeat(16) }, tailLength:SCTX.tailLength, cache:SCTX.cache };
  const calc = (b: TickerBars) => { const k = `${tf}\u0000${b.ticker}`; let c = FRAME_CALCS.get(k); if (!c) FRAME_CALCS.set(k, c = tickerCalc(b)); return c };
  const f: ScreenFrame = {
    timeframe:tf, evaluationDate:m.evalDate, avgBars:FIXTURE_WINDOW_BARS, index,
    bars:ticker => { const x = of(ticker); return x ? calc(x.bars) : undefined },
    series:(r, t) => series(ctx, calc(t), r),
    windowStart:ticker => { const x = of(ticker); return x && x.cut ? x.bars.dates[0] : undefined },
  };
  byTf.set(tf, f);
  return f;
}

/** The ScreenEnv of a market (screen.ts): its universe rows, its bars and the worker's series path. */
const ENVS = new WeakMap<Market, ScreenEnv>();
function envOf(m: Market, fx: FixtureData): ScreenEnv {
  let env = ENVS.get(m);
  if (!env) {
    const index = indexOf(m);
    env = { capBudgetMs:CAP_BUDGET_MS, withinMax:LIMITS.within_max, index, catalog:METRICS_CATALOG, flow:fx.flow,
      evaluationDate:m.evalDate, rows:universeRows(m, fx).rows, ihsgCalendar:index.dates,
      bars:tk => { const t = m.byTicker.get(tk); return t ? barsOf(t) : undefined },
      series:(r, t) => series(SCTX, calcOf(t), r), isPrewarmed:() => false };
    ENVS.set(m, env);
  }
  // the frames the publication holds (none unless fx.intraday lists them: a screen on another is METRIC_UNAVAILABLE)
  const tfs = fx.intraday;
  return tfs?.length ? { ...env, frame:tf => tfs.includes(tf) ? frameOfMarket(m, tf) : undefined } : env;
}

/* ---- the worker's calls ---------------------------------------------------------------------------------------- */

/** The groupings of a market (GET catalog groupings): sector and industry values with their counts. */
export function groupingsOf(m: Market): Grouping[] {
  const one = (key: 'sector' | 'industry') => {
    const n = new Map<string, number>(); let un = 0;
    for (const t of m.tickers) { const v = t[key]; if (v == null) un++; else n.set(v, (n.get(v) || 0) + 1) }
    return { key, values:[...n].sort((a, b) => a[0].localeCompare(b[0])).map(([value, tickers]) => ({ value, tickers })), unclassified:un };
  };
  return [one('sector'), one('industry')];
}
/** The worker's validation context on the fixture's publication (apps/screener-worker/src/server.ts vctx). */
export function validateContext(m: Market, fx: FixtureData): ValidateContext {
  return { limits:LIMITS, capBudgetMs:CAP_BUDGET_MS, tickers:new Set(m.tickers.map(t => t.ticker)), groupings:fx.groupings,
    metrics:METRICS_CATALOG, availability:availabilityMap(fixtureIndex(fx), METRICS_CATALOG, undefined, fx.flow), flow:fx.flow, stockLists:stockListsBlock(m, fx),
    ...(fx.intraday?.length ? { timeframes:fx.intraday } : {}) };
}
/** The catalog's stock_lists block of the fixture's publication (computed once per market and file). */
const BLOCKS = new WeakMap<Market, { lists: StockListsRef | undefined; block: StockListsBlock }>();
export function stockListsBlock(m: Market, fx: FixtureData): StockListsBlock {
  const b = BLOCKS.get(m);
  if (b && b.lists === fx.lists) return b.block;
  const block = universeRows(m, fx).block;
  BLOCKS.set(m, { lists: fx.lists, block });
  return block;
}
/** The worker's normalize: the definition with every default resolved, or the core's ScreenerError (its refusal). */
export const normalize = (m: Market, fx: FixtureData, def: unknown): Definition => validateDefinition(def, validateContext(m, fx));

/** The universe row of a stock (GET universe): last close, 1-day change, ADV20 (SMA20 of close x volume, the core's
    liquidity), first and last bar, the stale flag and the remarks. */
export function universeRow(m: Market, t: Tk): UniverseRow {
  const i = t.c.length - 1, adv = sma(t.c.map((c, j) => c * t.v[j]), 20)[i];
  return { ticker:t.ticker, name:t.name, sector:t.sector, industry:t.industry, last:t.c[i], chg_1d_pct:(t.c[i] / t.c[i - 1] - 1) * 100, adv20_idr:adv,
    first_bar:t.d[0], last_bar:t.d[i], bars:t.c.length, stale:t.d[i] < m.evalDate, remarks:t.remarks };
}

/** POST run on a normalized definition: screen.ts runScreen, the answer in the contract's envelope. */
export function run(m: Market, fx: FixtureData, def: Definition, versions: Versions, data: RunResponse['data'], options: RunOptions = {}): RunResponse {
  const t0 = performance.now(), r = runScreen(def, envOf(m, fx), { exhaustive:!!options.exhaustive, explain:!!options.explain });
  return { schema_version:1, versions, data, mode:r.mode, universe:r.universe, conditions:r.conditions, need:r.need, match_count:r.match_count, near_count:r.near_count,
    rows:r.rows, warnings:r.warnings, timings_ms:{ queue:0, ...r.timings, total:performance.now() - t0 }, ...(r.plan ? { plan:r.plan } : {}) };
}

/** One condition's cell on one stock (screen.ts previewCells over a one-condition definition). */
export function cellOf(m: Market, fx: FixtureData, ticker: string, cd: ConditionDef): Cell {
  const def = normalize(m, fx, { universe:{ ...UNIVERSE_DEFAULTS }, conditions:[cd], logic:'all' });
  return previewCells(def, envOf(m, fx), ticker).cells[0];
}

/** The overlay name of a series (the worker's preview.ts overlayName): its label, with the parameters when they are not
    the registry defaults. */
const overlayName = (r: ResolvedSeries) => {
  const ind = r.kind === 'indicator' ? r as ResolvedIndicator : null;
  return ind && !ind.isDefault ? `${r.label}(${Object.entries(ind.params).map(([k, v]) => `${k}=${v}`).join(',')})` : r.label;
};
const cut = (xs: ArrayLike<number | null | undefined>, from: number, to: number) => { const out: (number | null)[] = []; for (let i = from; i < to; i++) { const v = xs[i]; out.push(isN(v) ? v : null) } return out };
/** POST preview on a normalized definition, as the worker's preview.ts builds it: the core's cells, status and
    remarks (screen.ts previewCells, even outside the universe), the last PREVIEW_BARS bars, IHSG on the same dates, an
    overlay per series a condition reads that is not a bar field or a pattern signal, markers where an EVENT condition's
    signal fires (condition.ts conditionSignal), and the returns over the catalog's periods. */
export function preview(m: Market, fx: FixtureData, def: Definition, ticker: string, versions: Versions, data: PreviewResponse['data'], periods: Record<string, number>): PreviewResponse {
  const t = m.byTicker.get(ticker), env = envOf(m, fx);
  const p = previewCells(def, env, ticker);
  // EXEC-MULTI-TIMEFRAME: the chart on the definition's base timeframe (the worker's preview.ts runPreview)
  const base = def.timeframe && def.timeframe !== DAILY ? def.timeframe : null;
  if (base) return previewOnFrame(m, def, p, t!, base, envOf(m, fx).frame!(base)!, versions, data, periods);
  const b = barsOf(t!), tc = calcOf(b), n = t!.d.length, from = Math.max(0, n - PREVIEW_BARS);
  const full = (r: ResolvedSeries) => r.full(tc);
  const overlays: PreviewResponse['overlays'] = [], markers: PreviewResponse['markers'] = [];
  for (const bc of p.bound) {
    for (const r of bc.series) if (r.kind !== 'price' && r.kind !== 'pattern') overlays.push({ condition_id:bc.id, output:overlayName(r), unit:r.unit ?? null, values:cut(full(r), from, n) });
    if (bc.kind !== 'event') continue;
    const sig = conditionSignal(bc, full, n); if (!sig) continue;
    const signal = (bc.test as EventTest).signal, kind = 'pattern' in signal ? signal.pattern.type : signal.op, fired: { date: string; kind: string }[] = [];
    for (let i = Math.max(1, from); i < n; i++) if (sig[i] === 1) fired.push({ date:t!.d[i], kind });
    markers.push({ condition_id:bc.id, bars:fired });
  }
  // IHSG on the stock's own dates (a stale stock's last bar is earlier than the index's)
  const off = m.days.indexOf(t!.d[0]), ihsg = m.ihsg.slice(off, off + n).map(x => x * 7000);
  const ret = (s: number[], k: number) => n - 1 - k >= 0 ? (s[n - 1] / s[n - 1 - k] - 1) * 100 : null;
  const perf = Object.fromEntries(PERF_PERIODS.map(k => { const len = periods[k]; return [k, isN(len) ? { stock_pct:ret(t!.c, len), ihsg_pct:ret(ihsg, len) } : { stock_pct:null, ihsg_pct:null }] })) as PreviewResponse['perf'];
  return { versions, data, ticker, status:p.status, remarks:p.remarks, met:p.met, need:p.need, cells:p.cells,
    bars:{ d:t!.d.slice(from), o:cut(t!.o, from, n), h:cut(t!.h, from, n), l:cut(t!.l, from, n), c:cut(t!.c, from, n), v:cut(t!.v, from, n) },
    ihsg_close:ihsg.slice(from), overlays, markers, perf };
}

/** The preview on an intraday base (the worker's preview.ts runPreview): the frame's last PREVIEW_BARS bars, IHSG's
    frame closes as of each bar, the overlays and markers of the conditions on that timeframe only, the returns on the
    daily bars (their periods are sessions). */
function previewOnFrame(m: Market, def: Definition, p: ReturnType<typeof previewCells>, t: Tk, base: string, f: ScreenFrame,
  versions: Versions, data: PreviewResponse['data'], periods: Record<string, number>): PreviewResponse {
  const tc = f.bars(t.ticker) as TickerCalc | undefined, n = tc ? tc.dates.length : 0, from = Math.max(0, n - PREVIEW_BARS);
  const dates = tc ? tc.dates.slice(from, n) as string[] : [];
  const aligned = tc && f.index ? asOf(f.index.dates, f.index.bars.C as unknown as (number | null)[], tc.dates as string[]) : dates.map(() => null);
  const full = (r: ResolvedSeries) => r.full(tc!);
  const overlays: PreviewResponse['overlays'] = [], markers: PreviewResponse['markers'] = [];
  for (const [k, bc] of p.bound.entries()) {
    if (!tc || (p.frames[k]?.timeframe ?? null) !== base) continue;
    for (const r of bc.series) if (r.kind !== 'price' && r.kind !== 'pattern') overlays.push({ condition_id:bc.id, output:overlayName(r), unit:r.unit ?? null, values:cut(full(r), from, n) });
    if (bc.kind !== 'event') continue;
    const sig = conditionSignal(bc, full, n); if (!sig) continue;
    const signal = (bc.test as EventTest).signal, kind = 'pattern' in signal ? signal.pattern.type : signal.op, fired: { date: string; kind: string }[] = [];
    for (let i = Math.max(1, from); i < n; i++) if (sig[i] === 1) fired.push({ date:tc.dates[i], kind });
    markers.push({ condition_id:bc.id, bars:fired });
  }
  const dn = t.d.length, off = m.days.indexOf(t.d[0]), ihsg = m.ihsg.slice(off, off + dn).map(x => x * 7000);
  const ret = (s: number[], k: number) => dn - 1 - k >= 0 ? (s[dn - 1] / s[dn - 1 - k] - 1) * 100 : null;
  const perf = Object.fromEntries(PERF_PERIODS.map(k => { const len = periods[k]; return [k, isN(len) ? { stock_pct:ret(t.c, len), ihsg_pct:ret(ihsg, len) } : { stock_pct:null, ihsg_pct:null }] })) as PreviewResponse['perf'];
  const B = tc?.bars as unknown as Record<'O' | 'H' | 'L' | 'C' | 'V', ArrayLike<number | null>> | undefined;
  return { versions, data, ticker:t.ticker, status:p.status, remarks:p.remarks, met:p.met, need:p.need, cells:p.cells, timeframe:base,
    bars:B ? { d:dates, o:cut(B.O, from, n), h:cut(B.H, from, n), l:cut(B.L, from, n), c:cut(B.C, from, n), v:cut(B.V, from, n) } : { d:[], o:[], h:[], l:[], c:[], v:[] },
    ihsg_close:aligned.slice(from, n).map(x => isN(x) ? x : null), overlays, markers, perf };
}
