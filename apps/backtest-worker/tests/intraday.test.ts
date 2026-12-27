/* EXEC-MULTI-TIMEFRAME F2 (user go 2026-12-07, "A - jalankan"): the worker's intraday path end to end on a fake
   terminal-api (tests/fake-terminal.mjs) that publishes the look-ahead gate's synthetic intraday market
   (tests/lookahead/fixture.ts intradayMarket: 1h and 4h bars, the daily bars they aggregate to): the run reads the bars
   of its timeframe with the daily data and the higher timeframes its conditions read, and gives what the shared core
   gives on the same bars; the timeframes are held to the plan (allow `timeframe`), to the run's (a condition reads its
   run's timeframe or a higher one, UD172 B; broker data the daily bars) and to what is published (TIMEFRAME_UNAVAILABLE);
   a daily request is unchanged. Synthetic data only; the ticker names are test labels. */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { BacktestRequest } from '../../edge-bff/backtest/src/core/contract.ts';
import { prepare, run, tickerCalc } from '../../edge-bff/backtest/src/core/engine.ts';
import type { MarketData } from '../../edge-bff/backtest/src/core/engine.ts';
import { canonicalRequest } from '../../edge-bff/backtest/src/core/hash.ts';
import { ValidationError } from '../../edge-bff/backtest/src/core/registry.ts';
import { previewRow, requestConditions } from '../../edge-bff/backtest/src/core/signals.ts';
import { DataError } from '../../edge-bff/backtest/src/core/datafile.ts';
import type { Config } from '../src/config.ts';
import { buildCatalog } from '../src/catalog.ts';
import { WorkerError } from '../src/errors.ts';
import { allowOf, applyLimits, limitsOf } from '../src/access.ts';
import { PlannedClient } from '../src/load.ts';
import { checkPublished, runJob, runSignals } from '../src/run.ts';
import type { RunEnv } from '../src/run.ts';
import { checkRequest } from '../src/validate.ts';
import type { References } from '../src/validate.ts';
import { ENGINE_VERSION, REGISTRY_VERSION } from '../src/version.ts';
import { intradayDoc, pricePack, startFakeTerminal, tickersRef, brokersRef } from './fake-terminal.mjs';
import { intradayMarket } from './lookahead/fixture.ts';
import type { IntradayTicker, Ticker } from './lookahead/fixture.ts';

const IM = intradayMarket(), OFFSET = 7 * 3600, BPY = 8 * 245;
const epoch = (key: string) => Date.parse(`${key}:00Z`) / 1000 - OFFSET;
const rows = (t: Ticker, intraday: boolean) => t.dates.map((k, i) => [intraday ? epoch(k) : k, t.bars.O[i], t.bars.H[i], t.bars.L[i], t.bars.C[i], t.bars.V[i] ?? null]);
const ALL = [IM.ihsg, ...IM.stocks];
// BBBB publishes no 4h bars (a condition on them leaves it out of a portfolio); NOIN publishes daily prices only
const NOIN: IntradayTicker = { ...IM.stocks[1], ticker: 'NOIN' };
function published() {
  const out: Record<string, unknown> = {};
  for (const x of [...ALL, NOIN]) {
    const index = x.ticker === 'IHSG', tfs = x.ticker === 'NOIN' ? [] : x.ticker === 'BBBB' ? ['1h'] : ['1h', '4h'];
    out[x.ticker] = { generated_at: '2026-12-07T10:00:00+00:00',
      datasets: { price: { data_through: x.daily.dates[x.daily.dates.length - 1], first_year: 2018, files: [{ pack: 'price', doc: pricePack(x.ticker, rows(x.daily, false)) }] },
        ...(index ? {} : { events: { data_through: null, files: [] } }) },
      intraday: Object.fromEntries(tfs.map(tf => [tf, { utc_offset_seconds: OFFSET, bars_per_year: tf === '1h' ? BPY : BPY / 2,
        files: { archive: intradayDoc(x.ticker, tf, rows(tf === '1h' ? x.h1 : x.h4, true)) } }])) };
  }
  return out;
}
const REF_ROWS = [...ALL, NOIN].map(x => [x.ticker, `${x.ticker} (test name)`, x.ticker === 'IHSG' ? 'index' : 'stock', x.ticker === 'IHSG' ? null : 'Sector A', x.ticker === 'IHSG' ? 'Undefined' : 'Industry A']);
const KEY = 'intraday-test-proxy-key-'.padEnd(48, 'x');
const LIMITS: Config['limits'] = { max_positions: 5, window_bars: { min: 1, max: 20 }, monte_carlo_runs: 1000, max_portfolio_tickers: 10, max_download_bytes: 1e9, max_broker_rows: 1e9, timeout_seconds: 600, queued_per_owner: 3, max_conditions: 20, max_flow_series: 8 };
const OFF: Config['flow'] = { enabled: false, reason: 'flow is off in this test' };
let fake: Awaited<ReturnType<typeof startFakeTerminal>>;
let refs: References;
const env = (): RunEnv => ({
  client: new PlannedClient({ url: fake.url, proxyKey: KEY, cacheBytes: 100_000_000, concurrency: 4, retries: 0, retryBaseMs: 0, timeoutMs: 20_000, fileOrigin: fake.url, maxFileBytes: 100_000_000 }),
  config: { limits: LIMITS, flow: OFF, terminal: { concurrency: 4 } },
  versions: { engine_version: ENGINE_VERSION, registry_version: REGISTRY_VERSION },
});
before(async () => {
  fake = await startFakeTerminal({ key: KEY, tickers: published(), refs: { tickers: tickersRef(REF_ROWS), brokers: brokersRef([['YU', 'test broker', 'Foreign']]) } });
  const c = env().client;
  refs = { tickers: (await c.reference('tickers')).tickers, brokers: await c.reference('brokers') };
});
after(() => fake.close());

const DAYS = IM.days, LAST = DAYS[DAYS.length - 1], CTX = { prior_trials: [] };
const RSI = { id: 'r1', kind: 'indicator', indicator: 'I13', params: { length: 14 }, lhs: { type: 'output', output: 'rsi' }, op: 'crosses_above', rhs: { type: 'value', value: 45 } };
const RSI4 = { ...RSI, id: 'r4', timeframe: '4h', op: 'gt', rhs: { type: 'value', value: 50 } };
const SMA_D = { id: 'sd', kind: 'test', timeframe: 'daily', test: { kind: 'state', lhs: { kind: 'price', field: 'close' }, op: 'gt', rhs: { kind: 'indicator', indicator: 'I01', output: 'sma', params: { length: 10 } } } };
const BRK = { id: 'bk', kind: 'price_action', type: 'breakout', params: { length: 20 }, op: 'close_above_high' };
function request(over: Partial<BacktestRequest> & Record<string, unknown> = {}): BacktestRequest {
  return {
    schema_version: 1, mode: 'single', single: { ticker: 'AAAA', benchmark: 'buy_and_hold' }, timeframe: '1h',
    period: { from: DAYS[15], to: LAST, oos_fraction: 0 },
    entry: { logic: 'any', at_least: 1, window_bars: 3, conditions: [RSI, RSI4, SMA_D] as never },
    exit: { atr_length: 14, stop: { mode: 'atr', pct: 0.07, atr_mult: 2, reward_risk_x: 2, line: { indicator: 'I09', output: 'supertrend' } },
      take_profit: { mode: 'r', pct: 0.15, r_multiple: 2, atr_mult: 3 },
      trailing: { mode: 'none', pct: 0.05, chandelier_length: 22, chandelier_mult: 3, line: { indicator: 'I01', output: 'sma' } },
      max_hold_bars: 40, signals: { logic: 'any', conditions: [] } },
    sizing: { capital_idr: 100e6, allocation_fraction: 1 },
    costs: { buy_fee: 0.0015, sell_fee: 0.0025, slippage: 0.001, skip_ara_open_gap: true, ara_gap_fraction: 0.2 },
    robustness: { monte_carlo_runs: 0, seed: 7, sensitivity: false }, ...over,
  } as BacktestRequest;
}
/** The shared core on the fixture's bars directly (no terminal-api, no worker). */
function direct(tickers: string[]): MarketData {
  const s = (t: Ticker) => ({ ticker: t.ticker, dates: t.dates, bars: t.bars, dropped: 0 });
  const by = Object.fromEntries(ALL.map(x => [x.ticker, x]));
  return { ihsg: s(IM.ihsg.h1), timeframe: '1h', bars_per_year: BPY, classification: {}, excluded: [],
    ihsg_frames: { daily: s(IM.ihsg.daily), '4h': s(IM.ihsg.h4) },
    tickers: Object.fromEntries(tickers.map(t => [t, { prices: s(by[t].h1), daily: s(by[t].daily), frames: t === 'BBBB' ? {} : { '4h': s(by[t].h4) }, corporate_actions: [] }])) } as MarketData;
}
const tradesOf = (dates: readonly string[], ts: { ticker: string; entry_bar: number; exit_bar: number; entry_price: number; exit_price: number }[]) =>
  ts.map(t => [t.ticker, dates[t.entry_bar], dates[t.exit_bar], t.entry_price, t.exit_price]);
const codeOf = async (f: () => Promise<unknown>) => { try { await f(); return null } catch (e) { return e instanceof ValidationError || e instanceof WorkerError || e instanceof DataError ? [e.code, (e as { field?: string }).field] : (() => { throw e })() } };

test('a single intraday run reads its bars, the daily bars and the 4h bars, and gives the shared core\'s trades with the bars a year it read', async () => {
  const q = request(), r = await runJob(q, CTX, refs, env());
  assert.equal(r.meta.timeframe, '1h');
  assert.equal(r.meta.bars_per_year, BPY);
  assert.equal(r.meta.data_through, LAST);
  const L = run(prepare(direct(['AAAA'])), canonicalRequest(q));
  assert.ok(L.trades.length > 2, `${L.trades.length} trades`);
  assert.deepEqual(r.trades.map(t => [t.ticker, t.entry_date, t.exit_date, t.entry_price, t.exit_price]), tradesOf(L.dates, L.trades));
  assert.ok(r.trades.every(t => /T\d\d:\d\d$/.test(t.entry_date)), 'trades are dated by their bars');
  // the bars of 4h were asked because a condition reads them; the daily ones come with the price dataset
  const asked = fake.requests.filter(x => x.path.endsWith('/bundle')).map(x => JSON.parse(x.body)).filter(b => b.ticker === 'AAAA');
  assert.deepEqual(asked.map(b => [b.datasets, b.timeframe]).sort(), [[[], '4h'], [['price', 'events'], '1h']].sort());
});

test('a portfolio intraday run leaves out a stock without the bars a condition reads (TIMEFRAME_UNAVAILABLE, when its entry needs that condition) or without bars of the run (DATA_MISSING)', async () => {
  const pf = { tickers: ['AAAA', 'BBBB', 'NOIN', 'SUSP'], max_positions: 2, rank_by: 'adx', min_avg_value_20d_idr: 0 };
  // with "any" BBBB keeps its other two conditions (the 4h one is false on its every bar: signals.ts tickerSignals)
  const any = request({ mode: 'portfolio', portfolio: pf as never });
  delete (any as { single?: unknown }).single;
  assert.deepEqual((await runJob(any, CTX, refs, env())).meta.tickers, ['AAAA', 'BBBB', 'SUSP']);
  const q = request({ mode: 'portfolio', portfolio: pf as never, entry: { logic: 'all', at_least: 1, window_bars: 8, conditions: [RSI, RSI4, SMA_D] as never } });
  delete (q as { single?: unknown }).single;
  const r = await runJob(q, CTX, refs, env());
  assert.ok(r.trades.length > 0, 'the case trades');
  const left = r.meta.warnings.find(w => w.code === 'TICKERS_EXCLUDED') as { reasons: { ticker: string; code: string }[] } | undefined;
  assert.deepEqual(left?.reasons.map(x => [x.ticker, x.code]).sort(), [['BBBB', 'TIMEFRAME_UNAVAILABLE'], ['NOIN', 'DATA_MISSING']]);
  assert.deepEqual(r.meta.tickers, ['AAAA', 'SUSP']);
  // a single run on a stock without bars of its timeframe is the run's DATA_MISSING
  assert.deepEqual(await codeOf(() => runJob(request({ single: { ticker: 'NOIN', benchmark: 'buy_and_hold' } }), CTX, refs, env())), ['DATA_MISSING', 'NOIN.intraday']);
});

test('a preview on intraday bars counts the entries the run would read, on the core\'s Calc', async () => {
  const p = { schema_version: 1, tickers: ['AAAA', 'SUSP'], timeframe: '1h', period: { from: DAYS[15], to: LAST }, entry: request().entry };
  const out = await runSignals(p, refs, env());
  const md = direct(['AAAA', 'SUSP']), active = requestConditions({ entry: p.entry } as never);
  for (const row of out.rows) {
    const { calc } = tickerCalc(md, row.ticker, md.tickers[row.ticker], 'tickers');
    const want = previewRow(calc, md.tickers[row.ticker].prices.dates, { entry: p.entry } as never, p.period.from, p.period.to, active);
    assert.deepEqual({ entry_signals: row.entry_signals, last_signal: row.last_signal }, { entry_signals: want.entry_signals, last_signal: want.last_signal }, row.ticker);
    assert.ok(row.entry_signals > 0 && /T\d\d:\d\d$/.test(row.last_signal ?? ''), row.ticker);
  }
});

test('the timeframes are held to the plan, to the run\'s and to what is published, with the field of each', async () => {
  const four = { indicator: '*', flow_indicator: '*', candle_pattern: '*', screener_metric: '*' } as const;
  // an edge-bff before the kind sends four kinds: no intraday timeframe (fail closed); a daily run is untouched
  assert.deepEqual(await codeOf(() => runJob(request(), { ...CTX, allow: allowOf(four) }, refs, env())), ['CAPABILITY_REQUIRED', 'timeframe']);
  assert.deepEqual(await codeOf(() => runJob(request(), { ...CTX, allow: allowOf({ ...four, timeframe: ['1h'] }) }, refs, env())), ['CAPABILITY_REQUIRED', 'entry.conditions[1].timeframe']);
  assert.equal(await codeOf(() => runJob(request(), { ...CTX, allow: allowOf({ ...four, timeframe: ['1h', '4h'] }) }, refs, env())), null);
  const check = (q: unknown) => checkRequest(q, refs, { limits: LIMITS, flow: OFF });
  const refused = (q: unknown) => { try { check(q); return null } catch (e) { return [(e as ValidationError).code, (e as ValidationError).field] } };
  // a condition reads its run's timeframe or a higher one (UD172 B)
  assert.deepEqual(refused(request({ timeframe: '4h', entry: { logic: 'any', at_least: 1, window_bars: 3, conditions: [{ ...RSI, timeframe: '1h' }] as never } })), ['INVALID_TIMEFRAME', 'entry.conditions[0].timeframe']);
  assert.deepEqual(refused(request({ timeframe: undefined, entry: { logic: 'any', at_least: 1, window_bars: 3, conditions: [RSI4] as never } })), ['INVALID_TIMEFRAME', 'entry.conditions[0].timeframe']);
  // broker data is per session: a flow condition reads the daily bars
  assert.deepEqual(refused(request({ entry: { logic: 'any', at_least: 1, window_bars: 3, conditions: [RSI, { id: 'fn', kind: 'flow', enabled: false, type: 'fnet', op: 'gt', params: { length: 3 }, value: 0, timeframe: '1h' }] as never } })), ['INVALID_TIMEFRAME', 'entry.conditions[1].timeframe']);
  assert.deepEqual(refused(request({ timeframe: 'hourly' })), ['INVALID_TIMEFRAME', 'timeframe']);
  assert.deepEqual(refused({ ...request(), entry: { logic: 'any', at_least: 1, window_bars: 3, conditions: [{ ...RSI, timeframe: 5 }] } }), ['INVALID_TIMEFRAME', 'entry.conditions[0].timeframe']);
  // what is published: IHSG's manifest names every timeframe (no file granted)
  const c = check(request({ timeframe: '15m', entry: { logic: 'any', at_least: 1, window_bars: 3, conditions: [RSI] as never } }));
  assert.deepEqual(await codeOf(() => checkPublished(request({ timeframe: '15m' }), c, refs, env())), ['TIMEFRAME_UNAVAILABLE', 'timeframe']);
  const two = request({ entry: { logic: 'any', at_least: 1, window_bars: 3, conditions: [RSI, { ...RSI, id: 'r2', timeframe: '2h' }] as never } });
  assert.deepEqual(await codeOf(() => runJob(two, CTX, refs, env())), ['TIMEFRAME_UNAVAILABLE', 'entry.conditions[1].timeframe']);
  assert.deepEqual(await codeOf(() => checkPublished(request({ period: { from: DAYS[15], to: '2099-01-01', oos_fraction: 0 } }), check(request()), refs, env())), ['PERIOD_AFTER_DATA', 'period.to']);
  assert.equal(await codeOf(() => checkPublished(request(), check(request()), refs, env())), null);
});

test('the plan\'s max_timeframes (UD179 B, UD180 A): the different timeframes counted, daily as one, every condition on or off, refused at the condition that went over', async () => {
  const at = (max?: number) => (q: unknown) => { try { checkRequest(q, refs, { limits: applyLimits(LIMITS, max === undefined ? {} : { max_timeframes: max }), flow: OFF }); return null } catch (e) { return e as WorkerError } };
  // request(): a 1h run with conditions on 1h (r1), 4h (r4) and daily (sd): three timeframes
  assert.equal(at()(request()), null, 'no plan value: no limit');
  assert.equal(at(3)(request()), null);
  const e = at(2)(request());
  assert.ok(e instanceof WorkerError && e.status === 422, String(e));
  assert.deepEqual([e.code, e.field], ['LIMIT_EXCEEDED', 'entry.conditions[2]']);
  assert.deepEqual(e.details, { limit: 'max_timeframes', allowed: 2, needed: 3, timeframes: [
    { timeframe: '1h', base: true, conditions: ['r1'] }, { timeframe: '4h', base: false, conditions: ['r4'] }, { timeframe: 'daily', base: false, conditions: ['sd'] }] });
  assert.match(e.message, /combines 3 different timeframes, daily counting as one: 1h \(the backtest's own timeframe, entry\.conditions\[0\]\); 4h \(entry\.conditions\[1\]\); daily \(entry\.conditions\[2\]\)/);
  assert.match(e.message, /at most 2 in one backtest.*right: 2 timeframes, 1h \+ 4h; wrong: 3, 1h \+ 4h \+ daily/);
  assert.deepEqual([at(1)(request())?.field, at(1)(request())?.details?.needed], ['entry.conditions[1]', 3]);
  // a switched-off condition counts (it stays in the backtest, as the plan's timeframe items are held); the exit's too
  const off = { logic: 'any', at_least: 1, window_bars: 3, conditions: [RSI, { ...RSI4, enabled: false }] } as never;
  assert.equal(at(1)(request({ entry: off }))?.field, 'entry.conditions[1]');
  const exit = { ...request().exit, signals: { logic: 'any', conditions: [{ ...RSI4, id: 'x4' }] } };
  assert.equal(at(1)(request({ entry: { logic: 'any', at_least: 1, window_bars: 3, conditions: [RSI] as never }, exit } as never))?.field, 'exit.signals.conditions[0]');
  // a condition that reads the broker data reads daily, so it counts as daily
  const flow = { logic: 'any', at_least: 1, window_bars: 3, conditions: [RSI, { id: 'fn', kind: 'flow', enabled: false, type: 'fnet', op: 'gt', params: { length: 3 }, value: 0 }] } as never;
  assert.deepEqual(at(1)(request({ entry: flow }))?.details?.timeframes, [{ timeframe: '1h', base: true, conditions: ['r1'] }, { timeframe: 'daily', base: false, conditions: ['fn'] }]);
  // one timeframe is always within: a daily run, and an intraday run whose conditions read its own bars
  const daily = request({ entry: { logic: 'any', at_least: 1, window_bars: 3, conditions: [RSI, BRK] as never } });
  delete (daily as { timeframe?: unknown }).timeframe;
  assert.equal(at(1)(daily), null);
  assert.equal(at(1)(request({ entry: { logic: 'any', at_least: 1, window_bars: 3, conditions: [RSI, { ...RSI, id: 'r2', timeframe: '1h' }] as never } })), null);
  // the job thread holds it too (run.ts withPlan), from the context's limits
  assert.deepEqual(await codeOf(() => runJob(request(), { ...CTX, limits: limitsOf({ max_timeframes: 2 }) }, refs, env())), ['LIMIT_EXCEEDED', 'entry.conditions[2]']);
  assert.equal(await codeOf(() => runJob(request(), { ...CTX, limits: limitsOf({ max_timeframes: 3 }) }, refs, env())), null);
});

test('a daily request is the request it was: "daily" hashes as no timeframe, and an intraday one is another strategy', async () => {
  const entry = { logic: 'any', at_least: 1, window_bars: 3, conditions: [RSI, BRK] } as never;
  const daily = request({ timeframe: undefined, entry }), named = request({ timeframe: 'daily', entry });
  delete (daily as { timeframe?: unknown }).timeframe;
  assert.deepEqual(canonicalRequest(named), canonicalRequest(daily));
  const [a, b] = await Promise.all([runJob(daily, CTX, refs, env()), runJob(named, CTX, refs, env())]);
  assert.equal(a.meta.request_hash, b.meta.request_hash);
  assert.equal(a.meta.timeframe, undefined);
  assert.equal(a.meta.bars_per_year, undefined);
  const h = await runJob(request({ entry }), CTX, refs, env());
  assert.notEqual(h.meta.request_hash, a.meta.request_hash);
  assert.notEqual(h.meta.lineage_key, a.meta.lineage_key);
});

test('the catalog lists the intraday timeframes IHSG has, shortest first, with the bars a year', async () => {
  const c = env(), cat = await buildCatalog(c.client, c.config, c.versions);
  assert.deepEqual(cat.timeframes?.map(x => [x.timeframe, x.bars_per_year]), [['1h', BPY], ['4h', BPY / 2]]);
  assert.equal(cat.timeframes?.[0].last, new Date(epoch(IM.ihsg.h1.dates[IM.ihsg.h1.dates.length - 1]) * 1000).toISOString().replace('.000Z', '+00:00'));
});

test('an intraday entry without a bar of the stock at the next time buys at its next bar of the same session; none left in the session is no_next_bar', () => {
  // the plan's default (EXEC-MULTI-TIMEFRAME, kept by the user's answers of 2026-12-07): a stock that did not trade in
  // a span has no bar there; its entry waits for its next bar of the session, never for another session
  const q = canonicalRequest(request({ entry: { logic: 'any', at_least: 1, window_bars: 3, conditions: [RSI] as never } }));
  const full = run(prepare(direct(['AAAA'])), q), own = IM.stocks[0].h1.dates;
  const day = (k: string) => k.slice(0, 10);
  // an entry whose signal bar has two more bars in its session
  const t = full.trades.find(x => { const j = own.indexOf(full.dates[x.entry_bar]) - 1; return j >= 0 && day(own[j + 2] ?? '') === day(own[j]) });
  assert.ok(t, 'the case has an entry early in a session');
  const j = own.indexOf(full.dates[t.entry_bar]) - 1;
  const without = (drop: Set<number>): MarketData => {
    const md = direct(['AAAA']), s = md.tickers.AAAA.prices, keep = s.dates.map((_, i) => !drop.has(i));
    const cut = <T,>(a: ArrayLike<T>) => Array.from(a).filter((_, i) => keep[i]);
    md.tickers.AAAA = { ...md.tickers.AAAA, prices: { ...s, dates: cut(s.dates), bars: { O: cut(s.bars.O), H: cut(s.bars.H), L: cut(s.bars.L), C: cut(s.bars.C), V: cut(s.bars.V), T: cut(s.dates) } as never } };
    return md;
  };
  // the bar after the signal is missing: the stock's next bar of the session (two spans later) fills the entry
  const one = run(prepare(without(new Set([j + 1]))), q);
  const u = one.trades.find(x => one.dates[x.entry_bar] === own[j + 2]);
  assert.ok(u, `an entry at ${own[j + 2]}`);
  assert.equal(u.entry_price, (IM.stocks[0].h1.bars.O[j + 2] as number) * (1 + q.costs.slippage));
  assert.ok(!one.events.skipped.some(x => x.signal_date === own[j] && x.reason === 'no_next_bar'));
  // every later bar of the session is missing: the signal is skipped, never filled the next session
  const rest = new Set(own.map((k, i) => i).filter(i => i > j && day(own[i]) === day(own[j])));
  const none = run(prepare(without(rest)), q);
  assert.ok(none.events.skipped.some(x => x.signal_date === own[j] && x.reason === 'no_next_bar'), 'no_next_bar');
  assert.ok(!none.trades.some(x => none.dates[x.entry_bar] > own[j] && day(none.dates[x.entry_bar]) !== day(own[j]) && x.signal_bar === none.dates.indexOf(own[j])), 'not carried to the next session');
});

test('EXEC-MULTI-TIMEFRAME F4c: a card the pages show on Daily only is one the worker reads on daily or refuses', async () => {
  // the pages (Screener timeframes.ts, Backtest timeframes.ts) offer no other timeframe for a test with a daily-only
  // reference (screener core dailyonly.ts); the Backtest worker reads a Flow reference on the daily bars (readsBroker:
  // flowRefs) and refuses the other daily-only kinds outright (NOT_PER_DAY, the catalog's grammar_refusals)
  const { DAILY_ONLY, dailyOnlyRef } = await import('../../edge-bff/screener/src/core/dailyonly.ts');
  const { flowRefs, NOT_PER_DAY } = await import('../src/grammar.ts');
  for (const kind of Object.keys(DAILY_ONLY)) {
    const t = { kind: 'value', lhs: { kind, metric: 'X' }, op: 'gt', value: 0 };
    assert.ok(dailyOnlyRef(t, 'test'), kind);
    assert.ok(flowRefs(t, 'test').length > 0 || Object.hasOwn(NOT_PER_DAY, kind), `${kind}: the page holds it on Daily, the worker neither reads it on daily nor refuses it`);
  }
  for (const kind of Object.keys(NOT_PER_DAY)) assert.ok(Object.hasOwn(DAILY_ONLY, kind), `${kind}: refused by the backtest, so the page keeps it on Daily too`);
  const plain = { kind: 'value', lhs: { kind: 'indicator', indicator: 'I07', output: 'rsi' }, op: 'gt', value: 70 };
  assert.equal(dailyOnlyRef(plain, 'test'), null);
  assert.equal(flowRefs(plain, 'test').length, 0);
});

/* EXEC-ALPHA-SMI-MTF F2 (UD252; the user 2026-12-14: "249 A / 250 A / 251 A"): an indicator whose parameters name the
   timeframes it reads (I67, EDGE SMI Multitimeframe) in a daily backtest: the worker loads those bars, the plan's
   max_timeframes counts them at the parameter, and the run reads them as of each daily bar's close (core Calc withFrames,
   the rule of frames.ts: a lower timeframe gives its last bar of the session). */
const SMI_MTF = { id: 'm1', kind: 'indicator', indicator: 'I67', params: { tf1: '1h', tf2: '4h', tf3: 'daily' }, lhs: { type: 'output', output: 'smi1' }, op: 'gt', rhs: { type: 'value', value: 0 } };
function dailyMtf(): BacktestRequest {
  const q = request({ entry: { logic: 'any', at_least: 1, window_bars: 3, conditions: [SMI_MTF] as never } });
  delete (q as { timeframe?: unknown }).timeframe;
  return q;
}
test('a daily backtest with EDGE SMI Multitimeframe loads its 1h and 4h bars and counts them in max_timeframes (UD257 A)', async () => {
  const checked = checkRequest(dailyMtf(), refs, { limits: LIMITS, flow: OFF });
  assert.equal(checked.timeframe, 'daily');
  assert.deepEqual(checked.frames.map(f => [f.timeframe, f.field]), [['1h', 'entry.conditions[0].params.tf1'], ['4h', 'entry.conditions[0].params.tf2']]);
  const at = (max: number) => { try { checkRequest(dailyMtf(), refs, { limits: applyLimits(LIMITS, { max_timeframes: max }), flow: OFF }); return null } catch (e) { return e as WorkerError } };
  assert.equal(at(3), null);
  const e = at(2);
  assert.ok(e instanceof WorkerError, String(e));
  assert.deepEqual([e!.code, e!.details?.needed], ['LIMIT_EXCEEDED', 3]);
  // the run: a daily job with the frames, its trades from the formula on the frames as of each day
  const r = await runJob(dailyMtf(), CTX, refs, env());
  assert.equal(r.meta.timeframe ?? 'daily', 'daily');
});
test('the core on a daily market with frames: Calc gives I67 the 1h and 4h bars as of each day (as calc/mtf.ts on the same bars)', async () => {
  const { alphaSmiMtf } = await import('../../edge-bff/terminal/src/calc/edgeIndicators.ts');
  const t = IM.stocks[0], s = (x: Ticker) => ({ ticker: x.ticker, dates: x.dates, bars: x.bars, dropped: 0 });
  const data = { ihsg: s(IM.ihsg.daily), classification: {}, excluded: [], tickers: { [t.ticker]: { prices: s(t.daily), frames: { '1h': s(t.h1), '4h': s(t.h4) }, corporate_actions: [] } } } as unknown as MarketData;
  const { calc } = tickerCalc(data, t.ticker, data.tickers[t.ticker], 'test');
  const p = { k_length: 10, d_length: 3, smi_ema_length: 3, ob_level: 40, os_level: -40, tf1: '1h', tf2: '4h', tf3: 'daily' };
  const fb = (x: Ticker) => ({ T: x.dates, O: x.bars.O, H: x.bars.H, L: x.bars.L, C: x.bars.C });
  const want = alphaSmiMtf({ ...t.daily.bars, T: t.daily.dates, mtf: { base: 'daily', close: t.daily.dates.map(d => d + '~'), frames: { '1h': fb(t.h1), '4h': fb(t.h4) } } } as never, p);
  const got = calc.out('alpha_smi_mtf', p);
  for (const k of ['smi1', 'smi2', 'smi3', 'both_os', 'x12_os']) assert.deepEqual(got[k], want[k], k);
  assert.ok((got.smi1 as (number | null)[]).some(v => v !== null) && (got.smi2 as (number | null)[]).some(v => v !== null));
});
