/* EXEC-MULTI-TIMEFRAME F5: what an intraday Backtest costs on real data: the time of prepare, run and buildResult, the
   process's memory and the result's size (JSON and gzip), for a single stock and a portfolio on 5m bars and a portfolio
   on 1h bars, on the data exported by export.sh and export_intraday.py (OUT/<TICKER>, OUT/IHSG). The worker's own
   load (terminal-api files) is not in it. Read-only.
     node --expose-gc --experimental-strip-types --no-warnings --import ../../../apps/backtest-worker/loader/register.mjs \
       intraday_cost.ts OUT > cost.json */
import fs from 'node:fs';
import zlib from 'node:zlib';
import { prepare, run } from '../../../apps/edge-bff/backtest/src/core/engine.ts';
import { buildResult } from '../../../apps/edge-bff/backtest/src/core/result.ts';
import { canonicalRequest } from '../../../apps/edge-bff/backtest/src/core/hash.ts';
import { flowData } from '../../../apps/edge-bff/backtest/src/core/flow.ts';
import { onPriceBasis } from '../../../apps/edge-bff/backtest/src/core/datafile.ts';
import type { PriceSeries } from '../../../apps/edge-bff/backtest/src/core/datafile.ts';
import { DAILY } from '../../../apps/edge-bff/backtest/src/core/timekey.ts';
import { installBacktestGrammar } from '../../../apps/backtest-worker/src/grammar.ts';
import { brokerColumns, type Row } from '../../../apps/backtest-worker/tests/lookahead/fixture.ts';

installBacktestGrammar();
type Doc = { columns: string[]; rows: unknown[][] };
const OUT = process.argv[2] ?? 'out';
const read = (f: string): Doc => JSON.parse(fs.readFileSync(f, 'utf8'));
const BPY: Record<string, number> = { '5m': 15991, '15m': 5649, '1h': 1765, '4h': 504 };
const ps = (t: string, d: Doc, from = ''): PriceSeries => {
  const rows = d.rows.filter(r => String(r[0]) >= from), T = rows.map(r => String(r[0])), col = (k: number) => rows.map(r => r[k] === null ? null : Number(r[k]));
  return { ticker: t, dates: T, bars: { O: col(1), H: col(2), L: col(3), C: col(4), V: col(5), T } as never, dropped: 0 };
};
function market(B: string, higher: string[], tickers: string[], from = '') {
  const tick = (t: string) => {
    const dir = `${OUT}/${t}`, daily = ps(t, read(`${dir}/px.json`)), br = read(`${dir}/br.json`).rows;
    const rows = br.map(r => ({ d: String(r[0]), b: String(r[1]), i: String(r[2]), m: String(r[3]), bv: Number(r[4]), sv: Number(r[5]), bl: Number(r[6]), sl: Number(r[7]),
      bf: r[8] === null ? NaN : Number(r[8]), sf: r[9] === null ? NaN : Number(r[9]) })) as Row[];
    return { prices: ps(t, read(`${dir}/i_${B}.json`), from), daily, frames: Object.fromEntries(higher.map(f => [f, ps(t, read(`${dir}/i_${f}.json`))])), corporate_actions: [],
      ...(rows.length ? { flow: flowData(rows, daily.dates), broker: onPriceBasis(brokerColumns(rows), []) } : {}) };
  };
  return { ihsg: ps('IHSG', read(`${OUT}/IHSG/i_${B}.json`), from), timeframe: B, bars_per_year: BPY[B], classification: {},
    ihsg_frames: { [DAILY]: ps('IHSG', read(`${OUT}/IHSG/px.json`)), ...Object.fromEntries(higher.map(f => [f, ps('IHSG', read(`${OUT}/IHSG/i_${f}.json`))])) },
    tickers: Object.fromEntries(tickers.map(t => [t, tick(t)])) };
}
const request = (B: string, higher: string[], over: Record<string, unknown>) => ({
  schema_version: 1, timeframe: B, period: { from: over.from, to: '2026-12-09', oos_fraction: 0.3 },
  entry: { logic: 'at_least', at_least: 2, window_bars: 6, conditions: [
    { id: 'rsi', kind: 'indicator', indicator: 'I13', params: { length: 14 }, lhs: { type: 'output', output: 'rsi' }, op: 'crosses_above', rhs: { type: 'value', value: 45 } },
    { id: 'up', kind: 'indicator', indicator: 'I13', timeframe: higher[higher.length - 1], params: { length: 14 }, lhs: { type: 'output', output: 'rsi' }, op: 'gt', rhs: { type: 'value', value: 50 } },
    { id: 'sd', kind: 'test', timeframe: 'daily', test: { kind: 'state', lhs: { kind: 'price', field: 'close' }, op: 'gt', rhs: { kind: 'indicator', indicator: 'I01', output: 'sma', params: { length: 20 } } } },
  ] },
  exit: { atr_length: 14, stop: { mode: 'atr', pct: 0.07, atr_mult: 2, reward_risk_x: 2, line: { indicator: 'I09', output: 'supertrend' } },
    take_profit: { mode: 'r', pct: 0.15, r_multiple: 2, atr_mult: 3 },
    trailing: { mode: 'chandelier', pct: 0.05, chandelier_length: 22, chandelier_mult: 3, line: { indicator: 'I01', output: 'sma' } },
    max_hold_bars: 60, signals: { logic: 'any', conditions: [] } },
  sizing: { capital_idr: 100_000_000, allocation_fraction: 1 },
  costs: { buy_fee: 0.0015, sell_fee: 0.0025, slippage: 0.001, skip_ara_open_gap: true, ara_gap_fraction: 0.2 },
  robustness: { monte_carlo_runs: 1000, seed: 7, sensitivity: false }, ...over });

const gc = (globalThis as { gc?: () => void }).gc;
const mb = (x: number) => Math.round(x / 1048576);
const ALL = ['BBRI', 'BBCA', 'GOTO', 'COCO', 'ASII', 'TLKM', 'BMRI', 'ANTM', 'ADRO', 'UNVR', 'ICBP', 'AMMN'];
const CASES = [
  { name: 'single BBRI, 5m (a 1h and a daily condition)', B: '5m', higher: ['1h'], tickers: ['BBRI'], over: { from: '2026-08-03', mode: 'single', single: { ticker: 'BBRI', benchmark: 'buy_and_hold' } } },
  { name: 'portfolio of 12, 5m (a 1h and a daily condition)', B: '5m', higher: ['1h'], tickers: ALL, over: { from: '2026-08-03', mode: 'portfolio', portfolio: { tickers: ALL, max_positions: 4, rank_by: 'rsi', min_avg_value_20d_idr: 0 } } },
  { name: 'portfolio of 4, 1h over 18 months (a 4h and a daily condition)', B: '1h', higher: ['4h'], tickers: ALL.slice(0, 4), over: { from: '2025-07-01', mode: 'portfolio', portfolio: { tickers: ALL.slice(0, 4), max_positions: 2, rank_by: 'fnet', min_avg_value_20d_idr: 0 } } },
];
const report: unknown[] = [];
for (const c of CASES) {
  gc?.(); const m0 = process.memoryUsage();
  const t0 = performance.now(), md = market(c.B, c.higher, c.tickers), t1 = performance.now();
  const q = canonicalRequest(request(c.B, c.higher, c.over) as never), ctx = prepare(md as never), t2 = performance.now();
  const ledger = run(ctx, q), t3 = performance.now();
  const res = buildResult({ request: q, ledger, sensitivity: null, versions: { engine_version: 'x', registry_version: 'x', data_version: 'x', data_through: '2026-12-09' },
    tickers: q.mode === 'single' ? [q.single!.ticker] : ledger.per_ticker_signals.map(t => t.ticker), prior_trials: [], variant_hash: 'v', lineage_key: 'l', request_hash: 'r' } as never);
  const t4 = performance.now(), m1 = process.memoryUsage(), json = JSON.stringify(res);
  report.push({ case: c.name, bars: ledger.dates.length, trades: res.trades.length, bars_per_year: res.meta.bars_per_year,
    ms: { assemble: Math.round(t1 - t0), prepare: Math.round(t2 - t1), run: Math.round(t3 - t2), result_with_1000_monte_carlo: Math.round(t4 - t3) },
    memory_mb: { rss: mb(m1.rss), heap_used: mb(m1.heapUsed), heap_growth: mb(m1.heapUsed - m0.heapUsed) },
    result_bytes: { json: json.length, gzip: zlib.gzipSync(json, { level: 6 }).length } });
  process.stderr.write(`${c.name}: ${JSON.stringify(report[report.length - 1])}\n`);
}
console.log(JSON.stringify(report, null, 1));
