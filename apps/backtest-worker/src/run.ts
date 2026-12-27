/* One job (POST /v1/jobs) and one signals preview (POST /v1/signals), from the request to the BacktestResult /
   SignalsPreview, with the shared core doing every calculation:
   1. loading      the request checked (validate.ts) and put in its canonical form (hash.ts canonicalRequest: the
                   picked stocks in ticker order, PF3), the tickers resolved (single: the ticker; portfolio: the picked
                   stocks), the published files read within the limits (load.ts): IHSG's prices, each ticker's
                   prices and events, its broker files only when a flow condition or rank_by 'fnet' needs them; the
                   period checked against what is published (below). A picked stock without published files is left
                   out of the run (load.ts skipUnpublished; engine.ts lists it in TICKERS_EXCLUDED);
   2. signals      engine.ts run(): every ticker's conditions and entry events (its progress, first part); a portfolio
                   leaves out a stock whose own data cannot serve the strategy (engine.ts EXCLUDED_CODES);
   3. backtest     the same run: the event clock over the result calendar (second part);
   4. sensitivity  robustness.ts sensitivityPlan: one engine run per cell on the same prepared data (the indicator
                   memos are reused); identical cell requests (one variant hash) run once, the cell that equals the run
                   itself reuses the run; a threshold conditions.ts refuses is a null cell; a yes/no condition's
                   setting is the first whose columns change its signal on the run's data (engine.ts columnMoves);
   5. monte_carlo  result.ts buildResult: the statistics, tables, trials and the Monte Carlo (this phase covers all
                   of buildResult; the Monte Carlo dominates it with 1000 runs);
   6. finalizing   the result serialised and packed (compute.ts).
   Cancellation: hooks.shouldStop is read between phases, between tickers while loading, inside the engine (per ticker
   and per calendar day) and between sensitivity cells; Cancelled is thrown.
   Deterministic: the same request on the same published files gives the same result (meta.duration_ms aside), and
   so does the same set of picked stocks in another order (PF3); no clock, random number or cache state reaches a
   number.
   Checks against the published data (CONTRACT.md sections 2-3); the first two are POST /v1/validate's too
   (checkPublished, lead decision 2026-10-26), with the same code, field and message:
   - PERIOD_AFTER_DATA: period.to after IHSG's last published bar (the engine's rule, checked before the run);
   - FLOW_DATA_THROUGH (a run or a preview that reads the broker files): period.to after the date the broker data is
     published through, the catalog's flow.data_through (load.ts brokerDataThrough: the newest broker data_through of
     the stocks' manifests), checked on the manifests before any download. The publisher writes its broker
     data_through into the manifest of each stock whose files changed, so a stock without new files keeps an older
     date: the run's own manifests are read first, then the other stocks' until one reaches period.to, so a run is
     refused exactly when the catalog's date is before period.to (load.ts brokerDataThrough says why that scan is not
     cached); the per-ticker price data_through is not used (a suspended stock would refuse a run that misses
     nothing); IHSG's last bar is the price check;
   - single mode: the ticker has a published bar inside the period (DATA_MISSING otherwise, terminal.ts
     checkPriceRange); a period.from before its first bar starts the run there (engine.ts PERIOD_CLIPPED);
   - PERIOD_BEFORE_DATA (engine.ts): the primary benchmark has no close on or before the first day of the result
     calendar (result.ts cannot scale a benchmark without a first close).
   EXEC-MULTI-TIMEFRAME (user go 2026-12-07): an intraday run (or preview) reads IHSG's and each stock's bars of its
   timeframe with their daily data (the broker files, the events, the daily bars the daily conditions and the broker
   values read) and the bars of the higher timeframes its conditions read (load.ts frame groups); TIMEFRAME_UNAVAILABLE
   when IHSG's manifest lists no bars of one of them (checkTimeframes: the publisher writes IHSG with every stock), and
   PERIOD_AFTER_DATA on the last session of the run's bars. The bars a year the statistics are annualised with are
   IHSG's of that timeframe as the manifest gives them on the day (UD175 B; recorded in meta.bars_per_year). */
import crypto from 'node:crypto';
import type { BacktestRequest, BacktestResult, JobContext, JobProgress, PreviewDetail, SignalsPreview, SignalsPreviewRequest, Warning } from '../../edge-bff/backtest/src/core/contract.ts';
import type { Calc } from '../../edge-bff/backtest/src/core/conditions.ts';
import { DataError, INDEX_TICKER, dataVersion } from '../../edge-bff/backtest/src/core/datafile.ts';
import { Cancelled, columnMoves, prepare, run, tickerCalc } from '../../edge-bff/backtest/src/core/engine.ts';
import type { MarketData, TickerData } from '../../edge-bff/backtest/src/core/engine.ts';
import { DAILY, dayOf, isIntradayTf } from '../../edge-bff/backtest/src/core/timekey.ts';
import type { PriceSeries } from '../../edge-bff/backtest/src/core/datafile.ts';
import { canonicalJson, canonicalRequest, lineageKey, requestHash, variantHash } from '../../edge-bff/backtest/src/core/hash.ts';
import type { CellRun, ResultInput } from '../../edge-bff/backtest/src/core/ledger.ts';
import { ValidationError } from '../../edge-bff/backtest/src/core/registry.ts';
import { buildResult } from '../../edge-bff/backtest/src/core/result.ts';
import { sensitivityPlan } from '../../edge-bff/backtest/src/core/robustness.ts';
import type { Condition } from '../../edge-bff/backtest/src/core/contract.ts';
import { EXCLUDED_CODES, byTicker, emptyTrack, leftOut, periodSignals, previewRow, requestConditions, track, unlessLeftOut } from '../../edge-bff/backtest/src/core/signals.ts';
import type { BarMap, Exclusion } from '../../edge-bff/backtest/src/core/signals.ts';
import type { Config } from './config.ts';
import { brokerDataThrough, frameKey, loadMarket } from './load.ts';
import type { Bundle, LoadGroup, Loaded, PlannedClient } from './load.ts';
import { checkPriceRange } from './terminal.ts';
import type { Dataset, LoadedTicker, TerminalClient } from './terminal.ts';
import { hashForm, lineageForm } from './canonical.ts';
import { checkTest } from './grammar.ts';
import { checkRequest, checkSignalsRequest, stocksOf } from './validate.ts';
import { reads } from '../../edge-bff/screener/src/core/served.ts';
import { applyLimits } from './access.ts';
import type { Allow, PlanLimits } from './access.ts';
import type { CheckedRequest, References } from './validate.ts';

export interface RunEnv {
  client: PlannedClient;
  config: Pick<Config, 'limits' | 'flow'> & { terminal: Pick<Config['terminal'], 'concurrency'> };
  versions: { engine_version: string; registry_version: string };
  now?: () => number;                                   // milliseconds, for meta.duration_ms only
}
export interface RunHooks { progress?(p: JobProgress): void; shouldStop?(): boolean }

const lastOf = (a: readonly string[]) => a[a.length - 1];

/** The reference lists the request is checked against (the caller passes the ones it validated with). */
export type Refs = References;

/** What the published-data checks need: a terminal client and the manifest concurrency. */
type CheckEnv = { client: TerminalClient; config: { terminal: Pick<Config['terminal'], 'concurrency'> } };
const newestOf = (ds: readonly (string | null | undefined)[]) => ds.reduce<string | null>((n, d) => typeof d === 'string' && (n === null || d > n) ? d : n, null);

/** FLOW_DATA_THROUGH: `known` holds the broker data_through of manifests already read (a job's /bundle answers); then
    the stocks of each group are asked in turn (load.ts brokerDataThrough with `until`), and nothing more once a date
    reaches period.to. Refused when none does, every stock having been asked: the date named is the catalog's. */
async function checkFlowThrough(known: readonly (string | null | undefined)[], groups: readonly (readonly string[])[], to: string, env: CheckEnv, shouldStop?: () => boolean): Promise<void> {
  let newest = newestOf(known);
  for (const g of groups) {
    if (newest !== null && newest >= to) return;
    newest = newestOf([newest, await brokerDataThrough(env.client, g, env.config.terminal.concurrency, shouldStop, to)]);
  }
  if (newest === null || newest < to)
    throw new ValidationError('FLOW_DATA_THROUGH', 'period.to', `The broker data is published through ${newest ?? 'no date'}: a run with flow conditions or ranked by foreign net flow must end on or before it (period.to is ${to}).`);
}
/** The job's FLOW_DATA_THROUGH before any download (load.ts hooks.planned): the loaded stocks' /bundle answers, then
    the other stocks' manifests. */
const flowThroughOf = (bundles: ReadonlyMap<string, Bundle>, to: string, refs: Refs, env: CheckEnv, shouldStop?: () => boolean) =>
  checkFlowThrough([...bundles.values()].map(b => b.datasets.broker?.data_through), [stocksOf(refs.tickers).filter(t => !bundles.has(t))], to, env, shouldStop);
/** PERIOD_AFTER_DATA: period.to after IHSG's last published bar (an intraday run: its last session). */
function checkAfterData(last: string, to: string): void {
  if (to > last) throw new ValidationError('PERIOD_AFTER_DATA', 'period.to', `period.to is after the latest published bar (${last}).`);
}
/** EXEC-MULTI-TIMEFRAME: an intraday request's timeframe and the higher ones its conditions read are published
    (IHSG's manifest, no file granted: TIMEFRAME_UNAVAILABLE at the request's timeframe or the first condition that
    reads one), and the run's has a last bar and its bars a year. Answers IHSG's last session of the run's timeframe. */
async function checkTimeframes(checked: Pick<CheckedRequest, 'timeframe' | 'frames'>, client: TerminalClient): Promise<string> {
  const m = (await client.manifest(INDEX_TICKER)).intraday;
  for (const { timeframe, field } of [{ timeframe: checked.timeframe, field: 'timeframe' }, ...checked.frames])
    if (!m[timeframe]) throw new ValidationError('TIMEFRAME_UNAVAILABLE', field, `${field}: the ${timeframe} bars are not published; choose a timeframe the catalog lists (catalog timeframes).`);
  const own = m[checked.timeframe];
  if (own.last_session === null || own.bars_per_year === null)
    throw new DataError('DATA_INTEGRITY', `terminal-api's manifest of ${INDEX_TICKER} gives its ${checked.timeframe} bars no last bar or no bars a year.`, `${INDEX_TICKER}.intraday`);
  return own.last_session;
}
/** The load groups of a request: IHSG's prices and the tickers' datasets, both with the run's intraday bars, and an
    intraday run's frame groups (IHSG's and the tickers' bars of each higher timeframe its conditions read). A daily
    request's groups are the two it always had. */
function groupsOf(checked: CheckedRequest, datasets: Dataset[], skipUnpublished: boolean): LoadGroup[] {
  const tf = checked.timeframe, own = isIntradayTf(tf) ? { timeframe: tf } : {};
  return [{ tickers: [INDEX_TICKER], datasets: ['price'], ...own },
    { tickers: checked.tickers, datasets, skipUnpublished, brokerColumns: checked.columns, ...own },
    // EXEC-ALPHA-SMI-MTF: a daily run loads the frames its formulas' timeframe parameters name (the stocks' only)
    ...checked.frames.map(f => ({ tickers: isIntradayTf(tf) ? [INDEX_TICKER, ...checked.tickers] : checked.tickers, datasets: [] as Dataset[], timeframe: f.timeframe, frame: true, skipUnpublished: true }))];
}
/** The market data of what was loaded: a daily request's as it always was; an intraday request's on its bars (IHSG's
    as the calendar and the benchmark, with its daily and higher bars as ihsg_frames), each stock with its daily bars
    and its higher timeframes' bars (absent where not published: TIMEFRAME_UNAVAILABLE in the engine). */
function marketOf(loaded: Loaded, checked: CheckedRequest, classification: Record<string, string>): { market: MarketData; stocks: LoadedTicker[] } {
  const tf = checked.timeframe, intraday = isIntradayTf(tf), ihsgT = loaded.tickers.get(INDEX_TICKER) as LoadedTicker;
  const stocks = checked.tickers.filter(t => loaded.tickers.has(t)).map(t => loaded.tickers.get(t) as LoadedTicker);
  const higher = (ticker: string) => Object.fromEntries(checked.frames
    .map(f => [f.timeframe, loaded.frames.get(frameKey(ticker, f.timeframe))?.intraday?.series] as const).filter(([, x]) => x)) as Record<string, PriceSeries>;
  const own = (t: LoadedTicker): PriceSeries => {
    const x = t.intraday?.series;
    if (!x) throw new DataError('DATA_MISSING', `No ${tf} bars are published for ${t.ticker}.`, `${t.ticker}.intraday`);
    return x;
  };
  let market: MarketData;
  if (!intraday) market = { ihsg: ihsgT.prices!, tickers: {}, excluded: loaded.excluded, classification };
  else {
    const bpy = ihsgT.intraday?.bars_per_year;
    if (!bpy) throw new DataError('DATA_INTEGRITY', `terminal-api gives IHSG's ${tf} bars no bars a year.`, `${INDEX_TICKER}.intraday`);
    market = { ihsg: own(ihsgT), tickers: {}, excluded: loaded.excluded, classification, timeframe: tf, bars_per_year: bpy,
      ihsg_frames: { [DAILY]: ihsgT.prices!, ...higher(INDEX_TICKER) } };
  }
  for (const t of stocks) {
    const d: TickerData = { prices: intraday ? own(t) : t.prices!, corporate_actions: t.corporate_actions ?? [], ...(t.flow ? { flow: t.flow } : {}),
      ...(t.broker_columns ? { broker: t.broker_columns } : {}), ...(t.broker_basis ? { basis: t.broker_basis } : {}),
      ...(t.trade_flow ? { trade: t.trade_flow } : {}) };          // EXEC-TRADE-FLOW-IND (without a session: none is published for it, the run's FLOW_COVERAGE)
    if (intraday) { d.daily = t.prices!; d.frames = higher(t.ticker) }
    else if (checked.frames.length) d.frames = higher(t.ticker);   // EXEC-ALPHA-SMI-MTF: read by the formulas only
    market.tickers[t.ticker] = d;
  }
  return { market, stocks };
}

/** POST /v1/validate's checks against the published data (lead decision 2026-10-26), in the job's order and with its
    codes, fields and messages, on terminal-api's manifests only: /bundle grants files (terminal-api counts them in the
    subscriber's quota and writes an audit row) and is never asked here, and no file is read. FLOW_DATA_THROUGH when
    the request reads the broker files: the request's tickers' manifests, then the other stocks' until one reaches
    period.to (the job's rule on the catalog's flow.data_through). PERIOD_AFTER_DATA on IHSG's manifest: the newest
    row of its price files (terminal.ts manifest last_bar), the bar the job reads last from the same rows, unless the
    publisher wrote a last row without its four prices, which the job drops (datafile.ts priceSeries): then the job,
    which checks both again on the data it reads, refuses what this check let through, never the other way round. */
export async function checkPublished(request: BacktestRequest, checked: CheckedRequest, refs: Refs, env: CheckEnv): Promise<void> {
  const to = request.period.to;
  const own = new Set(checked.tickers);
  if (checked.brokerDays) await checkFlowThrough([], [checked.tickers, stocksOf(refs.tickers).filter(t => !own.has(t))], to, env);
  if (isIntradayTf(checked.timeframe)) { checkAfterData(await checkTimeframes(checked, env.client), to); return }
  const last = (await env.client.manifest(INDEX_TICKER)).last_bar;
  if (last === null) throw new DataError('DATA_MISSING', `No price file is published for ${INDEX_TICKER}.`, `${INDEX_TICKER}.price`);
  checkAfterData(last, to);
}

/** The run's context besides the request: the prior trials (edge-bff), the rights (P4-P5: from the session; none
    when absent, fail closed), and the plan's items and limits (Phase 3b, access.ts: absent, every item and the worker's
    own limits; the HTTP layer sets them from context.allow and context.limits, internal calls leave them out). */
export interface RunContext extends Pick<JobContext, 'prior_trials' | 'owner_trials'> { rights?: readonly string[]; allow?: Allow; limits?: PlanLimits; served?: readonly string[] }
/** The run's environment with the worker's limits lowered to the plan's (each the smaller). */
const withPlan = (env: RunEnv, limits: PlanLimits | undefined): RunEnv =>
  limits && Object.keys(limits).length ? { ...env, config: { ...env.config, limits: applyLimits(env.config.limits, limits) } } : env;
export async function runJob(request: unknown, context: RunContext, refs: Refs, env: RunEnv, hooks: RunHooks = {}): Promise<BacktestResult> {
  env = withPlan(env, context.limits);
  const now = env.now ?? (() => performance.now()), t0 = now();
  const stop = () => { if (hooks.shouldStop?.()) throw new Cancelled() };
  const report = (phase: JobProgress['phase'], done: number, total: number) => hooks.progress?.({ phase, done, total });
  const { limits } = env.config;

  /* 1. loading */
  report('loading', 0, 0);
  const checked = checkRequest(request, refs, env.config, new Set(context.rights ?? []), context.allow);
  const q = canonicalRequest(request as BacktestRequest), single = q.mode === 'single', { from, to } = q.period;
  const datasets: Dataset[] = [...(checked.broker ? ['price', 'events', 'broker'] : ['price', 'events']) as Dataset[], ...(checked.trade ? ['trade_flow'] as Dataset[] : [])];
  const field = single ? 'single.ticker' : 'portfolio.tickers', intraday = isIntradayTf(checked.timeframe);
  if (intraday) await checkTimeframes(checked, env.client);
  const loaded = await loadMarket(env.client, groupsOf(checked, datasets, !single),
    limits, field, env.config.terminal.concurrency, {
      shouldStop: hooks.shouldStop, progress: (d, t) => report('loading', d, t),
      planned: checked.brokerDays ? b => flowThroughOf(new Map([...b].filter(([t]) => t !== INDEX_TICKER)), to, refs, env, hooks.shouldStop) : undefined,
    });
  const { market, stocks } = marketOf(loaded, checked, classificationOf(refs));
  const ihsgLast = dayOf(lastOf(market.ihsg.dates));      // a day (an intraday run: its last session)
  checkAfterData(ihsgLast, to);
  if (single) checkPriceRange(stocks[0], from, to, market.tickers[stocks[0].ticker].prices);
  const dataThrough = [ihsgLast, ...stocks.map(t => dayOf(lastOf(market.tickers[t.ticker].prices.dates)))].sort();
  stop();

  /* 2-3. signals and backtest: engine.ts counts the tickers first, then the calendar days */
  const ctx = prepare(market), nT = stocks.length;
  const ledger = run(ctx, q, { shouldStop: hooks.shouldStop, progress: (done, total) => done < nT ? report('signals', done, nT) : report('backtest', done - nT, total - nT) });
  stop();

  /* 4. sensitivity (the hashes read the request's hash form, canonical.ts: the same strategy written two ways is one
     trial, EXEC-BACKTEST-REVAMP K7 a; a grammar condition's cell whose threshold or setting the Screener's validation
     refuses is not run; a yes/no condition varies the first numeric setting one of whose columns changes its signal on
     this run's data, EXEC-SENSITIVITY-FLAGS and its re-check of 2026-11-25: engine.ts columnMoves, which buildResult
     plans with too) */
  const variant_hash = await variantHash(hashForm(q));
  // UD666: a condition on an indicator the account has the public face of varies none of its settings: the grid takes the next axis
  const measured = columnMoves(ctx, q, hooks.shouldStop), served = context.served ?? [];
  const moves: typeof measured = (run, column) => !reads(run, served) && measured(run, column);
  const plan = sensitivityPlan(q, gridAccepts, moves);
  let sensitivity: ResultInput['sensitivity'] = null;
  if (plan) {
    const runs = new Map<string, CellRun>([[variant_hash, { ledger, variant_hash }]]);   // a cell equal to the run is the run
    const total = plan.requests.flat().filter(Boolean).length;
    let done = 0;
    report('sensitivity', 0, total);
    const cells: (CellRun | null)[][] = [];
    for (const row of plan.requests) {
      const out: (CellRun | null)[] = [];
      for (const cq of row) {
        if (!cq) { out.push(null); continue }
        stop();
        const h = await variantHash(hashForm(cq));
        let c = runs.get(h);
        if (!c) { c = { ledger: run(ctx, cq, { shouldStop: hooks.shouldStop }), variant_hash: h }; runs.set(h, c) }
        out.push(c);
        report('sensitivity', ++done, total);
      }
      cells.push(out);
    }
    const { requests: _requests, ...axes } = plan;
    sensitivity = { ...axes, cells };                  // null exactly where the plan has no request
  }
  stop();

  /* 5. statistics, tables, trials, Monte Carlo */
  const data_version = await versionOf(loaded, checked.columns, market.classification ?? {});
  const [lineage_key, request_hash] = await Promise.all([
    lineageKey(lineageForm(q)), requestHash(hashForm(q), { engine_version: env.versions.engine_version, registry_version: env.versions.registry_version, data_version })]);
  if (q.robustness.monte_carlo_runs > 0) report('monte_carlo', 0, q.robustness.monte_carlo_runs);
  else report('finalizing', 0, 1);
  const result = buildResult({
    request: q, ledger,
    versions: { engine_version: env.versions.engine_version, registry_version: env.versions.registry_version, data_version, data_through: lastOf(dataThrough) },
    tickers: single ? [...checked.tickers] : ledger.per_ticker_signals.map(t => t.ticker), prior_trials: context.prior_trials, ...(context.owner_trials ? { owner_trials: context.owner_trials } : {}), variant_hash, lineage_key, request_hash, sensitivity, grid_accepts: gridAccepts, grid_moves: moves, duration_ms: 0,
  });
  stop();
  report('finalizing', 0, 1);
  stop();                                             // compute.ts checks once more after packing the result
  result.meta.duration_ms = Math.round(now() - t0);   // after buildResult, so the duration covers the whole computation
  return result;
}

/** The run's data_version: datafile.ts dataVersion over every file read and, when a grammar Flow condition reads the
    broker rows (their columns), the brokers' classification it reads (FL34, the class: scopes): a relabelled broker list
    is new data for the same files, so it is a new data_version and a new request hash (Stage C F7, ERRORS M458). Other
    runs keep the version of their files. */
async function versionOf(loaded: { files: readonly { ticker: string; dataset: string; sha256: string }[]; data_version: string }, columns: boolean, classification: Record<string, string>): Promise<string> {
  if (!columns) return loaded.data_version;
  const sha256 = crypto.createHash('sha256').update(canonicalJson(classification)).digest('hex');
  return dataVersion([...loaded.files, { ticker: 'REFERENCE', dataset: 'broker_classification', sha256 }]);
}

/** The brokers' classification of the reference list (IDX_Broker_Profile; today's labels, used on every date: user
    decision 5, 2026-11-15), for FL34 and the class: broker scopes of the Flow indicators. */
const classificationOf = (refs: Refs): Record<string, string> =>
  Object.fromEntries(refs.brokers.filter(b => typeof b.classification === 'string' && b.classification).map(b => [b.code, b.classification as string]));

/** A sensitivity cell's condition (its threshold or, for a yes/no condition, its setting; EXEC-SENSITIVITY-FLAGS) the
    grammar's validation accepts (a grammar condition; the others are checked by the plan itself, robustness.ts
    accepted). buildResult plans the grid with the same check (ResultInput.grid_accepts). */
export function gridAccepts(c: Condition): boolean {
  if (c.kind !== 'test') return true;
  try { checkTest(c, 'cell'); return true }
  catch (e) { if (e instanceof ValidationError) return false; throw e }
}

/** The portfolio table's entry signals before a run (no backtest, no trial): each picked stock's entry events on its
    own bars inside the period, as the backtest counts them (signals.ts previewRow), with the run's checks and
    exclusions (lead decision 2026-10-26: a preview never fails where the matching run succeeds): a ticker without
    published files (load.ts skipUnpublished) or whose own data cannot serve the strategy (signals.ts EXCLUDED_CODES)
    is left out and listed in the warning TICKERS_EXCLUDED, none left is UNIVERSE_EMPTY, and a preview that reads the
    broker files is held to FLOW_DATA_THROUGH. */
export async function runSignals(request: unknown, refs: Refs, env: RunEnv, hooks: RunHooks = {}, context: Pick<RunContext, 'rights' | 'allow' | 'limits'> = {}): Promise<SignalsPreview> {
  env = withPlan(env, context.limits);
  const stop = () => { if (hooks.shouldStop?.()) throw new Cancelled() };
  const checked = checkSignalsRequest(request, refs, env.config, new Set(context.rights ?? []), context.allow);
  const q = request as SignalsPreviewRequest;
  // IHSG's prices too, as a run loads them: a grammar condition may compare with the index (vs_index), and a preview
  // never fails where the matching run succeeds (EXEC-BACKTEST-REVAMP P2)
  if (isIntradayTf(checked.timeframe)) await checkTimeframes(checked, env.client);
  const datasets: Dataset[] = [...(checked.columns ? ['price', 'broker', 'events'] : checked.broker ? ['price', 'broker'] : ['price']) as Dataset[], ...(checked.trade ? ['trade_flow'] as Dataset[] : [])];
  const loaded = await loadMarket(env.client, groupsOf(checked, datasets, true), env.config.limits, 'tickers',
    env.config.terminal.concurrency, {
      shouldStop: hooks.shouldStop, progress: (d, t) => hooks.progress?.({ phase: 'loading', done: d, total: t }),
      planned: checked.brokerDays ? b => flowThroughOf(new Map([...b].filter(([t]) => t !== INDEX_TICKER)), q.period.to, refs, env, hooks.shouldStop) : undefined,
    });
  const classification = classificationOf(refs), { market } = marketOf(loaded, checked, classification);
  const req = { entry: q.entry }, active = requestConditions(req), rows: SignalsPreview['rows'] = [], excluded = [...loaded.excluded];
  let done = 0, detail: PreviewDetail | undefined;
  for (const ticker of checked.tickers) {
    stop();
    const d = market.tickers[ticker];
    if (d) {
      // the run's one way to build a stock's Calc (engine.ts tickerCalc), so a preview reads what the run reads
      const { calc } = tickerCalc(market, ticker, d, 'tickers'), dates = d.prices.dates;
      const row = unlessLeftOut(ticker, excluded, () => previewRow(calc, dates, req, q.period.from, q.period.to, active));
      if (row) rows.push({ ticker, ...row });
      if (q.detail?.ticker === ticker) detail = previewDetail(calc, ticker, dates, q);
    }
    hooks.progress?.({ phase: 'signals', done: ++done, total: checked.tickers.length });
  }
  // UNIVERSE_EMPTY when none is left; Stage D (D6): a preview that asks a detail answers with every stock left out in
  // TICKERS_EXCLUDED instead, so the chart can say why its stock has no tracks (detail.error)
  let left;
  try { left = leftOut(excluded, rows.length, 'tickers', 'preview') }
  catch (e) { if (!(q.detail && e instanceof ValidationError && e.code === 'UNIVERSE_EMPTY')) throw e; left = allLeftOut(excluded) }
  return { data_version: await versionOf(loaded, checked.columns, classification), rows, warnings: left ? [left] : [], ...(detail ? { detail } : {}) };
}

/** TICKERS_EXCLUDED with every picked stock (a preview with a detail; leftOut's own words for the others) */
function allLeftOut(excluded: readonly Exclusion[]): Warning {
  const xs = [...excluded].sort((a, b) => byTicker(a.ticker, b.ticker)), one = xs.length === 1;
  return { code: 'TICKERS_EXCLUDED', count: xs.length, tickers: xs.map(x => x.ticker), reasons: xs.map(x => ({ ...x })),
    message: `${one ? 'The picked stock was' : `All ${xs.length} picked stocks were`} left out of this preview because ${one ? 'its' : 'their'} own data cannot serve the strategy.` };
}

/** Stage D (D6): the detail ticker's condition tracks over its own bars inside the period, with the preview's rules
    (signals.ts periodSignals `portfolio`: a condition without a value on those bars is false; the ticker's data that
    cannot serve the strategy is the detail's error, the code a run leaves the stock out with). */
function previewDetail(calc: Calc, ticker: string, dates: readonly string[], q: SignalsPreviewRequest): PreviewDetail {
  const req = { entry: q.entry, ...(q.detail?.exit_signals ? { exit: { signals: q.detail.exit_signals } } : {}) };
  const none = { ticker, from: null, to: null, conditions: [], exit_conditions: [], entry: emptyTrack(), exit: emptyTrack() };
  try {
    const { first, last, sig } = periodSignals(calc, dates, req as never, requestConditions(req as never), q.period.from, q.period.to, true);
    if (!sig) return none;
    const bar = new Int32Array(dates.length).fill(-1);
    for (let j = first; j <= last; j++) bar[j] = j - first;
    const m = { bar, first, last } as unknown as BarMap;
    return { ticker, from: dates[first], to: dates[last],
      conditions: sig.entryConditions.map(x => ({ condition_id: x.id, track: track(x.s, m) })),
      exit_conditions: sig.exitConditions.map(x => ({ condition_id: x.id, track: track(x.s, m) })),
      entry: track(sig.entry, m), exit: track(sig.exit, m) };
  } catch (e) {
    if (!(e instanceof ValidationError) || !EXCLUDED_CODES.includes(e.code)) throw e;
    return { ...none, error: { code: e.code, ...(e.field ? { field: e.field } : {}), message: e.message } };
  }
}
