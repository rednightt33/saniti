/* EXEC-MULTI-TIMEFRAME F5: the intraday look-ahead gate on real data (the CI gate, apps/backtest-worker/tests/
   lookahead.test.ts "EXEC-MULTI-TIMEFRAME", runs on synthetic bars whose hours are regular). An intraday run reads, on
   its bar t, only what is known by t's close. For each ticker exported by export.sh (px.json, br.json) and
   export_intraday.py (i_<tf>.json), and IHSG exported the same way (the market calendar), on each base timeframe:
   1. timing, against the exchange's real hours (independent of the engine's rule): for every bar t of the run and
      every frame a condition can read (each higher intraday timeframe, the daily bars, the broker data), the frame bar
      the engine reads must be complete by t's close: an intraday or daily bar when the last bar of the run's
      timeframe inside it has closed (the union of IHSG's and the stock's bars: IHSG has 12:00 bars, a stock 16:05 and
      16:10 ones), a session's broker rows from the first bar of the next session (decision 2A). A bar read earlier
      is a leak; one read later than it could be is counted as a lag (the engine holds a bar to its nominal close, a
      morning 4h bar to 13:00 though the session pauses at 12:00);
   2. values: every condition (its own timeframe, each higher one, the daily bars, the broker data through a Flow
      condition, the grammar and a point-in-time indicator) computed on the whole data and on the data known by the
      close of a bar t (the run's bars up to t, a higher or daily bar from its close as the engine holds it, the broker
      rows of earlier sessions) must give the same value on every bar up to t; the cuts are four fixed ones and the
      bars where a series changes (the CI gate's cuts.ts);
   3. the run as a whole: the same request on the whole data and on the data cut at a session's end gives the same
      ledger (single and portfolio, ranked by foreign net flow and by RSI).
   Read-only, nothing written but the report; exits 1 on a leak or a difference.
     node --experimental-strip-types --no-warnings --import ../../../apps/backtest-worker/loader/register.mjs \
       real_intraday.ts out > report.json        (out/IHSG and out/<TICKER> for each ticker) */
import fs from 'node:fs';
import { conditionSeries } from '../../../apps/edge-bff/backtest/src/core/conditions.ts';
import { ValidationError } from '../../../apps/edge-bff/backtest/src/core/registry.ts';
import { prepare, run, tickerCalc as engineCalc } from '../../../apps/edge-bff/backtest/src/core/engine.ts';
import type { MarketData } from '../../../apps/edge-bff/backtest/src/core/engine.ts';
import { flowData } from '../../../apps/edge-bff/backtest/src/core/flow.ts';
import { onPriceBasis } from '../../../apps/edge-bff/backtest/src/core/datafile.ts';
import type { PriceSeries } from '../../../apps/edge-bff/backtest/src/core/datafile.ts';
import { DAILY, dayOf, plusMinutes, tfMinutes } from '../../../apps/edge-bff/backtest/src/core/timekey.ts';
import { alignIndex, projectSignal } from '../../../apps/edge-bff/backtest/src/core/frames.ts';
import { installBacktestGrammar } from '../../../apps/backtest-worker/src/grammar.ts';
import { brokerColumns, type Row } from '../../../apps/backtest-worker/tests/lookahead/fixture.ts';
import { changeBars, cutsFor } from '../../../apps/edge-bff/screener/tests/core/cuts.ts';

installBacktestGrammar();
type Doc = { columns: string[]; rows: unknown[][] };
const read = (f: string): Doc => JSON.parse(fs.readFileSync(f, 'utf8'));
const OUT = process.argv[2] ?? 'out', TICKERS = (process.env.TICKERS ?? 'BBRI,BBCA,GOTO,COCO').split(',');
/** public.intraday_bars_per_year on dev, 2026-12-10 (252 x IHSG's mean bars a session) */
const BPY: Record<string, number> = { '5m': 15991, '15m': 5649, '1h': 1765, '4h': 504 };
/** the runs checked: the base timeframe, the higher intraday ones its conditions read, the period's first day */
const BASES = [{ tf: '1h', higher: ['4h'], from: '2025-07-01' }, { tf: '15m', higher: ['1h', '4h'], from: '2025-12-01' },
  { tf: '5m', higher: ['15m', '1h'], from: '2026-08-03' }].filter(b => !process.env.BASES || process.env.BASES.split(',').includes(b.tf));

const priceSeries = (ticker: string, doc: Doc): PriceSeries => {
  const T = doc.rows.map(r => String(r[0])), col = (k: number) => doc.rows.map(r => r[k] === null ? null : Number(r[k]));
  return { ticker, dates: T, bars: { O: col(1), H: col(2), L: col(3), C: col(4), V: col(5), T } as never, dropped: 0 };
};
const take = (s: PriceSeries, n: number): PriceSeries => {
  const b = s.bars as unknown as Record<string, unknown[]>;
  return { ticker: s.ticker, dates: s.dates.slice(0, n), bars: Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.slice(0, n)])) as never, dropped: 0 };
};
const files = (dir: string, t: string) => ({
  daily: priceSeries(t, read(`${dir}/px.json`)),
  rows: read(`${dir}/br.json`).rows.map(r => ({ d: String(r[0]), b: String(r[1]), i: String(r[2]), m: String(r[3]), bv: Number(r[4]), sv: Number(r[5]),
    bl: Number(r[6]), sl: Number(r[7]), bf: r[8] === null ? NaN : Number(r[8]), sf: r[9] === null ? NaN : Number(r[9]) })) as Row[],
  tf: Object.fromEntries(['5m', '15m', '1h', '4h'].filter(f => fs.existsSync(`${dir}/i_${f}.json`)).map(f => [f, priceSeries(t, read(`${dir}/i_${f}.json`))])) as Record<string, PriceSeries>,
});
const IHSG = files(`${OUT}/IHSG`, 'IHSG'), STOCKS = Object.fromEntries(TICKERS.map(t => [t, files(`${OUT}/${t}`, t)]));

/** The run's market on base timeframe B from its first key `k0`: everything, or what is known by the close of the
    base key `at` as the engine holds it (frames.ts): a higher bar from min(open + its length, its session's end), a
    daily bar from its session's end, the session's end being the latest close of a base bar of IHSG or the stock that
    day, on the whole data (the exchange's schedule); the broker rows of the sessions before `at`'s. */
function marketAt(B: string, higher: string[], k0: string, tickers: string[], at: string | null): MarketData {
  const len = tfMinutes(B), ends = new Map<string, string>();
  for (const s of [IHSG, ...tickers.map(t => STOCKS[t])]) for (const k of s.tf[B].dates) if (k >= k0) {
    const c = plusMinutes(k, len), d = dayOf(k), was = ends.get(d);
    if (was === undefined || was < c) ends.set(d, c);
  }
  const closeOf = (k: string) => { const c = plusMinutes(k, len), e = ends.get(dayOf(k)); return e !== undefined && e < c ? e : c };
  const limit = at === null ? null : closeOf(at);
  const known = (end: string) => limit === null || end <= limit;
  const cutBase = (s: PriceSeries) => { const x = take(s, s.dates.filter(k => at === null || k <= at).length), i = x.dates.findIndex(k => k >= k0); return i <= 0 ? x : sliceFrom(x, i) };
  const cutTf = (s: PriceSeries, f: string) => take(s, s.dates.filter(k => known(((e, c) => e !== undefined && e < c ? e : c)(ends.get(dayOf(k)), plusMinutes(k, tfMinutes(f))))).length);
  const cutDaily = (s: PriceSeries) => take(s, s.dates.filter(d => d < dayOf(k0) || known(ends.get(d) ?? `${d}~`)).length);
  const tick = (t: string) => {
    const x = STOCKS[t], daily = cutDaily(x.daily), rows = x.rows.filter(r => at === null || r.d < dayOf(at));
    return { prices: cutBase(x.tf[B]), daily, frames: Object.fromEntries(higher.map(f => [f, cutTf(x.tf[f], f)])), corporate_actions: [],
      flow: flowData(rows, daily.dates), broker: onPriceBasis(brokerColumns(rows), []) };
  };
  return { ihsg: cutBase(IHSG.tf[B]), timeframe: B, bars_per_year: BPY[B], classification: {},
    ihsg_frames: { [DAILY]: cutDaily(IHSG.daily), ...Object.fromEntries(higher.map(f => [f, cutTf(IHSG.tf[f], f)])) },
    tickers: Object.fromEntries(tickers.map(t => [t, tick(t)])) } as MarketData;
}
function sliceFrom(s: PriceSeries, i: number): PriceSeries {
  const b = s.bars as unknown as Record<string, unknown[]>;
  return { ticker: s.ticker, dates: s.dates.slice(i), bars: Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.slice(i)])) as never, dropped: 0 };
}

const near = (a: unknown, b: unknown) => {
  const x = typeof a === 'number' && Number.isFinite(a) ? a : null, y = typeof b === 'number' && Number.isFinite(b) ? b : null;
  return x === y || (x !== null && y !== null && Math.abs(x - y) <= 1e-9 * Math.max(1, Math.abs(x)));
};

const conditions = (higher: string[], anchor: string) => [
  { id: 'rsi_cross', kind: 'indicator', indicator: 'I13', params: { length: 14 }, lhs: { type: 'output', output: 'rsi' }, op: 'crosses_above', rhs: { type: 'value', value: 45 } },
  { id: 'breakout', kind: 'price_action', type: 'breakout', params: { length: 20 }, op: 'close_above_high' },
  { id: 'zscore', kind: 'test', test: { kind: 'value', metric: { kind: 'transform', fn: 'zscore', of: { kind: 'price', field: 'close' }, args: { length: 60 } }, op: 'gt', value: 1 } },
  ...higher.map(f => ({ id: `rsi_${f}`, kind: 'indicator', indicator: 'I13', timeframe: f, params: { length: 14 }, lhs: { type: 'output', output: 'rsi' }, op: 'gt', rhs: { type: 'value', value: 50 } })),
  { id: `window_${higher[higher.length - 1]}`, kind: 'test', timeframe: higher[higher.length - 1], test: { kind: 'window', mode: 'at_least', length: 6, count: 2,
    test: { kind: 'value', metric: { kind: 'transform', fn: 'zscore', of: { kind: 'price', field: 'close' }, args: { length: 20 } }, op: 'gt', value: 0.3 } } },
  { id: 'sma_daily', kind: 'test', timeframe: 'daily', test: { kind: 'state', lhs: { kind: 'price', field: 'close' }, op: 'gt', rhs: { kind: 'indicator', indicator: 'I01', output: 'sma', params: { length: 10 } } } },
  { id: 'fnet', kind: 'flow', type: 'fnet', op: 'gt', params: { length: 3 }, value: 0 },
  { id: 'fl11_event', kind: 'test', test: { kind: 'event', within: 2, signal: { lhs: { kind: 'transform', fn: 'zscore', of: { kind: 'flow', metric: 'FL11', params: {} }, args: { length: 10 } }, op: 'crosses_above', rhs: { value: 0 } } } },
  { id: 'fl45_pit', kind: 'test', test: { kind: 'state', lhs: { kind: 'flow', metric: 'FL45', params: { anchor } }, op: 'gt', rhs: { value: 0 } } },
];

/** 1. timing against the real hours: per frame, leaks (a bar read before it is complete) and lags */
function timing(B: string, higher: string[], k0: string, t: string) {
  const md = marketAt(B, higher, k0, [t], null), d = md.tickers[t], { calc } = engineCalc(md, t, d, 'x'), f = calc.meta.frames!;
  const len = tfMinutes(B), keys = d.prices.dates;
  // the union calendar of the base timeframe (IHSG's and the stock's bars) and each bar's close
  const U = [...new Set([...md.ihsg.dates, ...keys])].sort(), close = (k: string) => plusMinutes(k, len);
  const lastIn = (lo: string, hi: string) => { let a = 0, b = U.length; while (a < b) { const m = (a + b) >> 1; if (U[m] < hi) a = m + 1; else b = m } return a > 0 && U[a - 1] >= lo ? U[a - 1] : null };
  const firstFrom = (k: string) => U.find(x => x >= k) ?? null;
  const out: Record<string, unknown> = {};
  const audit = (fr: string, tf: string, fk: readonly string[], idx: Int32Array) => {
    // when each frame bar is complete: the close of the last base bar inside it; none inside: the next base bar's open
    // (a session the run's bars do not hold); before the run's first bar: already
    const done = fk.map(k => {
      if (fr === 'broker') return `${k}~`;
      const lo = k, hi = tf === DAILY ? `${k}~` : (dayOf(plusMinutes(k, tfMinutes(tf))) === dayOf(k) ? plusMinutes(k, tfMinutes(tf)) : `${dayOf(k)}~`);
      if (hi <= U[0]) return '';
      const last = lastIn(lo, hi);
      return last !== null ? close(last) : (firstFrom(hi) ?? '~');
    });
    let leaks = 0, lags = 0, maxLag = 0, j = -1;
    const samples: string[] = [], lagAt = new Map<string, number>();
    for (let i = 0; i < keys.length; i++) {
      const c = close(keys[i]), day = dayOf(keys[i]);
      // the latest frame bar complete by bar i's close (a session's broker rows: from the next session, 2A)
      while (j + 1 < fk.length && (fr === 'broker' ? fk[j + 1] < day : done[j + 1] <= c)) j++;
      const e = idx[i];
      if (e > j) { leaks++; if (samples.length < 5) samples.push(`${keys[i]} reads ${fk[e]} (complete ${done[e]})`) }
      else if (e < j) { lags++; maxLag = Math.max(maxLag, j - e); const h = keys[i].slice(11); lagAt.set(h, (lagAt.get(h) ?? 0) + 1) }
    }
    return { bars: keys.length, frame_bars: fk.length, leaks, leak_samples: samples, lags, max_lag_frame_bars: maxLag,
      lags_by_bar_time: Object.fromEntries([...lagAt].sort()) };
  };
  for (const fr of [...higher, DAILY, 'broker']) {
    const tf = fr === 'broker' ? DAILY : fr, fk = tf === DAILY ? d.daily!.dates : d.frames![tf]!.dates;
    out[fr] = audit(fr, tf, fk, f.index(tf, fr === 'broker'));
  }
  // self-tests, which must be caught: a daily bar read from its session's first bar (before the session ends), a
  // session's broker rows read at its end (as a price is) instead of from the next session, a higher bar read at its open
  const closes = keys.map(close), dd = d.daily!.dates, top = higher[higher.length - 1], hk = d.frames![top]!.dates;
  const caught = {
    daily_from_first_bar: audit(DAILY, DAILY, dd, alignIndex(dd.map(x => `${x}T09:00`), closes)).leaks,
    broker_at_session_end: audit('broker', DAILY, dd, f.index(DAILY, false)).leaks,
    [`${top}_at_open`]: audit(top, top, hk, alignIndex(hk, closes)).leaks,
  };
  return { frames: out, self_test_leaks_caught: caught };
}

/** 2. values: every condition on the whole data and on the data cut at t */
function values(B: string, higher: string[], k0: string, t: string) {
  const all = marketAt(B, higher, k0, [t], null), keys = all.tickers[t].prices.dates, total = keys.length;
  const x = STOCKS[t], first = x.rows.length ? x.rows[0].d : null, i0 = first ? x.daily.dates.findIndex(dd => dd >= first) : -1;
  const anchor = x.daily.dates[Math.max(0, Math.min(x.daily.dates.length - 1, Math.max(i0, x.daily.dates.findIndex(dd => dd >= dayOf(k0)) - 40)))];
  const conds = conditions(higher, anchor);
  const runAt = (n: number) => {
    const md = n >= total ? all : marketAt(B, higher, k0, [t], keys[n - 1]), d = md.tickers[t], { calc } = engineCalc(md, t, d, 'x');
    const out: Record<string, ArrayLike<unknown> | string> = {};
    for (const c of conds) { try { out[c.id] = conditionSeries(calc, c as never, c.id) } catch (e) { if (e instanceof ValidationError) out[c.id] = `refused ${e.code}`; else throw e } }
    // self-tests, which must be caught: the daily condition read from its session's first bar, the broker condition
    // read at its session's end instead of from the next session (the CI gate's two)
    const fr = calc.meta.frames!, daily = fr.calc(DAILY)!, sma = conds.find(c => c.id === 'sma_daily')!, { timeframe: _t, ...bare } = sma as Record<string, unknown>;
    out._self_daily_early = projectSignal(conditionSeries(daily, bare as never, 's1'), alignIndex(d.daily!.dates.map(x => `${x}T09:00`), d.prices.dates));
    out._self_broker_at_end = projectSignal(conditionSeries(daily, conds.find(c => c.id === 'fnet') as never, 's2'), fr.index(DAILY, false));
    return out;
  };
  const fullCalc = engineCalc(all, t, all.tickers[t], 'x').calc;
  const full = runAt(total), series = Object.fromEntries(Object.entries(full).filter(([, s]) => typeof s !== 'string')) as Record<string, ArrayLike<unknown>>;
  const fixed = [0.35, 0.55, 0.75, 0.9].map(f => Math.floor(total * f));
  // cutsFor skips keys starting with '_': the self-tests get their own cuts, as a new series would
  const cuts = [...new Set([...cutsFor(series, total, fixed), ...cutsFor(Object.fromEntries(Object.entries(series).filter(([k]) => k.startsWith('_')).map(([k, v]) => [k.slice(1), v])), total, fixed)])].sort((a, b) => a - b);
  const leaks: string[] = [], refusedOnCut: string[] = [], refused = Object.entries(full).filter(([, s]) => typeof s === 'string').map(([k, s]) => `${k}: ${s}`);
  for (const c of cuts) {
    const part = runAt(c + 1);
    for (const [id, s] of Object.entries(series)) {
      const p = part[id];
      // a refusal on the cut: the condition has no value on the bars up to t (a short history: a flat price gives a
      // z-score no value). Not a look-ahead when the whole data refuses it too with its last bar at t (the engine's
      // `last`: no value on the bars up to t); a value there would mean the whole data's value used a later bar
      if (typeof p === 'string') {
        let same = false;
        try { conditionSeries(fullCalc, conds.find(x => x.id === id) as never, id, c) } catch (e) { if (e instanceof ValidationError) same = `refused ${e.code}` === p; else throw e }
        if (same) refusedOnCut.push(`${id}: cut ${keys[c]} ${p}`); else leaks.push(`${id}: cut ${keys[c]} ${p}, while the whole data has a value up to that bar`);
        continue;
      }
      for (let i = 0; i <= c; i++) if (!near(s[i], p[i])) { leaks.push(`${id}: ${keys[i]} (cut ${keys[c]}) full ${s[i]} cut ${p[i]}`); break }
    }
  }
  const self = Object.fromEntries(Object.keys(series).filter(k => k.startsWith('_')).map(k => [k.slice(1), leaks.filter(l => l.startsWith(`${k}:`)).length]));
  const real = leaks.filter(l => !l.startsWith('_'));
  const on = Object.fromEntries(Object.entries(series).filter(([k]) => !k.startsWith('_')).map(([k, s]) => [k, Array.from(s).reduce((a: number, v) => a + (Number(v) || 0), 0)]));
  const unchanged = Object.entries(series).filter(([k]) => !k.startsWith('_')).filter(([, s]) => !changeBars(s, total).some(j => j >= fixed[0] && j <= total - 2)).map(([k]) => k);
  return { bars: total, from: keys[0], to: keys[total - 1], anchor, cuts: cuts.length, fixed_cuts: fixed.map(c => keys[c]), signal_bars: on, unchanged, refused, refused_on_cut: refusedOnCut, leaks: real, self_test_leaks_caught: self };
}

/** 3. the run as a whole, cut at the end of a session */
function wholeRun(B: string, higher: string[], k0: string, from: string) {
  const top = higher[higher.length - 1];
  const base = (over: Record<string, unknown>) => ({
    schema_version: 1, timeframe: B, period: { from, to: '2026-12-09', oos_fraction: 0 },
    entry: { logic: 'any', at_least: 1, window_bars: 3, conditions: [] as unknown[] },
    exit: { atr_length: 14, stop: { mode: 'atr', pct: 0.07, atr_mult: 2, reward_risk_x: 2, line: { indicator: 'I09', output: 'supertrend' } },
      take_profit: { mode: 'r', pct: 0.15, r_multiple: 2, atr_mult: 3 },
      trailing: { mode: 'chandelier', pct: 0.05, chandelier_length: 22, chandelier_mult: 3, line: { indicator: 'I01', output: 'sma' } },
      max_hold_bars: 40, signals: { logic: 'any', conditions: [] as unknown[] } },
    sizing: { capital_idr: 100_000_000, allocation_fraction: 1 },
    costs: { buy_fee: 0.0015, sell_fee: 0.0025, slippage: 0.001, skip_ara_open_gap: true, ara_gap_fraction: 0.2 },
    robustness: { monte_carlo_runs: 0, seed: 7, sensitivity: false }, ...over });
  const C = Object.fromEntries(conditions(higher, '2025-01-02').map(c => [c.id, c]));
  const PF = { tickers: TICKERS, max_positions: 2, rank_by: 'fnet', min_avg_value_20d_idr: 0 };
  const cases: [string, Record<string, unknown>][] = [
    ['single, own and higher timeframes', base({ mode: 'single', single: { ticker: TICKERS[0], benchmark: 'buy_and_hold' }, entry: { logic: 'any', at_least: 1, window_bars: 3, conditions: [C.rsi_cross, C.breakout, C[`rsi_${top}`]] } })],
    ['single, daily and broker', base({ mode: 'single', single: { ticker: TICKERS[1] ?? TICKERS[0], benchmark: 'ihsg' }, entry: { logic: 'all', at_least: 1, window_bars: 8, conditions: [C.sma_daily, C.fl11_event] },
      exit: { ...(base({}).exit as object), signals: { logic: 'any', conditions: [{ ...C[`rsi_${top}`], id: 'x_top', op: 'lt', rhs: { type: 'value', value: 40 } }] } } })],
    ['portfolio ranked by foreign net flow', base({ mode: 'portfolio', portfolio: PF, entry: { logic: 'at_least', at_least: 2, window_bars: 4, conditions: [C.rsi_cross, C.fnet, C[`window_${top}`]] } })],
    ['portfolio ranked by RSI', base({ mode: 'portfolio', portfolio: { ...PF, rank_by: 'rsi' }, entry: { logic: 'any', at_least: 1, window_bars: 2, conditions: [C.breakout, C.sma_daily] } })],
  ];
  const strip = (x: unknown) => JSON.parse(JSON.stringify(x, (k, v) => k === 'duration_ms' ? undefined : v));
  const prepared = new Map<string | null, ReturnType<typeof prepare>>();
  const at = (day: string | null) => {
    if (!prepared.has(day)) {
      // the session's last base bar, of IHSG or a stock
      const last = day === null ? null : [IHSG, ...TICKERS.map(t => STOCKS[t])].map(s => s.tf[B].dates.filter(k => dayOf(k) === day).pop() ?? '').sort().pop()!;
      prepared.set(day, prepare(marketAt(B, higher, k0, TICKERS, last)));
    }
    return prepared.get(day)!;
  };
  const go = (q: Record<string, unknown>, day: string, cut: boolean) => {
    const req = { ...q, period: { ...(q.period as object), to: day } } as never;
    try { return strip(run(at(cut ? day : null), req)) } catch (e) { if (e instanceof ValidationError) return { refused: e.code }; throw e }
  };
  const sessions = [...new Set(IHSG.tf[B].dates.filter(k => k >= `${from}`).map(dayOf))];
  const report: Record<string, unknown>[] = [];
  for (const [name, q] of cases) {
    const full = run(at(null), q as never);
    const days = new Set([0.3, 0.5, 0.7, 0.9].map(f => sessions[Math.floor(sessions.length * f)]));
    for (const tr of full.trades.slice(0, 6)) for (const b of [tr.signal_bar, tr.entry_bar, tr.exit_bar]) if (b !== undefined && b !== null) days.add(dayOf(full.dates[b]));
    const diffs: string[] = [];
    for (const day of [...days].sort()) {
      if (day >= sessions[sessions.length - 2] || day <= sessions[2]) continue;
      const a = JSON.stringify(go(q, day, true)), b = JSON.stringify(go(q, day, false));
      if (a !== b) diffs.push(day);
    }
    report.push({ case: name, trades: full.trades.length, bars_per_year: full.bars_per_year, sessions_cut: days.size, differences: diffs });
    for (const k of [...prepared.keys()]) if (k !== null) prepared.delete(k);
  }
  return report;
}

const report: Record<string, unknown> = { tickers: TICKERS, bars_per_year: BPY, runs: {} as Record<string, unknown> };
let bad = 0;
for (const { tf, higher, from } of BASES) {
  const k0 = `${STOCKS[TICKERS[0]].tf[tf].dates[0].slice(0, 10)}T00:00`;
  const per: Record<string, unknown> = {};
  for (const t of TICKERS) {
    const tm = timing(tf, higher, k0, t), v = values(tf, higher, k0, t);
    const missed = [...Object.entries(tm.self_test_leaks_caught), ...Object.entries(v.self_test_leaks_caught)].filter(([, n]) => !n).map(([k]) => k);
    bad += Object.values(tm.frames).reduce((a: number, x) => a + (x as { leaks: number }).leaks, 0) + v.leaks.length + missed.length;
    per[t] = { timing: tm, values: v, self_tests_missed: missed };
    process.stderr.write(`${tf} ${t}: timing leaks ${Object.values(tm.frames).map(x => (x as { leaks: number }).leaks).join('/')}, value leaks ${v.leaks.length} (${v.cuts} cuts), self-tests caught ${JSON.stringify({ ...tm.self_test_leaks_caught, ...v.self_test_leaks_caught })}\n`);
  }
  const whole = wholeRun(tf, higher, k0, from);
  bad += whole.reduce((a, x) => a + (x.differences as string[]).length, 0);
  process.stderr.write(`${tf} whole run: ${whole.map(x => `${x.trades} trades, ${(x.differences as string[]).length} differences`).join('; ')}\n`);
  (report.runs as Record<string, unknown>)[tf] = { higher, period_from: from, tickers: per, whole_run: whole };
}
report.problems = bad;
console.log(JSON.stringify(report, null, 1));
process.exit(bad ? 1 : 0);
