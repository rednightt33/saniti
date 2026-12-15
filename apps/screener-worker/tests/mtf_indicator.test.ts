/* EXEC-ALPHA-SMI-MTF (check round rc1215, A3-01, A3-02, A3-05): the worker end to end with Alpha SMI Multitimeframe (I67,
   a formula whose parameters name the timeframes it reads) on a daily screen, over the fake terminal's publication
   with 1h and 4h frames:
   - its series is stored under the data version of every timeframe it reads, so a republished frame is read at once
     (ERRORS M749: the entry was stored without them, and a long-running worker kept the old value);
   - a universe metric filter that reads I67 loads the frames its parameters name and counts them in the plan's
     timeframe limit, as a condition does (ERRORS M730: its frame was never loaded and every stock was filtered out);
   - on an intraday screen a session's end is the latest close over the market's bars (IHSG's) and the stock's own, the
     Backtest's rule, so a stock without its last hourly bars reads the 4h bar the Backtest reads (ERRORS M731). */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createApp } from '../src/server.ts';
import { buildFrame, FrameView } from '../src/intraday.ts';
import { intradayDoc, startFakeTerminal, universe } from './fake-terminal.mjs';
import { EDGE_CONTEXT, OWNER_A, PROXY, auth, call, configFor } from './helpers.ts';
import { DEFAULTS } from '../../edge-bff/terminal/src/calc/indicators.ts';
import { Calc } from '../../edge-bff/backtest/src/core/conditions.ts';
import { frameSet } from '../../edge-bff/backtest/src/core/frames.ts';

const U = { security_types: ['stock'], price_min: null, adv20_min_idr: null };
const smi = (params: Record<string, unknown>) => ({ kind: 'value', op: 'lt', value: 1000, metric: { kind: 'indicator', indicator: 'I67', params, output: 'smi1' } });
const body = (definition: unknown, seq: number, limits?: Record<string, number>) => ({ schema_version: 1, client_order: { page: 'pg-mtf', seq }, definition,
  ...(limits ? { context: { ...EDGE_CONTEXT, limits } } : {}) });
const onCondition = (test: unknown) => ({ universe: U, conditions: [{ id: 'a', enabled: true, test }], logic: 'all' });
const onFilter = (test: unknown) => ({ universe: { ...U, metric_filters: [test] }, conditions: [], logic: 'all' });
let stamp = 0;
/** the publication: 8 stocks of 300 daily bars, 40 sessions of 1h (5 a session) and 4h (2 a session); `alter` changes the 1h file */
const publication = (u: ReturnType<typeof universe>, alter?: (h1: ReturnType<typeof intradayDoc>) => void) => {
  const h1 = intradayDoc(u.prices, '1h', { sessions: 40, per: 5 });
  if (alter) alter(h1);
  return { finished_at: `2026-10-27T13:0${3 + stamp++}:23Z`, ...u, actions: [],
    intraday: { '1h': h1, '4h': intradayDoc(u.prices, '4h', { sessions: 40, per: 2, minutes: 240, barsPerYear: 500 }) } };
};
/** T000's 1h closes of the last three sessions up 20 % */
const lift = (h1: ReturnType<typeof intradayDoc>) => {
  for (let i = 0; i < h1.c.length; i++) if (h1.t[i] === 'T000' && i >= 200 + 37 * 5) { h1.c[i] *= 1.2; h1.h[i] = Math.max(h1.h[i], h1.c[i]) }
};
const opened: { app: ReturnType<typeof createApp>; fake: Awaited<ReturnType<typeof startFakeTerminal>> }[] = [];
after(async () => { for (const o of opened) { await o.app.close(); await o.fake.close() } });
async function worker(pub: unknown) {
  const fake = await startFakeTerminal({ key: PROXY, publication: pub });
  const app = createApp(configFor(fake.url, { SCREENER_THREADS: '2' }), { pollMs: 3_600_000 });
  const port = await app.listen(0, '127.0.0.1');
  opened.push({ app, fake });
  await app.refresher.tick();
  return { app, fake, port };
}
const values = (r: { status: number; body: any }) => {
  assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 300));
  return Object.fromEntries(r.body.rows.map((x: any) => [x.ticker, x.cells[0].value])) as Record<string, number>;
};
let u: ReturnType<typeof universe>;
before(() => { u = universe(8, 300) });

test('a republished 1h frame moves the I67 values read from it at once, as a fresh worker reads them (ERRORS M749)', async () => {
  const w = await worker(publication(u));
  const run = async (params: Record<string, unknown>, seq: number) => values(await call(w.port, 'POST', '/v1/run', body(onCondition(smi(params)), seq), auth(OWNER_A)));
  const daily = await run({ tf1: 'daily' }, 1), hourly = await run({ tf1: '1h' }, 2);
  assert.notEqual(daily.T000, hourly.T000, 'SMI +1 on 1h differs from SMI +1 on the daily bars');
  w.fake.publish(publication(u, lift));
  await w.app.refresher.tick();
  const after = await run({ tf1: '1h' }, 3);
  const fresh = await worker(publication(u, lift));
  const truth = values(await call(fresh.port, 'POST', '/v1/run', body(onCondition(smi({ tf1: '1h' })), 4), auth(OWNER_A)));
  assert.notEqual(after.T000, hourly.T000, 'the changed stock is read anew');
  assert.equal(after.T000, truth.T000, 'equal to a worker that started on the new frame');
  assert.equal(after.T005, hourly.T005, 'an unchanged stock keeps its value');
  assert.equal((await run({ tf1: 'daily' }, 5)).T000, daily.T000, 'the daily series did not move');
});

test('a metric filter that reads I67 on 1h loads that frame, filters as a condition does and counts its timeframes (ERRORS M730)', async () => {
  const w = await worker(publication(u));
  const run = (def: unknown, seq: number, limits?: Record<string, number>) => call(w.port, 'POST', '/v1/run', body(def, seq, limits), auth(OWNER_A));
  const filtered = await run(onFilter(smi({ tf1: '1h', tf2: 'daily', tf3: 'daily' })), 10);
  assert.equal(filtered.status, 200, JSON.stringify(filtered.body).slice(0, 300));
  assert.ok(filtered.body.versions?.timeframe_data?.['1h'], 'the 1h frame is loaded and named');
  const asCondition = values(await run(onCondition(smi({ tf1: '1h', tf2: 'daily', tf3: 'daily' })), 11));
  assert.equal(filtered.body.rows.length, Object.keys(asCondition).length, 'the filter keeps the stocks the condition matches');
  const capped = await run(onFilter(smi({})), 12, { max_timeframes: 1 });
  assert.equal(capped.status, 422);
  assert.equal(capped.body.error?.code, 'LIMIT_EXCEEDED');
  assert.match(capped.body.error?.message ?? '', /metric_filters\[0\]/);
});

/** the intraday file without `ticker`'s bars from position `keep` of each session on (`per` bars a session) */
function dropLate(doc: ReturnType<typeof intradayDoc>, ticker: string, per: number, keep: number) {
  const cols = ['t', 'ts', 'o', 'h', 'l', 'c', 'v'] as const, out: Record<string, unknown[]> = Object.fromEntries(cols.map(k => [k, []]));
  let k = 0;
  for (let i = 0; i < doc.t.length; i++) {
    const own = doc.t[i] === ticker, pos = own ? k++ % per : 0;
    if (own && pos >= keep) continue;
    for (const c of cols) out[c].push((doc as any)[c][i]);
  }
  const ts = (out.ts as number[]).filter((_, i) => out.t[i] === ticker);
  const tickers = doc.tickers.map((e: any) => e.t === ticker ? { ...e, rows: ts.length, first: ts[0], last: ts[ts.length - 1] } : e);
  return { ...doc, ...out, tickers };
}

test('a stock without its last hourly bars reads the 4h bar the Backtest reads: session ends from the market and the stock (ERRORS M731)', async () => {
  const h1 = dropLate(intradayDoc(u.prices, '1h', { sessions: 40, per: 5 }), 'T000', 5, 3);
  const h4 = intradayDoc(u.prices, '4h', { sessions: 40, per: 2, minutes: 240, barsPerYear: 500 });
  const w = await worker({ finished_at: '2026-10-27T13:09:23Z', ...u, actions: [], intraday: { '1h': h1, '4h': h4 } });
  const params = { tf1: '1h', tf2: '4h', tf3: '4h' };
  const test = { kind: 'value', op: 'lt', value: 1000, metric: { kind: 'indicator', indicator: 'I67', params, output: 'smi2' } };
  const r = await call(w.port, 'POST', '/v1/run', body({ timeframe: '1h', universe: { ...U, tickers: ['T000'] }, conditions: [{ id: 'a', enabled: true, test }], logic: 'all' }, 20), auth(OWNER_A));
  const got = values(r).T000;
  // the Backtest core on the same bars (engine.ts: frameSet with the market's bars of the run's timeframe)
  const known = new Set(Object.keys(u.prices)), v1 = new FrameView(buildFrame(h1 as never, 'a'.repeat(64), '2026-10-27', known), 'e');
  const v4 = new FrameView(buildFrame(h4 as never, 'b'.repeat(64), '2026-10-27', known), 'e');
  const own = v1.view('T000')!, f4 = v4.view('T000')!;
  const smi2 = (market: readonly string[]) => {
    const read = frameSet('1h', own.dates, market, tf => tf === '4h' ? { keys: f4.dates, calc: new Calc(f4.bars, undefined, { dates: f4.dates }) } : null);
    const s = new Calc(own.bars, undefined, { dates: own.dates, readFrames: read }).out('alpha_smi_mtf', { ...DEFAULTS.alpha_smi_mtf, ...params }).smi2 as (number | null)[];
    return s[s.length - 1] as number;
  };
  const backtest = smi2(v1.index!.dates), stockOnly = smi2([]);
  assert.ok(Math.abs(backtest - stockOnly) > 1e-6, `the case shows the rule: ${backtest} vs ${stockOnly}`);
  assert.ok(Math.abs(got - backtest) < 1e-8, `the worker reads ${got}, the Backtest ${backtest} (the stock's calendar alone: ${stockOnly})`);
});

test('a daily test whose indicator reads an intraday frame cut by its window carries the window remark (UD260 A)', async () => {
  // the 1h frame cut to its newest 200 bars (40 sessions of 5): every stock's window starts at its first hourly bar
  const h4 = intradayDoc(u.prices, '4h', { sessions: 40, per: 2, minutes: 240, barsPerYear: 500 });
  const cut = await worker({ finished_at: '2026-10-27T13:10:23Z', ...u, actions: [], intraday: { '1h': intradayDoc(u.prices, '1h', { sessions: 40, per: 5, windowBars: 200 }), '4h': h4 } });
  const whole = await worker({ finished_at: '2026-10-27T13:11:23Z', ...u, actions: [], intraday: { '1h': intradayDoc(u.prices, '1h', { sessions: 40, per: 5 }), '4h': h4 } });
  const h1 = intradayDoc(u.prices, '1h', { sessions: 40, per: 5 }), start = new Date((h1.ts[h1.t.indexOf('T000')] + 7 * 3600) * 1000).toISOString().slice(0, 10);
  const run = async (w: { port: number }, params: Record<string, unknown>, length: number | null, seq: number) => {
    const inner = smi(params), test = length === null ? inner : { kind: 'window', mode: 'ever', length, test: inner };
    const r = await call(w.port, 'POST', '/v1/run', body({ universe: { ...U, tickers: ['T000'] }, conditions: [{ id: 'a', enabled: true, test }], logic: 'all' }, seq), auth(OWNER_A));
    assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 300));
    const c = r.body.rows[0]?.cells[0];
    return { remark: c?.remark ?? null, dates: c?.remark_dates ?? [] };
  };
  const hourly = { tf1: '1h', tf2: 'daily', tf3: 'daily' }, daily = { tf1: 'daily', tf2: 'daily', tf3: 'daily' };
  const marked = { remark: 'WINDOW_START_IN_LOOKBACK', dates: [start] }, clean = { remark: null, dates: [] };
  assert.deepEqual(await run(cut, hourly, 60, 30), marked, 'a window of 60 sessions over a frame of 40');
  // SMI reads its whole history (registry: recursive, no effective window), so its value on a cut frame is marked as on
  // an intraday screen (UD176 A)
  assert.deepEqual(await run(cut, hourly, null, 31), marked, 'one value on the cut frame');
  assert.deepEqual(await run(cut, daily, 60, 32), clean, 'the same test on the daily bars reads the whole history');
  assert.deepEqual(await run(whole, hourly, 60, 33), clean, 'a frame its window did not cut is not marked');
});

test('a series that reads other timeframes is never pre-warmed into the daily snapshot (check round rc1215b, B3 A3-05)', async () => {
  // the snapshot holds daily bars only: an I67 series pinned there would be computed without its frames
  const { buildSnapshot } = await import('../src/snapshot.ts');
  const { input } = await import('./fixtures.ts');
  const { readsFrames } = await import('../../edge-bff/backtest/src/core/registry.ts');
  const { desc } = await buildSnapshot(await input(u.prices, u.ref));
  assert.ok(desc.series.length > 100, `the start configurations are pinned (${desc.series.length})`);
  assert.deepEqual(desc.series.filter(s => readsFrames(s.ref)).map(s => s.key), []);
  assert.equal(desc.series.filter(s => (s.ref as { indicator?: string }).indicator === 'I67').length, 0);
});

test('the window remark names the latest start of the cut frames a series reads (check round rc1215b, B3 A3-05)', async () => {
  // the 1h frame cut to 30 sessions, the 4h to 20: SMI +1 on 1h with SMI +2 on 4h reads both, the later start is the 4h's
  const h1 = intradayDoc(u.prices, '1h', { sessions: 30, per: 5, windowBars: 150 });
  const h4 = intradayDoc(u.prices, '4h', { sessions: 20, per: 2, minutes: 240, barsPerYear: 500, windowBars: 40 });
  const w = await worker({ finished_at: '2026-10-27T13:12:23Z', ...u, actions: [], intraday: { '1h': h1, '4h': h4 } });
  const day = (doc: typeof h1) => new Date((doc.ts[doc.t.indexOf('T000')] + 7 * 3600) * 1000).toISOString().slice(0, 10);
  const r = await call(w.port, 'POST', '/v1/run', body({ universe: { ...U, tickers: ['T000'] }, conditions: [{ id: 'a', enabled: true,
    test: { kind: 'window', mode: 'ever', length: 40, test: smi({ tf1: '1h', tf2: '4h', tf3: 'daily' }) } }], logic: 'all' }, 40), auth(OWNER_A));
  assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 300));
  const c = r.body.rows[0]?.cells[0];
  assert.ok(day(h4) > day(h1), `${day(h4)} after ${day(h1)}`);
  assert.deepEqual([c?.remark, c?.remark_dates], ['WINDOW_START_IN_LOOKBACK', [day(h4)]]);
});
