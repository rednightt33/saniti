/* EXEC-CHART-PATTERNS F3: Pattern Scan on the worker (src/patterns.ts; verification/pattern_scan/CONTRACT.md section 2)
   end to end on the screener-worker's fake terminal-api (moved from the screener-worker with the scan, CP55 B): POST /v1/patterns answers 202 with the share scanned, then 200 with the result;
   the scan is shared by every caller (one scan per timeframe, profile and data); a timeframe the publication does not
   serve is refused 400 TIMEFRAME_UNAVAILABLE naming it; an unknown key 404; the rows' fields and keep rules on a
   synthetic stock whose double bottom the engine finds (the series of apps/edge-bff/chartpatterns/tests/reversal.test.ts,
   SYNTHETIC: no market data); an intraday timeframe on its frame; a scan stopped by a publication swap
   leaves no job in the pool and no thread killed; CP56: each timeframe names its data version (the rule edge-bff reads
   /state with) and when its scan finished. */
import assert from 'node:assert/strict';
import { openCandles } from '../../edge-bff/shared/candle-pack.ts';
import { after, before, test } from 'node:test';
import { FLAG_V0, FLAG_V0_LOOSE, scanPatterns } from '../../edge-bff/chartpatterns/src/index.ts';
import { CHART_PATTERNS_VERSION as CP_ENGINE } from '../src/version.ts';
import { createApp } from '../src/server.ts';
import type { WorkerApp } from '../src/server.ts';
import { DAILY_SCAN_BARS, KEEP_CLOSED_BARS, barKeyOut, dataVersion, patternRows, rvolAt } from '../src/patterns.ts';
import { SYSTEM } from '../../screener-worker/src/pool.ts';
import { intradayDoc, startFakeTerminal, universe, walk } from '../../screener-worker/tests/fake-terminal.mjs';
import { PROXY, auth, call, captureLogs, configFor, until } from './helpers.ts';

const logs = captureLogs();
const apps: { app: WorkerApp; fake: { close(): Promise<void> } }[] = [];
after(async () => { for (const o of apps) { await o.app.close(); await o.fake.close() } });

/* the reversal test's DOUBLE path (a decline, two alike bottoms, a close above the neckline, the target reached), after
   a long quiet base; dates of weekdays ending at the publication's session */
function closes(): number[] {
  const c: number[] = [];
  for (let i = 0; i < 230; i++) c.push(130 + (i % 4 < 2 ? 0.3 : -0.3));
  let p = 130;
  /* the two bottoms stand apart by the profile's own smallest distance and two bars more: that limit is derived from the
     user's answers (chartpatterns/src/calibration.ts) and moves with them, so the fixture reads it (ERRORS M1312, CP146) */
  const leg = Math.ceil((FLAG_V0.reversal.minSeparation + 2) / 2);
  for (const [to, n] of [[100, 12], [114, leg], [100.5, leg], [116, 5], [136, 8]] as [number, number][]) { const s = (to - p) / n; for (let i = 1; i <= n; i++) c.push(p + s * i); p = to }
  return c;
}
function doubleRows(): unknown[][] {
  const cl = closes(), days = walk(1, cl.length).map(r => r[0]);
  return cl.map((c, i) => { const o = i ? cl[i - 1] : c; return [days[i], o, Math.max(o, c) + 0.2, Math.min(o, c) - 0.2, c, 1000] });
}
function publication(extra: Record<string, unknown> = {}, n = 6, bars = 320) {
  const u = universe(n, bars);
  u.prices.DBL = doubleRows();
  u.prices.SHORT = walk(3, 30);                                     // fewer bars than the profile needs
  u.prices.STALE = walk(5, 300, { last: '2026-08-21' });            // stopped trading before the session
  u.ref.push(['DBL', 'Double Co', 'stock', 'Financials', 'Banks'], ['SHORT', 'Short history', 'stock', 'Energy', 'Coal'], ['STALE', 'Stale', 'stock', 'Energy', 'Coal']);
  return { finished_at: '2026-10-27T13:03:23Z', ...u, actions: [], ...extra };
}
async function start(pub: Record<string, unknown>, env: Record<string, string> = {}, patterns: { slots?: number; chunk?: number } = { chunk: 2 }) {
  const fake = await startFakeTerminal({ key: PROXY, publication: pub });
  const app = createApp(configFor(fake.url, { PATTERN_THREADS: '2', ...env }), { pollMs: 3_600_000, patterns });
  const port = await app.listen(0, '127.0.0.1');
  apps.push({ app, fake });
  await app.refresher.tick();
  assert.ok(app.state().current, 'snapshot loaded');
  return { app, port, fake };
}
/** POST, then GET until 200: the answers' states and progress in order, and the last answer. */
async function scan(port: number, body: unknown) {
  const first = await call(port, 'POST', '/v1/patterns', body, auth());
  const seen = [first];
  let last = first;
  while (last.status === 202) {
    await new Promise(r => setTimeout(r, 20));
    last = await call(port, 'GET', `/v1/patterns/${first.body.key}`, undefined, auth());
    seen.push(last);
  }
  return { first, seen, last };
}
const FIELDS = ['ticker', 'name', 'sector', 'tf', 'id', 'type', 'dir', 'stage', 'textbook', 'lower_tf', 'box_bars', 'vol_ratio',
  't_start', 't_seen', 't_complete', 't_confirmed', 't_outcome', 'close', 'breakout', 'target', 'invalidation', 'height',
  'end_kind', 'end_reason', 'to_breakout', 'to_target', 'progress', 'rr', 'age_bars', 'anchors', 'lines', 'value20', 'rvol'].sort();
const near = (a: number | null, b: number | null, eps = 1e-3) => a !== null && b !== null && Math.abs(a - b) <= eps;

let daily: Awaited<ReturnType<typeof start>>;
before(async () => { daily = await start(publication()) });
test('a 1D scan: 202 with the share scanned, then 200 with the result; its timeframe block counts every stock', async () => {
  const { first, seen, last } = await scan(daily.port, { timeframes: ['1D'], profile: 'strict' });
  assert.equal(first.status, 202, JSON.stringify(first.body));
  assert.deepEqual(Object.keys(first.body).sort(), ['key', 'progress', 'state']);
  assert.equal(first.body.state, 'running');
  assert.match(first.body.key, /^[0-9a-f]{32}$/);
  const progress = seen.filter(a => a.status === 202).map(a => a.body.progress);
  assert.ok(progress.every((p, i) => p >= 0 && p < 1 && (i === 0 || p >= progress[i - 1])), `progress ${progress}`);
  assert.equal(last.status, 200, JSON.stringify(last.body).slice(0, 300));
  assert.equal(last.headers['content-encoding'], 'gzip');
  assert.ok(last.headers.etag);
  const b = last.body;
  assert.equal(b.state, 'done'); assert.equal(b.key, first.body.key);
  const r = b.result;
  assert.deepEqual(Object.keys(r).sort(), ['candles', 'engine', 'patterns', 'profile', 'published_at', 'timeframes']);
  // CP241: the candles of the stocks with a row and of no other, to the newest bar, each reaching its rows' first bars
  assert.deepEqual(Object.keys(r.candles), ['1D']); assert.deepEqual(Object.keys(r.candles['1D']).sort(), [...new Set(r.patterns.map((p: any) => p.ticker))].sort());
  for (const p of r.patterns) { const k = openCandles(r.candles['1D'][p.ticker]); assert.ok(k.t[0] <= p.t_start, `${p.ticker} from ${k.t[0]}`); assert.equal(k.t.at(-1), '2026-10-27'); assert.equal(k.c.at(-1), p.close) }
  assert.equal(r.profile, 'strict'); assert.equal(r.engine, CP_ENGINE); assert.equal(r.published_at, '2026-10-27T13:03:23Z');
  const cur = daily.app.state().current!, rows = cur.desc.rows;
  const { finished_at, ...facts } = r.timeframes['1D'];
  assert.deepEqual(facts, { as_of: '2026-10-27', stocks: rows.length, scanned: rows.length - 2,
    skipped: [{ reason: 'insufficient_history', count: 1 }, { reason: 'stale', count: 1 }], data_version: dataVersion('1D', cur.files.price, null) });
  assert.match(finished_at, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/, 'when the scan ended');
  assert.deepEqual(Object.keys(r.timeframes), ['1D']);
  assert.ok(r.patterns.every((p: any) => p.tf === '1D'));
  assert.ok(!r.patterns.some((p: any) => p.ticker === 'SHORT' || p.ticker === 'STALE' || p.ticker === 'IHSG'));
  for (const p of r.patterns) assert.deepEqual(Object.keys(p).sort(), FIELDS, p.id);
  assert.ok(logs.events('patterns').some(l => l.status === 'done' && l.timeframe === '1D' && l.chunks > 1), 'split in chunks');
});

test('the rows: the engine\'s own patterns of the stock, first of each group, active or closed on one of the newest 30 bars, with every field from its bars', async () => {
  const r = (await scan(daily.port, { timeframes: ['1D'], profile: 'strict' })).last.body.result;
  const raw = doubleRows(), bars = { T: raw.map(x => x[0] as string), O: raw.map(x => x[1] as number), H: raw.map(x => x[2] as number), L: raw.map(x => x[3] as number), C: raw.map(x => x[4] as number), V: raw.map(x => x[5] as number) };
  assert.ok(raw.length < DAILY_SCAN_BARS, 'the whole series is scanned');
  const engine = scanPatterns(bars, FLAG_V0), n = raw.length, last = n - 1;
  const kept = engine.patterns.filter(p => p.duplicateOf === null && (['forming', 'awaiting', 'confirmed'].includes(p.stage) || (p.times.outcome !== null && p.times.outcome >= n - KEEP_CLOSED_BARS)));
  const mine = r.patterns.filter((p: any) => p.ticker === 'DBL');
  assert.deepEqual(mine.map((p: any) => p.id).sort(), kept.map(p => p.id).sort());
  assert.ok(engine.patterns.some(p => p.duplicateOf !== null || !kept.includes(p)) || kept.length === engine.patterns.length);
  const want = kept.find(p => p.type === 'double_bottom');
  assert.ok(want, `the engine finds the double bottom: ${engine.patterns.map(p => `${p.type}:${p.stage}`)}`);
  const row = mine.find((p: any) => p.id === want.id);
  const universeRow = daily.app.state().current!.desc.rows.find(x => x.ticker === 'DBL')!;
  assert.deepEqual({ ticker: row.ticker, name: row.name, sector: row.sector, tf: row.tf, type: row.type, dir: row.dir, stage: row.stage },
    { ticker: 'DBL', name: 'Double Co', sector: universeRow.sector, tf: '1D', type: 'double_bottom', dir: 1, stage: want.stage === 'ambiguous' ? 'failed' : want.stage });
  assert.equal(row.t_start, bars.T[want.times.start]); assert.equal(row.t_seen, bars.T[want.times.firstSeen]);
  assert.equal(row.t_confirmed, bars.T[want.times.confirmed!]);
  assert.equal(row.t_outcome, want.times.outcome === null ? null : bars.T[want.times.outcome]);
  const close = bars.C[last];
  assert.ok(near(row.close, close)); assert.ok(near(row.breakout, want.levels.breakout)); assert.ok(near(row.target, want.levels.target));
  assert.ok(near(row.invalidation, want.levels.invalidation)); assert.ok(near(row.height, want.levels.height));
  assert.equal(row.to_breakout, null, 'after the breakout');
  assert.ok(near(row.to_target, (want.levels.target! - close) / close, 1e-5));
  assert.ok(near(row.progress, (close - want.levels.breakout) / (want.levels.target! - want.levels.breakout), 1e-5));
  assert.equal(row.rr, ['forming', 'awaiting', 'confirmed'].includes(row.stage) ? row.rr : null, 'no reward/risk once closed');
  assert.equal(row.age_bars, last - want.times.confirmed!);
  assert.deepEqual(row.anchors, [...want.anchors].sort((a, b) => a.index - b.index).map(a => ({ role: a.role, t: bars.T[a.index], price: Math.round(a.price * 1e4) / 1e4, kind: a.kind, provisional: a.provisional })));
  /* CP82: a reversal's row opens with the engine's lead-in (the start of the leg into the first bottom, which I68 draws);
     the row's start stays the first bottom's */
  assert.deepEqual(row.anchors.slice(0, 2).map((a: any) => a.role), ['lead_in', 'extreme_1']);
  assert.ok(row.anchors[0].t < row.t_start && row.anchors[1].t === row.t_start, 'the lead-in before the start');
  assert.deepEqual(row.lines.map((l: any) => [l.role, l.a.t, l.b.t]), want.lines.map(l => [l.role, bars.T[l.a.index], bars.T[l.b.index]]));
  assert.equal(row.value20, universeRow.adv20_idr, 'ADV20 of the universe row (close x volume, newest 20 sessions)');
  assert.equal(row.rvol, 1, 'a constant volume');
  assert.equal(row.textbook, want.flags.textbook === true); assert.equal(row.lower_tf, false); assert.equal(row.box_bars, null); assert.equal(row.vol_ratio, null);
});

test('the row rules on their own: ambiguous is failed, a closed pattern older than the newest 30 bars is left out, a duplicate never shows, the reward/risk before the breakout', () => {
  const T = Array.from({ length: 100 }, (_, i) => `2026-01-${String(i).padStart(3, '0')}`), C = T.map(() => 100), V = T.map(() => 10);
  const base = { id: 'x', type: 'double_bottom', dir: 1 as const, scales: [3], anchors: [], lines: [], fingerprint: {}, checks: [], flags: {},
    levels: { breakout: 110, target: 130, invalidation: 90, height: 20, conditional: true },
    times: { start: 10, firstSeen: 40, structureComplete: 45, confirmed: null as number | null, outcome: null as number | null },
    metrics: { close: 100, toBreakout: null, toTarget: null, progress: null, rr: null, ageBars: 0 }, duplicateOf: null as string | null };
  const stock = { ticker: 'X', name: 'X', sector: null, value20: 5 };
  const rows = patternRows([
    { ...base, id: 'a', stage: 'awaiting' },
    { ...base, id: 'b', stage: 'ambiguous', times: { ...base.times, confirmed: 80, outcome: 80 } },
    { ...base, id: 'c', stage: 'reached', times: { ...base.times, confirmed: 60, outcome: 69 } },
    { ...base, id: 'd', stage: 'reached', times: { ...base.times, confirmed: 60, outcome: 70 } },
    { ...base, id: 'e', stage: 'forming', duplicateOf: 'a' },
  ] as never, T, C, V, stock, '1D');
  assert.deepEqual(rows.map(r => [r.id, r.stage]), [['a', 'awaiting'], ['b', 'failed'], ['d', 'reached']]);
  const a = rows[0];
  assert.equal(a.to_breakout, 0.1); assert.equal(a.to_target, 0.3); assert.equal(a.rr, 3); assert.equal(a.progress, null);
  assert.equal(a.age_bars, 99 - 40); assert.equal(a.t_confirmed, null); assert.equal(a.value20, 5); assert.equal(a.rvol, 1);
  assert.equal(rows[2].progress, -0.5); assert.equal(rows[2].rr, null); assert.equal(rows[2].age_bars, 99 - 60);
  assert.equal(barKeyOut('2026-12-14T13:00'), '2026-12-14 13:00'); assert.equal(barKeyOut('2026-12-14'), '2026-12-14');
  assert.equal(rvolAt([...Array(20).fill(10), 30], 20), 3); assert.equal(rvolAt([null, ...Array(19).fill(10), 30], 20), null); assert.equal(rvolAt([1, 2], 1), null);
});
test('CP83: how a row ended and why, in plain words; a pattern that ended before its breakout has no target and no invalidation', () => {
  const T = Array.from({ length: 100 }, (_, i) => `2026-01-${String(i).padStart(3, '0')}`), C = T.map(() => 100), V = T.map(() => 10);
  const base = { id: 'x', type: 'falling_wedge', dir: 1 as const, scales: [3], anchors: [], lines: [], fingerprint: {}, checks: [], flags: {} as Record<string, unknown>,
    levels: { breakout: 110, target: 130, invalidation: 90, height: 20, conditional: true },
    times: { start: 10, firstSeen: 40, structureComplete: 45, confirmed: null as number | null, outcome: null as number | null },
    metrics: { close: 100, toBreakout: null, toTarget: null, progress: null, rr: null, ageBars: 0 }, duplicateOf: null as string | null };
  const stock = { ticker: 'X', name: 'X', sector: null, value20: 5 };
  const rows = patternRows([
    { ...base, id: 'act', stage: 'awaiting' },
    { ...base, id: 'down', stage: 'failed', flags: { deadReason: 'close below the lower line' }, times: { ...base.times, outcome: 90 } },
    { ...base, id: 'late', stage: 'expired', dir: -1, flags: { deadReason: 'formation too long' }, times: { ...base.times, outcome: 91 },
      levels: { breakout: 90, target: 70, invalidation: 110, height: 20, conditional: true } },
    { ...base, id: 'inv', stage: 'failed', flags: { deadReason: 'invalidation' }, times: { ...base.times, confirmed: 85, outcome: 92 } },
    { ...base, id: 'time', stage: 'expired', flags: { deadReason: 'no outcome in time' }, times: { ...base.times, confirmed: 60, outcome: 93 } },
    { ...base, id: 'hit', stage: 'reached', flags: { deadReason: 'target' }, times: { ...base.times, confirmed: 60, outcome: 94 } },
  ] as never, T, C, V, stock, '1D');
  const by = Object.fromEntries(rows.map(r => [r.id, r]));
  assert.deepEqual(rows.map(r => [r.id, r.end_kind]), [['act', null], ['down', 'no_breakout'], ['late', 'no_breakout'], ['inv', 'failed'], ['time', 'expired'], ['hit', 'reached']]);
  assert.equal(by.act.end_reason, null); assert.equal(by.act.target, 130); assert.equal(by.act.invalidation, 90);
  assert.equal(by.down.end_reason, 'broke the other way: closed below the lower line');
  assert.equal(by.late.end_reason, 'ran out of time: the pattern took too long to break out');
  for(const r of [by.down, by.late]) { assert.equal(r.target, null); assert.equal(r.invalidation, null); assert.equal(r.to_target, null); assert.equal(r.rr, null); assert.ok(r.breakout !== null) }
  assert.equal(by.inv.end_reason, 'fell below its invalidation after the breakout'); assert.equal(by.inv.target, 130); assert.equal(by.inv.invalidation, 90);
  assert.equal(by.time.end_reason, 'reached neither its target nor its invalidation in time after the breakout');
  assert.equal(by.hit.end_reason, 'reached its target');
});

test('the cache is shared: a second POST and GET read the same scan at once; concurrent POSTs join one scan', async () => {
  const body = { timeframes: ['1D'], profile: 'strict' };
  const a = (await scan(daily.port, body)).last;
  const starts = () => logs.events('patterns_start').filter(l => l.profile === 'strict' && l.timeframe === '1D').length;
  const before = starts();
  const b = await call(daily.port, 'POST', '/v1/patterns', body, auth());
  assert.equal(b.status, 200); assert.equal(b.body.key, a.body.key);
  assert.ok(b.raw.equals(a.raw), 'the same bytes');
  const g = await call(daily.port, 'GET', `/v1/patterns/${a.body.key}`, undefined, auth());
  assert.equal(g.status, 200); assert.equal(g.headers.etag, b.headers.etag);
  assert.equal(starts(), before, 'no second scan');
  // the loose profile is another scan; two callers at once join it
  const [x, y] = await Promise.all([call(daily.port, 'POST', '/v1/patterns', { timeframes: ['1D'], profile: 'loose' }, auth()),
    call(daily.port, 'POST', '/v1/patterns', { profile: 'loose', timeframes: ['1D'] }, auth())]);
  assert.equal(x.body.key, y.body.key); assert.notEqual(x.body.key, a.body.key);
  assert.equal(logs.events('patterns_start').filter(l => l.profile === 'loose').length, 1);
  const done = (await scan(daily.port, { timeframes: ['1D'], profile: 'loose' })).last;
  assert.equal(done.body.result.profile, 'loose');
  const looseFound = scanPatterns({ T: doubleRows().map(r => r[0] as string), O: doubleRows().map(r => r[1] as number), H: doubleRows().map(r => r[2] as number), L: doubleRows().map(r => r[3] as number), C: doubleRows().map(r => r[4] as number), V: doubleRows().map(r => r[5] as number) }, FLAG_V0_LOOSE);
  assert.ok(done.body.result.patterns.filter((p: any) => p.ticker === 'DBL').length <= looseFound.patterns.length);
});

test('refusals: a timeframe the publication does not serve 400 TIMEFRAME_UNAVAILABLE naming it; bodies by field; an unknown key 404; the key and the method', async () => {
  const { port } = daily;
  const four = await call(port, 'POST', '/v1/patterns', { timeframes: ['1D', '4h'], profile: 'strict' }, auth());
  assert.equal(four.status, 400);
  assert.deepEqual([four.body.error.code, four.body.error.field, four.body.error.details], ['TIMEFRAME_UNAVAILABLE', 'timeframes', { timeframes: ['4h'], served: ['1D'] }]);
  assert.match(four.body.error.message, /4h.*choose among 1D/);
  const quarter = await call(port, 'POST', '/v1/patterns', { timeframes: ['15m'], profile: 'strict' }, auth());
  assert.deepEqual([quarter.status, quarter.body.error.code, quarter.body.error.details], [400, 'TIMEFRAME_UNAVAILABLE', { timeframes: ['15m'], served: ['1D'] }], '15m is a timeframe of the scan (CP63), unserved here');
  const bad = await call(port, 'POST', '/v1/patterns', { timeframes: ['5m'], profile: 'strict' }, auth());
  assert.match(bad.body.error.message, /1 to 4 different timeframes of 1D, 4h, 1h, 15m/, 'derived from PATTERN_TFS');
  for (const [body, field] of [[{ timeframes: [], profile: 'strict' }, 'timeframes'], [{ timeframes: ['1D', '1D'], profile: 'strict' }, 'timeframes'],
    [{ timeframes: ['5m'], profile: 'strict' }, 'timeframes'], [{ timeframes: ['1D', '4h', '1h', '15m', '5m'], profile: 'strict' }, 'timeframes'],
    [{ timeframes: '1D', profile: 'strict' }, 'timeframes'], [{ timeframes: ['1D'] }, 'profile'],
    [{ timeframes: ['1D'], profile: 'tight' }, 'profile'], [{ timeframes: ['1D'], profile: 'strict', score: 1 }, 'score'], [[], 'body']] as [unknown, string][]) {
    const r = await call(port, 'POST', '/v1/patterns', body, auth());
    assert.equal(r.status, 422, JSON.stringify(body)); assert.deepEqual([r.body.error.code, r.body.error.field], ['INVALID_INPUT', field], JSON.stringify(r.body));
  }
  for (const key of ['0'.repeat(32), 'not-a-key', '']) {
    const r = await call(port, 'GET', `/v1/patterns/${key}`, undefined, auth());
    assert.equal(r.status, 404); assert.deepEqual([r.body.error.code, r.body.error.field], ['NOT_FOUND', 'key']);
  }
  assert.equal((await call(port, 'GET', '/v1/patterns', undefined, auth())).status, 405);
  assert.equal((await call(port, 'POST', '/v1/patterns', { timeframes: ['1D'], profile: 'strict' })).status, 401);
});

test('an intraday timeframe: the 1h scan runs on its frame (loaded on first use), its keys carry the clock with a space', async () => {
  const pub = publication();
  pub.intraday = { '1h': intradayDoc(pub.prices as Record<string, unknown[][]>, '1h', { sessions: 40, per: 5 }) } as never;
  const w = await start(pub);
  const { first, last } = await scan(w.port, { timeframes: ['1h', '1D'], profile: 'loose' });
  assert.equal(first.status, 202);
  assert.equal(last.status, 200, JSON.stringify(last.body).slice(0, 300));
  const r = last.body.result;
  assert.deepEqual(Object.keys(r.timeframes), ['1D', '1h'], 'in the page\'s order');
  const h = r.timeframes['1h'];
  assert.match(h.as_of, /^2026-10-27 \d\d:\d\d$/);
  const cur = w.app.state().current!, rows = cur.desc.rows.length;
  assert.equal(h.stocks, rows);
  assert.equal(h.data_version, dataVersion('1h', cur.files.price, cur.intraday['1h'].sha256), 'the intraday file and the price file');
  assert.notEqual(h.data_version, r.timeframes['1D'].data_version);
  assert.equal(h.scanned + h.skipped.reduce((a: number, s: any) => a + s.count, 0), rows);
  assert.ok(h.skipped.some((s: any) => s.reason === 'stale'));
  for (const p of r.patterns.filter((x: any) => x.tf === '1h')) for (const k of ['t_start', 't_seen']) assert.match(p[k], /^\d{4}-\d\d-\d\d \d\d:\d\d$/);
  assert.deepEqual(w.app.frames.view().map(v => [v.timeframe, v.users]), [['1h', 0]], 'the frame held, idle after the scan');
  // a 4h scan on this publication is refused, naming 4h only
  const four = await call(w.port, 'POST', '/v1/patterns', { timeframes: ['4h', '1h'], profile: 'loose' }, auth());
  assert.deepEqual([four.status, four.body.error.details], [400, { timeframes: ['4h'], served: ['1D', '1h'] }]);
});

/* EXEC-CHART-PATTERNS PS-R3, CP63 (the user 2026-12-18: "15") and PS-R8, CP68 A ("tight kita exclude untuk time frame di
   bawah 1 jam"): an `intraday-{tf}` file whose stock TGT has, on 15m and on 1h, the same bars: the tight flag series of
   apps/edge-bff/chartpatterns/tests/tightflag.test.ts (SYNTHETIC), `per` bars a session `minutes` apart from 09:00 WIB,
   the sessions ending at the publication's. The worker hands the engine the frame's keys; the engine reads the bar length
   from them and holds the tight flag back on 15m. */
function tightCloses(): number[] {
  const c: number[] = []; for (let i = 0; i < 30; i++) c.push(104 + (i % 4 < 2 ? 0.3 : -0.3));
  let p = 104;
  for (const [to, n] of [[106, 10], [104, 10], [100, 4], [130, 8], [121, 5], [145, 8]] as [number, number][]) { const s = (to - p) / n; for (let i = 1; i <= n; i++) c.push(p + s * i); p = to }
  return c;
}
function tightDoc(tf: string, minutes: number, per: number) {
  const cl = tightCloses(), OFFSET = 7 * 3600, days = walk(1, Math.ceil(cl.length / per)).map(r => r[0] as string);
  const cols: Record<string, unknown[]> = { t: [], ts: [], o: [], h: [], l: [], c: [], v: [] };
  cl.forEach((c, k) => {
    const [y, m, d] = days[Math.floor(k / per)].split('-').map(Number), o = k ? cl[k - 1] : c;
    cols.t.push('TGT'); cols.ts.push(Date.UTC(y, m - 1, d, 9, (k % per) * minutes) / 1000 - OFFSET);
    cols.o.push(o); cols.h.push(Math.max(o, c) + 0.2); cols.l.push(Math.min(o, c) - 0.2); cols.c.push(c); cols.v.push(1000);
  });
  return { schema_version: 1, dataset: 'intraday', name: `intraday-${tf}`, timeframe: tf, timezone: 'Asia/Jakarta', utc_offset_seconds: OFFSET,
    bars_per_year: 1215, window_bars: 1500, columns: ['t', 'ts', 'o', 'h', 'l', 'c', 'v'], ...cols,
    tickers: [{ t: 'TGT', first: cols.ts[0], last: cols.ts[cl.length - 1], rows: cl.length }], sessions: { incomplete: [], before_depth: [] } };
}

test('15m (CP63): scanned on its frame beside 1h; the same bars give the tight flag and the Lower TF patterns on 1h and not on 15m (CP68 A, CP214), the others alike', async () => {
  const pub = publication();
  (pub.prices as Record<string, unknown[][]>).TGT = walk(11, 320);
  (pub.ref as unknown[][]).push(['TGT', 'Tight Co', 'stock', 'Industrials', 'Machinery']);
  pub.intraday = { '15m': tightDoc('15m', 15, 24), '1h': tightDoc('1h', 60, 6) } as never;
  const w = await start(pub);
  const { last } = await scan(w.port, { timeframes: ['15m', '1h'], profile: 'strict' });
  assert.equal(last.status, 200, JSON.stringify(last.body).slice(0, 300));
  const r = last.body.result, cur = w.app.state().current!;
  assert.deepEqual(Object.keys(r.timeframes), ['1h', '15m'], 'in the fixed order');
  assert.equal(r.timeframes['15m'].data_version, dataVersion('15m', cur.files.price, cur.intraday['15m'].sha256));
  assert.match(r.timeframes['15m'].as_of, /^2026-10-27 \d\d:\d\d$/);
  const of = (tf: string) => r.patterns.filter((p: any) => p.ticker === 'TGT' && p.tf === tf);
  const hour = of('1h'), quarter = of('15m');
  assert.ok(hour.some((p: any) => p.type === 'bullish_tight_flag'), `1h: ${hour.map((p: any) => p.type)}`);
  assert.deepEqual(quarter.filter((p: any) => /_tight_flag$/.test(p.type)), [], 'no tight flag on 15m');
  assert.deepEqual([quarter, hour].map(rows => rows.some((p: any) => p.lower_tf)), [false, true], 'a Lower TF pattern on 1h, none on 15m');
  const rest = (rows: any[]) => rows.filter(p => !/_tight_flag$/.test(p.type) && !p.lower_tf).map(p => [p.type, p.stage, p.close, p.breakout, p.target]).sort();
  assert.ok(rest(quarter).length > 0, 'the stock is scanned on 15m');
  assert.deepEqual(rest(quarter), rest(hour), 'every other family the same on both');
  for (const k of ['t_start', 't_seen']) for (const p of quarter) assert.match(p[k], /^\d{4}-\d\d-\d\d \d\d:\d\d$/);
  /* the engine itself, on the frame's keys: the bar length it read */
  const bars = (minutes: number, per: number) => { const d = tightDoc('x', minutes, per); return { T: (d.ts as number[]).map(s => new Date((s + 7 * 3600) * 1000).toISOString().slice(0, 16)), O: d.o as number[], H: d.h as number[], L: d.l as number[], C: d.c as number[], V: d.v as number[] } };
  assert.equal(scanPatterns(bars(15, 24), FLAG_V0).input.barMinutes, 15); assert.equal(scanPatterns(bars(60, 6), FLAG_V0).input.barMinutes, 60);
  assert.deepEqual(w.app.frames.view().map(v => v.timeframe).sort(), ['15m', '1h']);
});

test('a scan stopped by a publication swap: its chunks are cancelled in the pool, no thread is killed, its key answers 404 and the next POST scans the new data', async () => {
  const w = await start(publication({}, 40, 600), {}, { slots: 1, chunk: 1 });
  const killed = w.app.pool.stats.killed;
  const first = await call(w.port, 'POST', '/v1/patterns', { timeframes: ['1D'], profile: 'loose' }, auth());
  assert.equal(first.status, 202);
  await until(async () => (await call(w.port, 'GET', `/v1/patterns/${first.body.key}`, undefined, auth())).body.progress > 0);
  // a new publication: other prices, so another snapshot; the old one is retired at once (no version is pinned here)
  const next = publication({ finished_at: '2026-10-28T13:03:23Z' }, 40, 600);
  (next.prices as Record<string, unknown[][]>).T000 = walk(999, 600);
  w.fake.publish(next);
  await w.app.refresher.tick();
  assert.equal(w.app.state().current!.finished_at, '2026-10-28T13:03:23Z');
  const gone = await call(w.port, 'GET', `/v1/patterns/${first.body.key}`, undefined, auth());
  assert.deepEqual([gone.status, gone.body.error.code, gone.body.error.field], [404, 'NOT_FOUND', 'key']);
  assert.ok(w.app.patterns.stats.stopped >= 1, 'stopped while it ran');
  await until(() => !w.app.pool.lanesView()[SYSTEM] && w.app.pool.threads.every(t => !t.busy) && w.app.pool.queued === 0);
  assert.equal(w.app.pool.stats.killed, killed, 'the cancel flag stopped the chunk, no thread was terminated');
  assert.ok(w.app.pool.threads.every(t => t.alive));
  assert.deepEqual(w.app.patterns.view().held, []);
  assert.equal(w.app.patterns.view().free, 1, 'the slot is back');
  assert.ok(logs.events('patterns').some(l => l.status === 'stopped'));
  // the worker serves the scan of the new publication
  const again = await call(w.port, 'POST', '/v1/patterns', { timeframes: ['1D'], profile: 'loose' }, auth());
  assert.notEqual(again.body.key, first.body.key);
  w.app.patterns.close();
  await until(() => !w.app.pool.lanesView()[SYSTEM] && w.app.pool.threads.every(t => !t.busy));
  assert.equal(w.app.pool.stats.killed, killed);
});

test('UD670: no pattern reaches over a suspension of more than 60 market days (ERRORS M1478); one over a shorter gap is found as before', async () => {
  const pub = publication({}, 3, 420) as ReturnType<typeof publication> & { prices: Record<string, unknown[][]>; ref: string[][] };
  const days = pub.prices.IHSG.map(r => r[0] as string), cl = closes(), n = days.length;
  // the double bottom, then `away` market days without a bar, then three bars at its last close
  const back = (away: number) => { const at = n - 3 - away - cl.length, last = cl[cl.length - 1];
    assert.ok(at >= 0, 'the calendar holds the formation and the gap');
    const row = (d: string, o: number, c: number) => [d, o, Math.max(o, c) + 0.2, Math.min(o, c) - 0.2, c, 1000];
    return [...cl.map((c, i) => row(days[at + i], i ? cl[i - 1] : c, c)), ...days.slice(-3).map(d => row(d, last, last))] };
  pub.prices.BACK = back(61); pub.prices.NEAR = back(60);
  for (const t of ['BACK', 'NEAR']) pub.ref.push([t, t, 'stock', 'Energy', 'Coal']);
  const { app, port } = await start(pub);
  assert.deepEqual(Object.keys(app.state().current!.desc.restarts), ['BACK']);
  const { last } = await scan(port, { timeframes: ['1D'], profile: 'strict' });
  assert.equal(last.status, 200);
  const of = (t: string) => (last.body.result.patterns as { ticker: string }[]).filter(r => r.ticker === t).length;
  assert.ok(of('NEAR') > 0, 'the same formation after 60 days away');
  assert.equal(of('BACK'), 0);
  const skipped = last.body.result.timeframes['1D'].skipped as { reason: string; count: number }[];
  assert.ok(skipped.some(x => x.reason === 'insufficient_history' && x.count >= 2), JSON.stringify(skipped));    // SHORT and BACK
});
