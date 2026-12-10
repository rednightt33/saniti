/* EXEC-MULTI-TIMEFRAME F5: the Backtest's daily results before and after (golden test). A set of daily requests (single
   and portfolio, every stop, take-profit and trailing mode, an exit signal, max holding, the out-of-sample split, Monte
   Carlo and sensitivity, indicator, price-action, Flow and grammar conditions with a point-in-time indicator, each
   rank) runs through the Backtest core of the repository at ROOT as the worker runs it (apps/backtest-worker/src/run.ts
   after loading: the canonical request, engine.ts prepare and run with the worker's grammar installed, the sensitivity
   grid's runs, then result.ts buildResult: statistics, out-of-sample split, Monte Carlo, the request's hashes) on real daily data exported from dev (verification/backtest/lookahead/export.sh:
   px.json and br.json per ticker, IHSG as the market). The results are printed as JSON without the run's duration; two
   runs, one from origin/main and one from the branch, are compared with diff. Read-only.
     node --experimental-strip-types --no-warnings --import ROOT/apps/backtest-worker/loader/register.mjs \
       golden.ts ROOT DATA_DIR TICKER,TICKER,... > results.json */
import fs from 'node:fs';

const [ROOT, DATA, LIST] = process.argv.slice(2);
const { prepare, run, columnMoves } = await import(`${ROOT}/apps/edge-bff/backtest/src/core/engine.ts`);
const { canonicalRequest, lineageKey, requestHash, variantHash } = await import(`${ROOT}/apps/edge-bff/backtest/src/core/hash.ts`);
const { buildResult } = await import(`${ROOT}/apps/edge-bff/backtest/src/core/result.ts`);
const { sensitivityPlan } = await import(`${ROOT}/apps/edge-bff/backtest/src/core/robustness.ts`);
const { gridAccepts } = await import(`${ROOT}/apps/backtest-worker/src/run.ts`);
const { hashForm, lineageForm } = await import(`${ROOT}/apps/backtest-worker/src/canonical.ts`);
const { flowData } = await import(`${ROOT}/apps/edge-bff/backtest/src/core/flow.ts`);
const { onPriceBasis } = await import(`${ROOT}/apps/edge-bff/backtest/src/core/datafile.ts`);
const { ValidationError } = await import(`${ROOT}/apps/edge-bff/backtest/src/core/registry.ts`);
const { installBacktestGrammar } = await import(`${ROOT}/apps/backtest-worker/src/grammar.ts`);
const { brokerColumns } = await import(`${ROOT}/apps/backtest-worker/tests/lookahead/fixture.ts`);
installBacktestGrammar();

type Doc = { columns: string[]; rows: unknown[][] };
const read = (f: string): Doc => JSON.parse(fs.readFileSync(f, 'utf8'));
const TICKERS = LIST.split(',');
const series = (t: string) => {
  const d = read(`${DATA}/${t}/px.json`), T = d.rows.map(r => String(r[0])), col = (k: number) => d.rows.map(r => r[k] === null ? null : Number(r[k]));
  return { ticker: t, dates: T, bars: { O: col(1), H: col(2), L: col(3), C: col(4), V: col(5), T }, dropped: 0 };
};
const rowsOf = (t: string) => read(`${DATA}/${t}/br.json`).rows.map(r => ({ d: String(r[0]), b: String(r[1]), i: String(r[2]), m: String(r[3]), bv: Number(r[4]),
  sv: Number(r[5]), bl: Number(r[6]), sl: Number(r[7]), bf: r[8] === null ? NaN : Number(r[8]), sf: r[9] === null ? NaN : Number(r[9]) }));
const market = {
  ihsg: series('IHSG'), classification: {},
  tickers: Object.fromEntries(TICKERS.map(t => {
    const prices = series(t), rows = rowsOf(t);
    return [t, { prices, corporate_actions: [], ...(rows.length ? { flow: flowData(rows, prices.dates), broker: onPriceBasis(brokerColumns(rows), []) } : {}) }];
  })),
};

const EXIT = {
  atr_length: 14, stop: { mode: 'pct', pct: 0.07, atr_mult: 2, reward_risk_x: 2, line: { indicator: 'I09', output: 'supertrend' } },
  take_profit: { mode: 'pct', pct: 0.15, r_multiple: 2, atr_mult: 3 },
  trailing: { mode: 'none', pct: 0.05, chandelier_length: 22, chandelier_mult: 3, line: { indicator: 'I01', output: 'sma' } },
  max_hold_bars: 20, signals: { logic: 'any', conditions: [] as unknown[] },
};
const base = (over: Record<string, unknown>) => ({
  schema_version: 1, mode: 'single', single: { ticker: TICKERS[0], benchmark: 'buy_and_hold' },
  period: { from: '2024-06-03', to: '2026-12-08', oos_fraction: 0.3 },
  entry: { logic: 'all', at_least: 1, window_bars: 5, conditions: [] as unknown[] }, exit: EXIT,
  sizing: { capital_idr: 100_000_000, allocation_fraction: 1 },
  costs: { buy_fee: 0.0015, sell_fee: 0.0025, slippage: 0.0005, skip_ara_open_gap: true, ara_gap_fraction: 0.2 },
  robustness: { monte_carlo_runs: 0, seed: 7, sensitivity: false }, ...over });
const C = {
  rsi: { id: 'rsi', kind: 'indicator', indicator: 'I13', params: { length: 14 }, lhs: { type: 'output', output: 'rsi' }, op: 'crosses_above', rhs: { type: 'value', value: 40 } },
  macd: { id: 'macd', kind: 'indicator', indicator: 'I06', params: {}, lhs: { type: 'output', output: 'macd' }, op: 'crosses_above', rhs: { type: 'output', output: 'signal' } },
  breakout: { id: 'brk', kind: 'price_action', type: 'breakout', params: { length: 20 }, op: 'close_above_high' },
  sma: { id: 'sma', kind: 'test', test: { kind: 'state', lhs: { kind: 'price', field: 'close' }, op: 'gt', rhs: { kind: 'indicator', indicator: 'I01', output: 'sma', params: { length: 50 } } } },
  window: { id: 'win', kind: 'test', test: { kind: 'window', mode: 'at_least', length: 10, count: 3, test: { kind: 'value', metric: { kind: 'transform', fn: 'zscore', of: { kind: 'price', field: 'close' }, args: { length: 20 } }, op: 'gt', value: 0.5 } } },
  fnet: { id: 'fnet', kind: 'flow', type: 'fnet', op: 'gt', params: { length: 5 }, value: 0 },
  fl11: { id: 'fl11', kind: 'test', test: { kind: 'event', within: 3, signal: { lhs: { kind: 'flow', metric: 'FL11', params: {} }, op: 'crosses_above', rhs: { kind: 'transform', fn: 'ma', of: { kind: 'flow', metric: 'FL11', params: {} }, args: { ma: 'SMA', length: 20 } } } } },
  pit: { id: 'pit', kind: 'test', test: { kind: 'state', lhs: { kind: 'price', field: 'close' }, op: 'gt', rhs: { kind: 'flow', metric: 'FL18', params: { anchor: '2025-01-02' } } } },
  candle: { id: 'cdl', kind: 'test', test: { kind: 'state', pattern: { kind: 'pattern', type: 'bullish_engulfing', params: {} } } },
  vsIndex: { id: 'vsi', kind: 'test', test: { kind: 'state', lhs: { kind: 'price', field: 'close' }, op: 'gt', rhs: { kind: 'indicator', indicator: 'I02', output: 'ema', params: { length: 20 } } } },
};
const exitWith = (o: Record<string, unknown>) => ({ ...EXIT, ...o });
const PF = { tickers: TICKERS, max_positions: 3, rank_by: 'rsi', min_avg_value_20d_idr: 1_000_000_000 };
const BROKER = TICKERS.filter(t => fs.existsSync(`${DATA}/${t}/br.json`) && read(`${DATA}/${t}/br.json`).rows.length);
const CASES: [string, Record<string, unknown>][] = [
  ['single, RSI cross, pct stop and target, sensitivity grid', base({ entry: { logic: 'all', at_least: 1, window_bars: 5, conditions: [C.rsi] },
    robustness: { monte_carlo_runs: 0, seed: 7, sensitivity: true } })],
  ['single, MACD and SMA, ATR stop, R target, chandelier trail, Monte Carlo and sensitivity', base({ single: { ticker: TICKERS[1], benchmark: 'ihsg' },
    entry: { logic: 'all', at_least: 1, window_bars: 5, conditions: [C.macd, C.sma] },
    exit: exitWith({ stop: { ...EXIT.stop, mode: 'atr' }, take_profit: { ...EXIT.take_profit, mode: 'r' }, trailing: { ...EXIT.trailing, mode: 'chandelier' } }),
    robustness: { monte_carlo_runs: 200, seed: 11, sensitivity: true } })],
  ['single, breakout, line stop and trail, exit signal', base({ single: { ticker: TICKERS[2], benchmark: 'buy_and_hold' },
    entry: { logic: 'any', at_least: 1, window_bars: 3, conditions: [C.breakout, C.candle] },
    exit: exitWith({ stop: { ...EXIT.stop, mode: 'line' }, take_profit: { ...EXIT.take_profit, mode: 'none' }, trailing: { ...EXIT.trailing, mode: 'line' }, max_hold_bars: 0,
      signals: { logic: 'any', conditions: [{ ...C.rsi, id: 'xr', op: 'crosses_below', rhs: { type: 'value', value: 70 } }] } }) })],
  ['single, Flow and grammar Flow, pct trail', base({ single: { ticker: BROKER[0], benchmark: 'ihsg' }, entry: { logic: 'at_least', at_least: 1, window_bars: 5, conditions: [C.fnet, C.fl11] },
    exit: exitWith({ trailing: { ...EXIT.trailing, mode: 'pct' } }) })],
  ['single, point-in-time Flow (FL18)', base({ single: { ticker: BROKER[1] ?? BROKER[0], benchmark: 'buy_and_hold' }, entry: { logic: 'all', at_least: 1, window_bars: 5, conditions: [C.pit, C.vsIndex] } })],
  ['single, window test, no OOS', base({ single: { ticker: TICKERS[3], benchmark: 'ihsg' }, period: { from: '2024-03-01', to: '2026-12-08', oos_fraction: 0 }, entry: { logic: 'all', at_least: 1, window_bars: 5, conditions: [C.window] } })],
  ['portfolio, ranked by RSI', base({ mode: 'portfolio', portfolio: PF, entry: { logic: 'any', at_least: 1, window_bars: 3, conditions: [C.rsi, C.breakout] } })],
  ['portfolio, ranked by foreign net flow', base({ mode: 'portfolio', portfolio: { ...PF, tickers: BROKER, rank_by: 'fnet', max_positions: 2, min_avg_value_20d_idr: 0 },
    entry: { logic: 'at_least', at_least: 2, window_bars: 4, conditions: [C.rsi, C.fnet, C.window] }, robustness: { monte_carlo_runs: 100, seed: 3, sensitivity: true } })],
  ['portfolio, ranked by ADX, ATR exits', base({ mode: 'portfolio', portfolio: { ...PF, rank_by: 'adx', max_positions: 4 },
    entry: { logic: 'all', at_least: 1, window_bars: 5, conditions: [C.sma, C.macd] }, exit: exitWith({ stop: { ...EXIT.stop, mode: 'atr' }, take_profit: { ...EXIT.take_profit, mode: 'atr' } }) })],
  ['portfolio, ranked by volume ratio, half allocation', base({ mode: 'portfolio', portfolio: { ...PF, rank_by: 'vol', max_positions: 2 },
    sizing: { capital_idr: 250_000_000, allocation_fraction: 0.5 }, entry: { logic: 'any', at_least: 1, window_bars: 2, conditions: [C.candle, C.breakout] } })],
];
const strip = (x: unknown) => JSON.parse(JSON.stringify(x, (k, v) => k === 'duration_ms' ? undefined : v));
// the market holds the picked stocks only (the worker loads those): one prepared market per set of stocks
const prepared = new Map<string, unknown>();
const marketOf = (q: Record<string, unknown>) => {
  const picked = q.mode === 'portfolio' ? (q.portfolio as { tickers: string[] }).tickers : [(q.single as { ticker: string }).ticker], key = picked.join(',');
  if (!prepared.has(key)) prepared.set(key, prepare({ ...market, tickers: Object.fromEntries(picked.map(t => [t, market.tickers[t]])) } as never));
  return prepared.get(key);
};
/** the worker's steps 2-5 (apps/backtest-worker/src/run.ts runBacktest after loading): the ledger, the sensitivity
    grid's runs, then buildResult (statistics, out-of-sample split, trials, Monte Carlo), with the request's hashes */
async function result(req: Record<string, unknown>) {
  const q = canonicalRequest(req), ctx = marketOf(q), ledger = run(ctx, q);
  const variant_hash = await variantHash(hashForm(q)), plan = sensitivityPlan(q, gridAccepts, columnMoves(ctx, q));
  let sensitivity = null;
  if (plan) {
    const runs = new Map([[variant_hash, { ledger, variant_hash }]]);
    const cells = [];
    for (const row of plan.requests) {
      const line = [];
      for (const cq of row) {
        if (!cq) { line.push(null); continue }
        const h = await variantHash(hashForm(cq));
        if (!runs.has(h)) runs.set(h, { ledger: run(ctx, cq), variant_hash: h });
        line.push(runs.get(h));
      }
      cells.push(line);
    }
    const { requests: _r, ...axes } = plan;
    sensitivity = { ...axes, cells };
  }
  const V = { engine_version: 'golden', registry_version: 'golden', data_version: 'golden' };
  const [lineage_key, request_hash] = await Promise.all([lineageKey(lineageForm(q)), requestHash(hashForm(q), V)]);
  return buildResult({ request: q, ledger, sensitivity, versions: { ...V, data_through: '2026-12-09' },
    tickers: q.mode === 'single' ? [q.single.ticker] : ledger.per_ticker_signals.map((t: { ticker: string }) => t.ticker),
    prior_trials: [], variant_hash, lineage_key, request_hash });
}
const out: Record<string, unknown> = {};
for (const [name, q] of CASES) {
  try { out[name] = strip(await result(q)) } catch (e) { out[name] = e instanceof ValidationError ? { refused: (e as { code: string }).code, message: (e as Error).message } : { error: String(e) } }
}
console.log(JSON.stringify(out, null, 1));
