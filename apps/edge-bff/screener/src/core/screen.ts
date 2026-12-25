/* One screen over the snapshot, stages S0-S4 (EXEC-SCREENER; report TARGET ARCHITECTURE 6.10 planner, 6.9 match and
   near, 6.12 remarks; API CONTRACT 8.5 the run answer without versions, data and timings, which the worker adds).
   runScreen takes a definition normalized by validate.ts and the worker's snapshot through ScreenEnv:
     S0 universe.ts applyUniverse on every listed stock (the page's own function), then the metric filters that need a
        formula, each a VALUE test bound like a condition (a filter that does not pass, or is NA, drops the ticker);
     S1 cross-sectional values on the fixed population (xsection.ts returnRankAll), once per distinct reference;
     S2 conditions whose every series is pinned in the snapshot (pre-warmed) and universe attributes: every S0 survivor;
     S3 the other conditions, cheapest predicted first, with the pruning rule of plan.ts;
     S4 completion of every surviving row.
   The worst case is costed before any compute (plan.ts costEstimate); above env.maxCpuMs the request is refused with
   LIMIT_EXCEEDED {limit: 'compute_budget', allowed, needed, costliest}. Rows are the matches and near rows, ordered as
   the page's default sort (match first, then met, then ADV20 descending, then ticker); counts, summaries and warnings
   as report 8.5. Nothing user-specific enters: the answer depends on the definition and the snapshot only (P29, 6d.2).
   EXEC-PRICE-DISTORTION D-1 (shownRemarks): a row of the run and the preview shows a PRICE_BREAK remark only when one of
   its cells crossed the remark's date or the date falls on its last bar; STALE always; env.rows (GET /universe) keep
   every remark, so S0 and the chips read them all. The warning PRICE_BREAKS_IN_RESULT counts the rows and cells marked.
   EXEC-MULTI-TIMEFRAME F3 (user go 2026-12-07; UD172 B, UD174 A, UD176 A): a condition reads its timeframe's bars
   (ConditionDef.timeframe, else the definition's base, else daily): a daily one the snapshot as before; an intraday
   one the worker's frame of that timeframe (ScreenEnv.frame: the newest window_bars bars of each stock, none after
   the session of price_through), bound with the frame's IHSG bars as `index` and evaluated at the stock's last bar of
   the frame on or before E (evaluate.ts evaluationBar by session: the last completed bar of session E; a stock whose
   intraday series stopped earlier is read at its own last bar, eval_date showing it, as a stale daily stock is). A
   stock with no bar of the frame is NA INSUFFICIENT_HISTORY on that condition (it never fails the screen). The
   universe, its metric filters, cross-sections and Flow stay daily (validate.ts refuses them on another timeframe).
   Worker-side module. */
import type { Bars } from '../../../terminal/src/calc/indicators.ts';
import { DAILY } from '../../../backtest/src/core/timekey.ts';
import type {
  Cell, ConditionDef, ConditionSummary, Definition, PlanExplain, ResultRow, RowRemark, UniverseCounts, UniverseRow, Warning,
} from './contract.ts';
import { DISTORTION_REMARKS } from './contract.ts';
import { ScreenerError } from './errors.ts';
import { bindCondition, bindTest, flowBar, naCellOf } from './condition.ts';
import { PRESENCE_OF, readsFlow } from './flowmetrics.ts';
import { flowDataOf } from './registry.ts';
import type { BindContext, BoundCondition, TickerInput, XsectionNeed } from './condition.ts';
import { evaluationBar } from './evaluate.ts';
import { countCells, needOf, previewStatus } from './match.ts';
import type { ResolvedSeries, SeriesSource, Tail, TickerBars } from './metrics.ts';
import { PlanCancelledError, costEstimate, runPlan } from './plan.ts';
import type { PlanCondition } from './plan.ts';
import { applyUniverse } from './universe.ts';
import { percentRank, returnRankAll } from './xsection.ts';

/** The snapshot as runScreen reads it (the worker builds it once per publication). */
export interface ScreenEnv extends BindContext {
  evaluationDate: string;
  /** every listed stock's universe row (GET /universe rows: hidden ones included, with their remarks) */
  rows: readonly UniverseRow[];
  /** a listed stock's bars and dates (its own sessions), none after evaluationDate: every series is a tail at the
      ticker's last bar, so its evaluation bar must be that bar (the worker refuses a publication whose price file holds
      a bar after its price_through, snapshot.ts) */
  bars(ticker: string): TickerBars | undefined;
  /** IHSG's calendar (market_sessions_ago) */
  ihsgCalendar: readonly string[];
  /** the one series path for one ticker (metrics.ts series over the worker's cache and a per-ticker Calc) */
  series(r: ResolvedSeries, t: TickerBars): { tail: Tail; source: SeriesSource; windowStart?: string };
  /** EXEC-PRICE-DISTORTION D-5: the ex dates of a listed stock's price-affecting actions inside the loaded broker window
      whose broker lots are not on one basis (condition.ts TickerInput.flowBasis); absent: none */
  flowBasisDates?(ticker: string): readonly string[];
  /** whether a series is pinned in the snapshot (pre-warmed): its condition is stage S2, else S3 */
  isPrewarmed(r: ResolvedSeries): boolean;
  /** predicted ms of computing one series on one ticker (plan.ts CostTracker.predict); 0 when absent */
  predictMs?(r: ResolvedSeries, bars: number): number;
  /** SCREENER_MAX_CPU_MS: a definition costed above it is refused before any compute */
  maxCpuMs?: number;
  /** a precomputed cross-section (the snapshot's default ranks), or undefined to compute it here */
  xsectionValues?(need: XsectionNeed): ReadonlyMap<string, number | null> | undefined;
  cacheHits?(): number;
  cancelled?(): boolean;
  /** EXEC-MULTI-TIMEFRAME F3: an intraday timeframe the definition reads (the worker loads it before the screen runs);
      undefined when the snapshot does not hold it (validate.ts refuses a timeframe the publication does not serve, so a
      screen meeting one throws METRIC_UNAVAILABLE) */
  frame?(timeframe: string): ScreenFrame | undefined;
}
/** EXEC-MULTI-TIMEFRAME F3: one intraday timeframe as a screen reads it (the worker's intraday store, UD176 A). */
export interface ScreenFrame {
  timeframe: string;
  /** the session the frame is read through (E, price_through): a stock's evaluation bar is its last bar whose session
      is on or before it; the worker holds no bar after it, so every series tail ends there */
  evaluationDate: string;
  /** a stock's bars of the timeframe (its newest window_bars), undefined when it has none */
  bars(ticker: string): TickerBars | undefined;
  /** IHSG's bars of the timeframe (vs_index reads them); undefined when IHSG has none */
  index?: TickerBars;
  /** the one series path over the frame's own cache entries (metrics.ts series; their keys name the frame's data) */
  series(r: ResolvedSeries, t: TickerBars): { tail: Tail; source: SeriesSource; windowStart?: string };
  /** the key of a stock's first bar here when the window cut older bars (TickerInput.windowStart; UD176 A) */
  windowStart?(ticker: string): string | undefined;
  /** the mean bars per stock (the cost of a series computed on the frame) */
  avgBars: number;
  /** predicted ms of computing one series on one stock of the frame */
  predictMs?(r: ResolvedSeries, bars: number): number;
}
/** The timeframe a condition reads (UD172 B; validate.ts normalized it: absent = the definition's base). */
export const conditionTf = (def: Pick<Definition, 'timeframe'>, c: Pick<ConditionDef, 'timeframe'>): string => c.timeframe ?? def.timeframe ?? DAILY;
/** The frame of a timeframe, null for daily; throws METRIC_UNAVAILABLE when the snapshot does not hold it. */
export function frameOf(env: ScreenEnv, tf: string, field: string): ScreenFrame | null {
  if (tf === DAILY) return null;
  const f = env.frame?.(tf);
  if (!f) throw new ScreenerError('METRIC_UNAVAILABLE', `${field}: the ${tf} bars are not loaded on this replica; run the screen again, or choose daily.`, field,
    { metric: 'timeframe', timeframe: tf, availability: 'REQUIRES_DATA', reason: `The ${tf} bars are not loaded.` });
  return f;
}
/** A condition bound on its timeframe: a frame's conditions with the frame's IHSG bars as `index` (vs_index). */
const bindOn = (c: ConditionDef, field: string, ctx: BindContext, f: ScreenFrame | null): BoundCondition =>
  bindCondition(c, field, f ? { ...ctx, index: f.index } : ctx);
/** A stock's reader on a frame (TickerInput), null when it has no bar there on or before E. */
export function frameInputOf(env: Pick<ScreenEnv, 'ihsgCalendar'>, f: ScreenFrame, row: UniverseRow): TickerInput | null {
  const t = f.bars(row.ticker);
  if (!t || !t.dates.length) return null;
  const at = evaluationBar(t.dates, f.evaluationDate);
  if (at < 0) return null;
  const input: TickerInput = { ticker: row.ticker, dates: t.dates, bars: t.bars as Bars, at, row, ihsgCalendar: env.ihsgCalendar, series: r => f.series(r, t), xsection: () => null };
  if (t.missing) input.missing = (inputs, i) => t.missing!(inputs, i);
  const ws = f.windowStart?.(row.ticker);
  if (ws !== undefined) input.windowStart = ws;
  return input;
}
export interface ScreenOptions { exhaustive?: boolean; explain?: boolean }
export interface ScreenResult {
  mode: 'screen' | 'universe_only';
  universe: UniverseCounts;
  conditions: ConditionSummary[];
  need: number; match_count: number; near_count: number;
  rows: ResultRow[];
  warnings: Warning[];
  plan?: PlanExplain;
  /** ms per stage (the worker adds queue and total) */
  timings: { s0: number; s1: number; s2: number; s3: number; s4: number };
}

const now = (): number => (globalThis.performance ? globalThis.performance.now() : Date.now());
const byTicker = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

/** The per-ticker reader a bound condition evaluates on (condition.ts TickerInput). */
function inputOf(env: ScreenEnv, row: UniverseRow, t: TickerBars, xs: Map<string, ReadonlyMap<string, number | null>>): TickerInput {
  const input: TickerInput = {
    ticker: row.ticker, dates: t.dates, bars: t.bars as Bars, at: evaluationBar(t.dates, env.evaluationDate), row, ihsgCalendar: env.ihsgCalendar,
    series: r => env.series(r, t),
    xsection: key => xs.get(key)?.get(row.ticker) ?? null,
  };
  // the snapshot's answer of missingInput (no bar column read for a lookup), when the worker gives one
  if (t.missing) input.missing = (inputs, at) => t.missing!(inputs, at);
  const basis = env.flowBasisDates?.(row.ticker);
  if (basis?.length) input.flowBasis = basis;
  return input;
}
/** EXEC-PRICE-DISTORTION D-1 (the agent's detail, EXEC.md: "badge baris hanya bila ada sel baris itu yang jendelanya
    melewati patahan, atau tanggal patahan sama dengan bar terakhir"): the row remarks a run row or a preview shows:
    STALE always; a PRICE_BREAK remark when a cell's remark_dates name its date, or when the first of the ticker's
    `dates` on or after the date is the last (the 1D change and every value of the last bar read across it); every
    PRICE_BREAK remark when a marked cell names no date (an evaluation that cannot say which: kept rather than lost). A
    whole-history output (recursive, cumulative) crosses every older break, so it keeps them all. */
export function shownRemarks(remarks: readonly RowRemark[], cells: readonly Cell[], dates: readonly string[]): RowRemark[] {
  // only a distortion remark keeps a badge (EXEC-MULTI-TIMEFRAME F3: WINDOW_START_IN_LOOKBACK is where a value starts)
  const marked = cells.filter(c => c.remark && DISTORTION_REMARKS.includes(c.remark));
  if (marked.some(c => !c.remark_dates?.length)) return [...remarks];
  const crossed = new Set(marked.flatMap(c => c.remark_dates ?? []));
  const n = dates.length, last = dates[n - 1] ?? '', before = n > 1 ? dates[n - 2] : '';
  return remarks.filter(r => r.code !== 'PRICE_BREAK' || crossed.has(r.ex_date) || (r.ex_date > before && r.ex_date <= last));
}
/** Every cross-section the bound conditions read: return_rank over all listed stocks (population fixed at E,
    xsection.ts); operator 11 (a rank of a series, condition.ts bindRank) over `population`, the S0 survivors (the
    user's filtered universe, decision C), each ranked on its value at its evaluation bar; `also` (a previewed ticker
    outside the universe) is ranked against them without joining them (xsection.ts percentRank: denominator P). */
function crossSections(env: ScreenEnv, bound: readonly BoundCondition[], population?: readonly UniverseRow[], also: readonly string[] = []): Map<string, ReadonlyMap<string, number | null>> {
  const out = new Map<string, ReadonlyMap<string, number | null>>();
  for (const b of bound) {
    const x = b.xsection;
    if (!x || out.has(x.key)) continue;
    if (x.rankOf) {
      if (!population) throw new RangeError('screen: a rank across stocks needs the filtered universe (it is not offered as a metric filter)');
      const valueOf = (ticker: string): number | null => {
        const t = env.bars(ticker);
        if (!t) return null;
        // a flow series is ranked at each stock's last candle with the data it reads (P10 a; condition.ts flowBar)
        const bar = evaluationBar(t.dates, env.evaluationDate), at = readsFlow(x.rankOf!) ? flowBar(r => env.series(r, t), flowDataOf(x.rankOf!), bar) : bar;
        if (at < 0) return null;
        const { tail } = env.series(x.rankOf!, t);
        const v = at >= tail.from && at < tail.n ? tail.values[at - tail.from] : NaN;
        return Number.isFinite(v) ? v : null;
      };
      const values = new Map<string, number | null>(), members = new Set<string>();
      // the cancel flag between tickers, as the planner checks it (QA4 D1: a rank computes its series on every survivor)
      for (const r of population) { if (env.cancelled?.()) throw new PlanCancelledError(); const v = valueOf(r.ticker); values.set(r.ticker, v); if (v !== null) members.add(r.ticker) }
      for (const t of also) if (!values.has(t)) values.set(t, valueOf(t));
      out.set(x.key, percentRank(values, members));
      continue;
    }
    const pre = env.xsectionValues?.(x);
    if (pre) { out.set(x.key, pre); continue }
    if (x.metric !== 'return_rank') throw new RangeError(`screen: no computation for the cross-section ${x.metric}`);
    const closes = new Map<string, { at: number; close: ArrayLike<number | null | undefined> }>();
    for (const r of env.rows) { const t = env.bars(r.ticker); if (t) closes.set(r.ticker, { at: evaluationBar(t.dates, env.evaluationDate), close: t.bars.C }) }
    out.set(x.key, returnRankAll(env.rows, closes, x.window, env.evaluationDate).ranks);
  }
  return out;
}

/** The S0 survivors: applyUniverse, then the metric filters that need a formula (bound VALUE tests). */
function stageS0(def: Definition, env: ScreenEnv): { eligible: UniverseRow[]; counts: UniverseCounts } {
  const u = applyUniverse(env.rows, def.universe);
  if (!u.pending.length) return { eligible: u.eligible, counts: u.counts };
  const filters = u.pending.map(i => bindTest(`f${i}`, def.universe.metric_filters![i], `definition.universe.metric_filters[${i}]`, { ...screenBinding(env), place: 'filter' }));
  const xs = crossSections(env, filters);
  const eligible = u.eligible.filter(row => {
    const t = env.bars(row.ticker);
    if (!t) return false;
    const input = inputOf(env, row, t, xs);
    return filters.every(f => f.evaluate(input).cell.status === 'pass');      // NA fails a filter, as a null attribute does
  });
  const dropped = u.eligible.length - eligible.length;
  return { eligible, counts: { ...u.counts, eligible: eligible.length, filtered_out: u.counts.filtered_out + dropped } };
}

/** The binding of a screen's conditions and filters (P5b cost): the snapshot's binding context with flowLazy, so an
    anchored flow series is computed only on the sessions its test reads (condition.ts BindContext). A preview binds
    with the snapshot's own context (it draws whole series). */
export const screenBinding = (env: ScreenEnv): BindContext => ({ capBudgetMs: env.capBudgetMs, index: env.index, withinMax: env.withinMax, catalog: env.catalog, flow: env.flow, flowLazy: true });
/** Runs one normalized definition over the snapshot (stages above). */
export function runScreen(def: Definition, env: ScreenEnv, options: ScreenOptions = {}): ScreenResult {
  const t0 = now();
  const s0 = stageS0(def, env), ts0 = now();
  const active = def.conditions.filter(c => c.enabled);
  // EXEC-MULTI-TIMEFRAME F3: each condition on its timeframe's frame (null: the daily snapshot)
  const frames = active.map(c => frameOf(env, conditionTf(def, c), `definition.conditions[${def.conditions.indexOf(c)}].timeframe`));
  const bound = active.map((c, k) => bindOn(c, `definition.conditions[${def.conditions.indexOf(c)}]`, screenBinding(env), frames[k]));
  const xs = crossSections(env, bound, s0.eligible), ts1 = now();
  const survivors = s0.eligible.flatMap(row => { const t = env.bars(row.ticker); return t ? [{ row, t }] : [] });
  const avgBars = survivors.length ? survivors.reduce((n, s) => n + s.t.dates.length, 0) / survivors.length : 0;
  const sources = new Map<string, { precomputed: number; dynamic: number }>();
  const inputs = new Map(survivors.map(s => [s.row.ticker, inputOf(env, s.row, s.t, xs)]));
  // a frame's inputs, made on a stock's first evaluation there (null: no bar of the frame)
  const frameInputs = new Map<ScreenFrame, Map<string, TickerInput | null>>();
  const frameInput = (f: ScreenFrame, ticker: string): TickerInput | null => {
    let m = frameInputs.get(f);
    if (!m) frameInputs.set(f, m = new Map());
    let x = m.get(ticker);
    if (x === undefined) m.set(ticker, x = frameInputOf(env, f, inputs.get(ticker)!.row));
    return x;
  };
  const planConds: PlanCondition[] = bound.map((b, k) => {
    const f = frames[k];
    // a bar field is the snapshot itself; a frame's series are never pre-warmed
    const pinned = (r: ResolvedSeries) => r.kind === 'price' || (!f && env.isPrewarmed(r));
    const stage = b.xsection ? 'S1' : b.universeAttr !== null || b.series.every(pinned) ? 'S2' : 'S3';
    // a rank (S1) computes its series on every survivor, never pruned: costed like an S3 condition on all of them
    const predict = (r: ResolvedSeries) => f ? f.predictMs?.(r, f.avgBars) ?? 0 : env.predictMs?.(r, avgBars) ?? 0;
    const predictedMs = stage === 'S3' || b.xsection?.rankOf ? b.series.filter(r => !pinned(r)).reduce((ms, r) => ms + predict(r), 0) : 0;
    const tally = { precomputed: 0, dynamic: 0 };
    sources.set(b.id, tally);
    return {
      id: b.id, stage, predictedMs,
      evaluate: (ticker: string): Cell => {
        const input = f ? frameInput(f, ticker) : inputs.get(ticker)!;
        if (!input) return naCellOf(b, 'INSUFFICIENT_HISTORY', env.ihsgCalendar);
        const r = b.evaluate(input); tally[r.source]++; return r.cell;
      },
    };
  });
  if (env.maxCpuMs !== undefined) {
    const est = costEstimate(planConds, survivors.length);
    if (est.needed_ms > env.maxCpuMs)
      throw new ScreenerError('LIMIT_EXCEEDED', `This screen is costed at ${Math.ceil(est.needed_ms)} ms of compute, above the ${env.maxCpuMs} ms budget; use default parameters, fewer custom or flow conditions, shorter lengths, windows or anchors, or a narrower universe${est.costliest ? ` (the costliest is condition ${est.costliest})` : ''}.`,
        'definition.conditions', { limit: 'compute_budget', allowed: env.maxCpuMs, needed: Math.ceil(est.needed_ms), ...(est.costliest ? { costliest: est.costliest } : {}) });
  }
  const plan = runPlan({ tickers: survivors.map(s => s.row.ticker), conditions: planConds, logic: def.logic, atLeast: def.at_least, exhaustive: !!options.exhaustive, cancelled: env.cancelled, cacheHits: env.cacheHits });
  const byRow = new Map(survivors.map(s => [s.row.ticker, s]));
  const rows: ResultRow[] = plan.rows.map(p => {
    const { row: r, t } = byRow.get(p.ticker)!;
    return {
      ticker: r.ticker, name: r.name, sector: r.sector, industry: r.industry, board: null, market_cap: r.cap ?? null,
      last: r.last, chg_1d_pct: r.chg_1d_pct, adv20_idr: r.adv20_idr, last_bar_date: r.last_bar, stale: r.stale, remarks: shownRemarks(r.remarks, p.cells, t.dates),
      status: p.status, met: p.met, need: p.need, na_count: p.na_count, cells: p.cells,
    };
  });
  // EXEC-MCAP M5-4 (MC1 "1A": the prototype's tie-break): market cap, then ADV20 (a publication without market cap: ADV20 alone)
  rows.sort((a, b) => (a.status === b.status ? 0 : a.status === 'match' ? -1 : 1) || b.met - a.met || (b.market_cap ?? -Infinity) - (a.market_cap ?? -Infinity) || (b.adv20_idr ?? -Infinity) - (a.adv20_idr ?? -Infinity) || byTicker(a.ticker, b.ticker));
  const conditions: ConditionSummary[] = bound.map((b, k) => {
    const s = plan.summaries[b.id], pc = planConds.find(c => c.id === b.id)!, tally = sources.get(b.id)!, f = frames[k];
    return {
      id: b.id, source: b.readsFlow ? 'flow' : pc.stage === 'S1' ? 'xsection' : tally.dynamic > 0 ? 'dynamic' : 'precomputed', metric: b.summary.metric,
      params_resolved: b.summary.params_resolved, is_default: b.summary.is_default, kind: b.kind, unit: b.summary.unit,
      evaluated: s.evaluated, passed: s.passed, na: s.na, exhaustive: s.exhaustive, eval_date_basis: b.readsFlow ? 'flow_date' : 'ticker_last_bar',
      ...(f ? { timeframe: f.timeframe } : {}),
    };
  });
  const warnings: Warning[] = [];
  if (def.logic === 'any' && active.length >= 2 && !options.exhaustive)
    warnings.push({ code: 'NO_PRUNING_FOR_ANY', message: 'With "any" logic no ticker can be ruled out early: every condition is evaluated on every ticker in the universe.' });
  // EXEC-PRICE-DISTORTION: the rows and cells actually marked (a PRICE_BREAK remark D-1 kept, a cell remark of either kind)
  const distorted = (c: Cell) => !!c.remark && DISTORTION_REMARKS.includes(c.remark);
  const markedRows = rows.filter(r => r.remarks.some(x => x.code === 'PRICE_BREAK') || r.cells.some(distorted));
  if (markedRows.length) {
    const cells = markedRows.reduce((n, r) => n + r.cells.filter(distorted).length, 0);
    warnings.push({ code: 'PRICE_BREAKS_IN_RESULT', message: 'Some values are distorted: a price break, or broker lots from before a corporate action, falls inside what they read. They are shown as computed and marked.', count: markedRows.length, details: { rows: markedRows.length, cells } });
  }
  // ERRORS M1403: a condition on data that ends before the broker data is read at an older session: the result says so once
  const held = env.flow?.trade, late = held && env.flow!.last !== null && held.last < env.flow!.last && bound.some(b => b.flowData?.includes('trade_flow'));
  if (late) warnings.push({ code: 'FLOW_LAGGED', message: `The trade flow data ends on ${held.last}, before the broker data (${env.flow!.last}): conditions on it are read at each stock's last session with trade flow data, and each value shows its date.`, details: { data: 'trade_flow', through: held.last } });
  const st = (n: string) => plan.explain.stages.find(x => x.name === n)?.ms ?? 0;
  const result: ScreenResult = {
    mode: active.length ? 'screen' : 'universe_only', universe: s0.counts, conditions, need: plan.need,
    match_count: rows.filter(r => r.status === 'match').length, near_count: rows.filter(r => r.status === 'near').length,
    rows, warnings,
    timings: { s0: ts0 - t0, s1: ts1 - ts0 + st('S1'), s2: st('S2'), s3: st('S3'), s4: st('S4') },
  };
  if (options.explain) result.plan = {
    stages: [{ name: 'S0', in: s0.counts.listed, out: s0.counts.eligible, ms: ts0 - t0 }, ...plan.explain.stages],
    order: plan.explain.order, pruned: plan.explain.pruned, cache_hits: plan.explain.cache_hits, exhaustive: plan.explain.exhaustive,
    ...(plan.explain.note ? { note: plan.explain.note } : {}),
  };
  return result;
}

/** One ticker's cells, met, need and status under a definition (report 8.6 preview): every active condition evaluated
    (even outside the universe), the status by the one near rule (match.ts previewStatus), the row remarks. Bars,
    overlays, markers and perf are the worker's (condition.ts conditionSignal gives the markers). */
export function previewCells(def: Definition, env: ScreenEnv, ticker: string): { status: ReturnType<typeof previewStatus>; remarks: RowRemark[]; met: number; need: number; cells: Cell[]; bound: BoundCondition[]; frames: (ScreenFrame | null)[] } {
  const row = env.rows.find(r => r.ticker === ticker), t = env.bars(ticker);
  if (!row || !t) throw new ScreenerError('INVALID_CONDITION', `ticker ${ticker} is not a listed stock of this publication.`, 'ticker');
  const inUniverse = stageS0({ ...def, universe: { ...def.universe, tickers: [ticker] } }, env).eligible.length === 1 && (!def.universe.tickers || def.universe.tickers.includes(ticker));
  const active = def.conditions.filter(c => c.enabled);
  // EXEC-MULTI-TIMEFRAME F3: each condition on its timeframe's frame, as runScreen reads it
  const frames = active.map(c => frameOf(env, conditionTf(def, c), `definition.conditions[${def.conditions.indexOf(c)}].timeframe`));
  const bound = active.map((c, k) => bindOn(c, `definition.conditions[${def.conditions.indexOf(c)}]`, env, frames[k]));
  // a rank is against the definition's filtered universe (decision C), the previewed ticker ranked against it
  const population = bound.some(b => b.xsection?.rankOf) ? stageS0(def, env).eligible : undefined;
  const input = inputOf(env, row, t, crossSections(env, bound, population, [ticker]));
  const own = new Map<ScreenFrame, TickerInput | null>();
  const cells = bound.map((b, k) => {
    const f = frames[k];
    if (!f) return b.evaluate(input).cell;
    if (!own.has(f)) own.set(f, frameInputOf(env, f, row));
    const fi = own.get(f);
    return fi ? b.evaluate(fi).cell : naCellOf(b, 'INSUFFICIENT_HISTORY', env.ihsgCalendar);
  });
  const { met } = countCells(cells), need = needOf(def.logic, def.at_least, active.length);
  return { status: previewStatus(inUniverse, met, need), remarks: shownRemarks(row.remarks, cells, t.dates), met, need, cells, bound, frames };
}
