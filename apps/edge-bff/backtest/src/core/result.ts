/* The backtest result (contract.ts BacktestResult) from an engine run's ledger: every number the page shows, computed
   as backtest.html computes it in run() (section 10: vals, st, bst, the OOS cut, in- and out-of-sample statistics,
   the trade split, the grid, the trials) and in its renderers (section 11: monthly heatmap, annual bars, weekday bars,
   rolling Sharpe, drawdown table, exit reasons, P&L by stock, streaks, Monte Carlo legends), so the page only formats.
   tests/result.test.ts checks the tables against hand-computed ledgers and against the page's own arithmetic
   (tests/stats-oracle.mjs). Nothing non-finite leaves: '—' on the page is null here, an infinite profit factor 'inf',
   and assertFiniteJson refuses a result that would still carry NaN or ±Infinity.
   Pure module: no DOM and no Node API. */
import { OWNER_TRIAL_DAYS } from './contract.ts';
import type { AnnualRow, BacktestRequest, BacktestResult, DrawdownPeriod, ExitReason, MonthlyRow, Sensitivity, SensitivityCell, Trade, Warning, WeekdayRow } from './contract.ts';
import type { Ledger, LedgerTrade, ResultInput } from './ledger.ts';
import { finiteOrNull, mean, quant, sd, seriesStats, skew, toSeriesStats, toTradeStats, tradeStats } from './stats.ts';
import { cellStats, deflatedSharpe, distinctResults, monteCarlo, monteCarloScale, sensitivityPlan, trialSet, trialSharpe } from './robustness.ts';
import type { RunVariant } from './robustness.ts';
import { dayOf, isIntradayKey } from './timekey.ts';

const ROLL = 126;   // the page's rolling-Sharpe window (6 months of trading days); an intraday run's: half its bars a year

/** Throws on anything JSON cannot carry exactly: NaN, ±Infinity, undefined inside an array, typed arrays (they
    serialise as objects), functions, bigints. `undefined` object properties are allowed (JSON leaves them out). */
export function assertFiniteJson(value: unknown, path = 'result'): void {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return;
  if (typeof value === 'number') { if (!Number.isFinite(value)) throw new Error(`${path} is ${value}, which JSON cannot carry`); return }
  if (typeof value !== 'object') throw new Error(`${path} is a ${typeof value}, which JSON cannot carry`);
  if (ArrayBuffer.isView(value)) throw new Error(`${path} is a typed array; the wire needs a plain array`);
  if (Array.isArray(value)) { for (let i = 0; i < value.length; i++) { if (value[i] === undefined) throw new Error(`${path}[${i}] is undefined`); assertFiniteJson(value[i], `${path}[${i}]`) } return }
  for (const [k, v] of Object.entries(value)) if (v !== undefined) assertFiniteJson(v, `${path}.${k}`);
}

function checkLedger(L: Ledger): void {
  const n = L.dates.length;
  if (n < 1) throw new Error('ledger: the result calendar is empty');
  // EXEC-MULTI-TIMEFRAME (UD175 B): an intraday run records the bars a year its statistics used
  if (isIntradayKey(L.dates[0]) !== (L.bars_per_year !== undefined)) throw new Error(`ledger: ${L.bars_per_year === undefined ? 'an intraday run has no bars_per_year' : 'a daily run has a bars_per_year'}`);
  if (L.bars_per_year !== undefined && !(Number.isFinite(L.bars_per_year) && L.bars_per_year > 0)) throw new Error(`ledger: bars_per_year ${L.bars_per_year} is not a number above 0`);
  for (const [k, a] of [['equity', L.equity], ['exposure', L.exposure], ['benchmark_close', L.benchmark_close]] as const)
    if (a.length !== n) throw new Error(`ledger: ${k} has ${a.length} values for ${n} calendar days`);
  // the page scales the benchmark by its first close and divides consecutive values: every day needs a close
  L.benchmark_close.forEach((c, k) => { if (!(typeof c === 'number' && Number.isFinite(c) && c > 0)) throw new Error(`ledger: the benchmark ${L.benchmark.ticker} has no close on or before ${L.dates[k]}`) });
  for (const t of L.trades) for (const k of ['signal_bar', 'entry_bar', 'exit_bar'] as const)
    if (!(Number.isInteger(t[k]) && t[k] >= 0 && t[k] < n)) throw new Error(`ledger: ${t.ticker} trade ${k} ${t[k]} is outside the calendar`);
}

/* ---- tabOverview: monthly heatmap and annual bars ---------------------------------------------------------------- */
/* Per month the page keeps s = the value before the month's first day (or the first value), e = the month's last
   value, and the same for the benchmark; a month's return is e / s - 1, the heatmap's year total compounds the months,
   the annual bars divide the year's last value by the value before its first day. */
function calendarTables(dates: string[], vals: number[], bench: number[], T: readonly LedgerTrade[]): { monthly: MonthlyRow[]; annual: AnnualRow[] } {
  const m = new Map<string, { s: number; e: number; bs: number; be: number }>();
  vals.forEach((v, k) => { const ym = dates[k].slice(0, 7); let o = m.get(ym); if (!o) { o = { s: k ? vals[k - 1] : v, e: v, bs: k ? bench[k - 1] : bench[0], be: bench[k] }; m.set(ym, o) } o.e = v; o.be = bench[k] });
  const years = [...new Set([...m.keys()].map(k => k.slice(0, 4)))];
  const monthly: MonthlyRow[] = [], annual: AnnualRow[] = [];
  for (const y of years) {
    let yr = 1; const ms: [number, number][] = [];
    for (let k = 0; k < 12; k++) {
      const e = m.get(`${y}-${String(k + 1).padStart(2, '0')}`);
      if (!e) continue;
      const r = e.e / e.s - 1, br = e.be / e.bs - 1; yr *= 1 + r; ms.push([k + 1, r]);
      monthly.push({ year: +y, month: k + 1, ret: r, benchmark_ret: br, ytd: yr - 1 });
    }
    const best = ms.reduce((a, b) => b[1] > a[1] ? b : a, ms[0]), worst = ms.reduce((a, b) => b[1] < a[1] ? b : a, ms[0]), up = ms.filter(x => x[1] > 0).length;
    // annual bars: the heatmap's year benchmark (last month's be / first month's bs) is the same division
    let a = -1, b = -1; for (let k = 0; k < dates.length; k++) if (dates[k].startsWith(y)) { if (a < 0) a = k; b = k }
    const s0 = a ? vals[a - 1] : vals[0], b0 = a ? bench[a - 1] : bench[0];
    let pk = s0, mdd = 0; for (let k = a; k <= b; k++) { pk = Math.max(pk, vals[k]); mdd = Math.min(mdd, vals[k] / pk - 1) }
    const tr = T.filter(t => dates[t.exit_bar].startsWith(y));
    annual.push({
      year: +y, ret: vals[b] / s0 - 1, benchmark_ret: bench[b] / b0 - 1, max_drawdown: mdd, trades_closed: tr.length,
      win_rate: tr.length ? tr.filter(t => t.return > 0).length / tr.length : null,
      months_compound: yr - 1, best_month: { month: best[0], ret: best[1] }, worst_month: { month: worst[0], ret: worst[1] },
      positive_months: up, months: ms.length,
    });
  }
  return { monthly, annual };
}

/* ---- tabReturns: weekday bars, rolling Sharpe ------------------------------------------------------------------- */
/** An intraday run's values as one per session, its last (the weekday table is a table of days; EXEC-MULTI-TIMEFRAME). */
function sessionValues(dates: string[], vals: number[]): { dates: string[]; vals: number[] } {
  const d: string[] = [], v: number[] = [];
  for (let k = 0; k < dates.length; k++) { const day = dayOf(dates[k]); if (d.length && d[d.length - 1] === day) v[v.length - 1] = vals[k]; else { d.push(day); v.push(vals[k]) } }
  return { dates: d, vals: v };
}
function weekdays(allDates: string[], allVals: number[]): WeekdayRow[] {
  const { dates, vals } = allDates.length && isIntradayKey(allDates[0]) ? sessionValues(allDates, allVals) : { dates: allDates, vals: allVals };
  const dow = dates.map(d => new Date(dayOf(d)).getUTCDay());   // the page: new Date('YYYY-MM-DD') is UTC midnight; an intraday key by its session (timekey.ts)
  return ([1, 2, 3, 4, 5] as const).map(d => {
    const rr: number[] = []; for (let k = 1; k < vals.length; k++) if (dow[k] === d) rr.push(vals[k] / vals[k - 1] - 1);
    let best = -Infinity, worst = Infinity; for (const x of rr) { best = Math.max(best, x); worst = Math.min(worst, x) }
    return { weekday: d, mean: mean(rr), median: rr.length ? quant(rr, .5) : null, positive_share: rr.filter(x => x > 0).length / (rr.length || 1), days: rr.length,
      best: rr.length ? best : null, worst: rr.length ? worst : null };
  });
}
/* roll[k] uses the 126 returns before return k (slice(k-126, k): the current return is not in its own window); the
   tooltip's 6-month return compounds the same window; the share above 1 counts the finite points. An intraday run
   (perYear given): the window is half its bars a year, annualised with them, from running sums (the page's loop reads
   each window again: a 5m year is about 7,500 bars a window). */
function rolling(r: number[], perYear?: number) {
  const roll: (number | null)[] = [], ret: (number | null)[] = [];
  let above = 0, finite = 0;
  if (perYear !== undefined) {
    const W = Math.max(2, Math.round(perYear / 2)), s1 = [0], s2 = [0], lg = [0];
    for (const x of r) { s1.push(s1[s1.length - 1] + x); s2.push(s2[s2.length - 1] + x * x); lg.push(lg[lg.length - 1] + Math.log1p(x)) }
    for (let k = 0; k < r.length; k++) {
      if (k < W) { roll.push(null); ret.push(null); continue }
      const m = (s1[k] - s1[k - W]) / W, v2 = Math.max(0, (s2[k] - s2[k - W] - W * m * m) / (W - 1)), sdv = Math.sqrt(v2);
      const v = sdv > 1e-15 ? m / sdv * Math.sqrt(perYear) : 0;
      roll.push(v); ret.push(Math.expm1(lg[k] - lg[k - W])); finite++; if (v >= 1) above++;
    }
    return { roll, ret, above: finite ? above / finite : null };
  }
  for (let k = 0; k < r.length; k++) {
    if (k < ROLL) { roll.push(null); ret.push(null); continue }
    const s = r.slice(k - ROLL, k), v = sd(s) ? mean(s) / sd(s) * Math.sqrt(252) : 0;
    let p = 1; for (const x of s) p = p * (1 + x);
    roll.push(v); ret.push(p - 1); finite++; if (v >= 1) above++;
  }
  return { roll, ret, above: finite ? above / finite : null };
}

/* ---- tabRisk: ddTable -------------------------------------------------------------------------------------------- */
/* A drawdown starts at the last value at or above every earlier one (the peak), its trough is the lowest value before
   the first value at or above the peak again (the recovery); still open at the end = recovery null, days counted to
   the last day. Deepest first (a stable sort keeps equal depths in time order), five rows. */
function drawdowns(v: number[]): DrawdownPeriod[] {
  const out: { s: number; t: number; e: number | null; d: number }[] = [];
  let pk = 0, inDD = false, st = 0, trough = 0;
  for (let k = 1; k < v.length; k++) {
    if (v[k] >= v[pk]) { if (inDD) { out.push({ s: st, t: trough, e: k, d: v[trough] / v[st] - 1 }); inDD = false } pk = k }
    else { if (!inDD) { inDD = true; st = pk; trough = k } if (v[k] < v[trough]) trough = k }
  }
  if (inDD) out.push({ s: st, t: trough, e: null, d: v[trough] / v[st] - 1 });
  out.sort((a, b) => a.d - b.d);
  return out.slice(0, 5).map(d => ({ peak: d.s, trough: d.t, recovery: d.e, depth: d.d, bars: (d.e ?? v.length - 1) - d.s }));
}

/* ---- tabTrades: exit reasons, per ticker, streaks; the trade list ------------------------------------------------ */
function groupBy<K>(T: readonly LedgerTrade[], key: (t: LedgerTrade) => K): Map<K, LedgerTrade[]> {
  const g = new Map<K, LedgerTrade[]>();
  for (const t of T) { const k = key(t); const a = g.get(k); if (a) a.push(t); else g.set(k, [t]) }
  return g;
}
const sumPnl = (T: readonly LedgerTrade[]) => T.reduce((s, t) => s + t.pnl_idr, 0);

function exitReasons(T: readonly LedgerTrade[]): BacktestResult['tables']['exit_reasons'] {
  return [...groupBy(T, t => t.exit_reason)].map(([reason, tt]: [ExitReason, LedgerTrade[]]) => ({
    reason, trades: tt.length, wins: tt.filter(t => t.return > 0).length, avg_return: mean(tt.map(t => t.return)),
    pnl_idr: sumPnl(tt), avg_bars: mean(tt.map(t => t.bars_held)),
  }));
}

/* the page's signals table (trades, wins, P&L per ticker; ticker order from the engine) plus the P&L-by-stock
   tooltip (average return, share of the total P&L with the page's `|| 1`) */
function perTicker(L: Ledger): BacktestResult['tables']['per_ticker'] {
  const by = groupBy(L.trades, t => t.ticker), total = sumPnl(L.trades) || 1, known = new Set(L.per_ticker_signals.map(r => r.ticker));
  for (const tk of by.keys()) if (!known.has(tk)) throw new Error(`ledger: ${tk} has trades but no row in per_ticker_signals`);
  return L.per_ticker_signals.map(r => {
    const tr = by.get(r.ticker) ?? [], pnl = sumPnl(tr);
    return { ticker: r.ticker, entry_signals: r.entry_signals, last_signal: r.last_signal, trades: tr.length, wins: tr.filter(t => t.return > 0).length, pnl_idr: pnl,
      avg_return: tr.length ? mean(tr.map(t => t.return)) : null, pnl_share: tr.length ? pnl / total : null };
  });
}

/** Contract trades in ledger order. trade_id n = the trade's place among its ticker's trades by entry (1 = first);
    streak = its place in the current run of wins or losses, streak_length = that run's length (page tabTrades). */
function trades(L: Ledger): Trade[] {
  const T = L.trades, d = L.dates;
  const ord = new Array<number>(T.length), byTk = new Map<string, number[]>();
  T.forEach((t, i) => { const a = byTk.get(t.ticker); if (a) a.push(i); else byTk.set(t.ticker, [i]) });
  for (const idx of byTk.values()) idx.sort((a, b) => T[a].entry_bar - T[b].entry_bar || a - b).forEach((i, k) => { ord[i] = k + 1 });
  let run = 0, prev: boolean | null = null;
  const pos = T.map(t => { const w = t.return > 0; run = w === prev ? run + 1 : 1; prev = w; return run });
  const len = pos.slice();                                   // the page's forward scan, as one backward pass
  for (let i = pos.length - 2; i >= 0; i--) if (pos[i + 1] > pos[i]) len[i] = len[i + 1];
  return T.map((t, i) => ({
    trade_id: `${t.ticker}-${d[t.entry_bar]}-${ord[i]}`,
    ticker: t.ticker, signal_date: d[t.signal_bar], signal_event: t.signal_event,
    entry_date: d[t.entry_bar], entry_price: t.entry_price, exit_date: d[t.exit_bar], exit_price: t.exit_price,
    exit_reason: t.exit_reason, exit_phase: t.exit_phase, shares: t.shares, lots: t.shares / 100, bars_held: t.bars_held,
    cost_idr: t.cost_idr, proceeds_idr: t.proceeds_idr, pnl_idr: t.pnl_idr, return: t.return, mae: t.mae, mfe: t.mfe,
    initial_stop: t.initial_stop, initial_target: t.initial_target, initial_risk_pct: t.initial_risk_pct,
    entry_condition_ids: [...t.entry_condition_ids],
    flags: { corporate_actions: t.flags.corporate_actions.map(c => ({ ...c })), stop_and_target_same_bar: t.flags.stop_and_target_same_bar, stale_mark: t.flags.stale_mark,
      // EXEC-PRICE-DISTORTION (re-check 2026-11-25, agents_20261125-backtest D2: the ledger's flags were dropped here, so no
      // badge reached the page)
      ...(t.flags.distortions ? { distortions: t.flags.distortions.map(x => ({ ...x })) } : {}) },
    streak: pos[i], streak_length: len[i],
  }));
}

/* ---- sensitivity ------------------------------------------------------------------------------------------------- */
const same = (a: readonly unknown[], b: readonly unknown[]) => a.length === b.length && a.every((x, i) => Object.is(x, b[i]));

/** The grid from the cells' runs; the axes must be the request's own plan (robustness.ts sensitivityPlan, with the
    checks the run planned it with, `grid_accepts` and `grid_moves`), and a cell is null exactly where the plan has no
    request (a threshold or setting the condition refuses). Each cell's run is added to `runs` (its variant and its
    equity, for the trials: distinctResults). */
function sensitivity(input: ResultInput, runs: { variant: RunVariant; equity: readonly number[] }[]): Sensitivity | null {
  const plan = sensitivityPlan(input.request, input.grid_accepts, input.grid_moves), s = input.sensitivity;
  if (!plan && !s) return null;
  if (!plan || !s) throw new Error(plan ? 'result: the request has a sensitivity grid but the run sent no cells' : 'result: sensitivity cells sent for a request without a grid');
  for (const k of ['condition_id', 'y_key', 'base_x', 'base_y'] as const) if (!Object.is(plan[k], s[k])) throw new Error(`result: sensitivity ${k} ${String(s[k])} is not the request's ${String(plan[k])}`);
  for (const k of ['xs', 'xs_display', 'ys', 'ys_display'] as const) if (!same(plan[k], s[k])) throw new Error(`result: sensitivity ${k} differ from the request's grid`);
  const cells: (SensitivityCell | null)[][] = plan.requests.map((row, i) => row.map((req, j) => {
    const c = s.cells[i]?.[j];
    if (!req) { if (c) throw new Error(`result: sensitivity cell [${i}][${j}] has a run but its threshold is refused`); return null }
    if (!c) throw new Error(`result: sensitivity cell [${i}][${j}] is missing`);
    const cell = cellStats(c.ledger);
    runs.push({ variant: { variant_hash: c.variant_hash, sharpe_daily: trialSharpe(cell, c.ledger.bars_per_year), kind: 'sensitivity' }, equity: c.ledger.equity });
    return cell;
  }));
  return { condition_id: plan.condition_id, x_param: plan.x_param, x_field: plan.x_field, x_label: plan.x_label, xs: plan.xs, xs_display: plan.xs_display,
    y_key: plan.y_key, ys: plan.ys, ys_display: plan.ys_display, base_x: plan.base_x, base_y: plan.base_y, cells };
}

/* EXEC-BACKTEST-REVAMP (rules not asked, "Peringatan statistik baru"; ERRORS M457): what the statistics can and cannot
   say about this run, as warnings beside the numbers (the numbers are unchanged):
   - FEW_TRADES: fewer than 30 trades, or fewer than 10 after the out-of-sample cut (then the out-of-sample Sharpe and
     the deflated Sharpe rest on too few returns to trust);
   - OOS_STRADDLE: trades entered before the cut and closed after it (their return mixes both parts);
   - DSR_SAMPLE_RULE: one trial in the line, so the deflated Sharpe takes the variance of the sample, not of trials;
   - ANCHOR_INSIDE_PERIOD: a point-in-time Flow anchor or start after the period's start (the days before it have no
     value), stronger when it is after the out-of-sample cut (the cohort was chosen inside the part it is tested on).
   Not here (needs what edge-bff keeps of earlier variants): whether the out-of-sample window was already seen by an
   earlier variant of the line (OOS_ALREADY_SEEN). */
export const MIN_TRADES = 30, MIN_OOS_TRADES = 10;
function anchorsOf(x: unknown, out: string[] = []): string[] {
  if (Array.isArray(x)) x.forEach(v => anchorsOf(v, out));
  else if (x && typeof x === 'object') {
    const o = x as Record<string, unknown>, p = o.params as Record<string, unknown> | undefined;
    if (o.kind === 'flow' && p) for (const k of ['anchor', 'start']) if (typeof p[k] === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p[k] as string)) out.push(p[k] as string);
    for (const v of Object.values(o)) anchorsOf(v, out);
  }
  return out;
}
export function statWarnings(q: BacktestRequest, T: readonly LedgerTrade[], cutDay: number | null, oos: boolean, trials: number, dates: readonly string[]): Warning[] {
  const out: Warning[] = [];
  const after = oos && cutDay !== null ? T.filter(t => t.entry_bar > cutDay).length : null;
  if (T.length < MIN_TRADES || (after !== null && after < MIN_OOS_TRADES))
    out.push({ code: 'FEW_TRADES', count: T.length, message: `The run has ${T.length} trade${T.length === 1 ? '' : 's'}${after !== null ? `, ${after} of them after the out-of-sample cut` : ''}: below ${MIN_TRADES} (${MIN_OOS_TRADES} out of sample) the Sharpe ratios, the deflated Sharpe and the probabilistic Sharpe rest on too few returns to be relied on.` });
  if (oos && cutDay !== null) {
    const k = T.filter(t => t.entry_bar <= cutDay && t.exit_bar > cutDay).length;
    if (k) out.push({ code: 'OOS_STRADDLE', count: k, message: `${k === 1 ? '1 trade was' : `${k} trades were`} entered before the out-of-sample cut and closed after it: ${k === 1 ? 'its' : 'their'} return mixes the two parts.` });
  }
  if (trials <= 1) out.push({ code: 'DSR_SAMPLE_RULE', message: 'This is the only trial of the strategy line so far, so the deflated Sharpe uses the variance of this run\'s own returns instead of the spread of several trials.' });
  const cutDate = oos && cutDay !== null ? dates[cutDay] : null;
  // the enabled conditions only: a switched-off one is kept by the page but not run (Stage C F10)
  const on = (cs: readonly { enabled?: boolean }[]) => cs.filter(c => c.enabled !== false);
  const late = [...new Set(anchorsOf([on(q.entry.conditions), on(q.exit.signals.conditions)]))].filter(d => d > q.period.from).sort();
  if (late.length) {
    const inOos = cutDate !== null && late.some(d => d > cutDate);
    out.push({ code: 'ANCHOR_INSIDE_PERIOD', count: late.length, message: `A point-in-time Flow condition starts choosing its brokers on ${late.join(', ')}, after the period's start: it has no value before then${inOos ? ', and it starts after the out-of-sample cut, so its brokers are chosen inside the part the strategy is tested on' : ''}.` });
  }
  return out;
}

/* ---- the result ------------------------------------------------------------------------------------------------- */
export function buildResult(input: ResultInput): BacktestResult {
  const q = input.request, L = input.ledger;
  checkLedger(L);
  const n = L.dates.length, dates = L.dates, vals = L.equity, cap0 = q.sizing.capital_idr, T = L.trades;
  // backtest(): the benchmark scaled to the capital on the first day; run(): st, bst, the OOS cut and its splits
  const b0 = L.benchmark_close[0], bench = L.benchmark_close.map(v => v / b0 * cap0);
  // EXEC-MULTI-TIMEFRAME (UD173 B, UD175 B): an intraday run's statistics per bar, annualised with its bars a year
  const bpy = L.bars_per_year;
  const st = seriesStats(vals, bench, bpy), bst = seriesStats(bench, null, bpy);
  const f = q.period.oos_fraction;
  const cut = f ? Math.floor(n * (1 - f)) : n;
  const ins = cut > 20 ? seriesStats(vals.slice(0, cut), bench.slice(0, cut), bpy) : null;
  const oos = f && n - cut > 20 ? seriesStats(vals.slice(cut - 1), bench.slice(cut - 1), bpy) : null;
  const cutDay = cut >= 1 ? cut - 1 : null;                 // page: res.eq[cut-1] ? its day : null
  const tsIn = tradeStats(T.filter(t => cutDay == null || t.entry_bar <= cutDay));
  const tsOut = oos ? tradeStats(T.filter(t => cutDay != null && t.entry_bar > cutDay)) : null;   // shown only with OOS stats

  const runs: { variant: RunVariant; equity: readonly number[] }[] = [{ variant: { variant_hash: input.variant_hash, sharpe_daily: trialSharpe(st, bpy), kind: 'run' }, equity: vals }];
  const grid = sensitivity(input, runs);
  // one trial per distinct result (re-check of ERRORS M558 B-2, 2026-11-25): a cell whose equity the run or an earlier
  // cell gave is the same trial, whatever its hash; a prior entry of a hash this run ran again is replaced either way
  const variants = distinctResults(runs), evaluated = runs.map(r => r.variant.variant_hash);
  const tset = trialSet(input.prior_trials, variants, evaluated);
  // K6 a: the owner's trials across lines (the variants list is complete only after the grid's cells, so after sensitivity())
  const oset = input.owner_trials ? trialSet(input.owner_trials, variants, evaluated) : null;
  const rets = T.map(t => t.return), cal = calendarTables(dates, vals, bench, T), roll = rolling(st.r, bpy);

  const warnings = [...L.warnings, ...statWarnings(q, T, cutDay, oos !== null, tset.total, dates)];
  const result: BacktestResult = {
    schema_version: 1,
    meta: {
      engine_version: input.versions.engine_version, registry_version: input.versions.registry_version,
      data_version: input.versions.data_version, request_hash: input.request_hash, lineage_key: input.lineage_key,
      seed: q.robustness.seed, duration_ms: input.duration_ms, mode: q.mode, tickers: input.tickers,
      benchmark: L.benchmark, data_through: input.versions.data_through, warnings,
      trials: { prior: tset.prior, this_run: tset.this_run, total: tset.total, variants: tset.variants, owner: oset ? { total: oset.total, days: OWNER_TRIAL_DAYS } : null },
      ...(bpy !== undefined ? { timeframe: q.timeframe, bars_per_year: bpy } : {}),
    },
    dates, equity: vals, benchmark: bench, drawdown: st.dd, exposure: L.exposure, daily_returns: st.r,
    oos: { fraction: f, cut, cut_date: cutDay != null ? dates[cutDay] : null },
    stats: { all: toSeriesStats(st), in_sample: ins && toSeriesStats(ins), out_of_sample: oos && toSeriesStats(oos), benchmark: toSeriesStats(bst), exposure_mean: mean(L.exposure) },
    trade_stats: { all: toTradeStats(tradeStats(T)), in_sample: toTradeStats(tsIn), out_of_sample: tsOut && toTradeStats(tsOut) },
    trade_returns: { mean: mean(rets), median: rets.length ? quant(rets, .5) : null, sd: sd(rets), skew: T.length > 3 ? finiteOrNull(skew(rets)) : null },
    tables: {
      monthly: cal.monthly, annual: cal.annual, weekday: weekdays(dates, vals),
      rolling_sharpe_126: roll.roll, rolling_return_126: roll.ret, rolling_sharpe_126_share_above_1: roll.above,
      drawdowns: drawdowns(vals), exit_reasons: exitReasons(T), per_ticker: perTicker(L),
    },
    trades: trades(L),
    events: L.events,
    robustness: {
      monte_carlo: monteCarlo(T, monteCarloScale(q), q.robustness.monte_carlo_runs, q.robustness.seed),
      sensitivity: grid,
      deflated: deflatedSharpe(st, tset.srs, bpy),
      deflated_owner: oset ? deflatedSharpe(st, oset.srs, bpy) : null,
    },
  };
  assertFiniteJson(result);
  return result;
}
