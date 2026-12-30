/* EXEC-ALERT-LINE-GAP step 1 (the user 2026-12-18: "Ya, kamu siapkan saja untuk uji beban"; "assuming 10000 alerts"): the
   alert worker's own evaluation loop (loop.ts Evaluator: frames, conditions, triggers) on a synthetic market, terminal-api
   and Redis replaced by in-memory sources. No market data: a deterministic random walk and broker rows of a realistic size
   (backtest-worker tests/lookahead/fixture.ts helpers, more brokers and sessions).

   Scenarios, each reported with its time and the process's memory:
   - cold: the first reading of every alert (every frame built, every condition read);
   - quiet: a reading where nothing changed (the kept readings);
   - tick: every ticker's live daily bar moved (a trading session's reading, the worst case: every ticker at once);
   - publish: a new day of published bars and broker data for every ticker (the evening after the broker data).
   The budget (EXEC-ALERT-LINE-GAP): a tick reading within 5 s of the 15 s cycle.

   Run (from apps/alert-worker):
     node --experimental-strip-types --no-warnings=ExperimentalWarning --import ../backtest-worker/loader/register.mjs \
       scripts/loadtest.ts --alerts 10000 --tickers 950 --flow-tickers 200 --days 750 --brokers 45 --flow-share 0.4
   Prints one JSON line per scenario and a summary. Time depends on the machine: name it with the result.
   `digest`: what the reading decided (every firing and every alert's state); the same flags and seed give the same digests
   before and after a change that only makes the worker faster. `cpu_ms`: the processor time of the reading, every thread
   (the collector's too): what Railway bills, and steadier than `ms` on a busy machine. `heap_held_mb` (with --expose-gc): the heap after a full
   collection; `buffers_mb`: the typed arrays outside it (most of them this script's own broker data); `rss_mb` includes the
   synthetic market itself. `--profile <scenario prefix> <file>` writes a CPU profile of those scenarios. */
import { rng, sessions, ticker } from '../../backtest-worker/tests/lookahead/fixture.ts';
import type { Ticker } from '../../backtest-worker/tests/lookahead/fixture.ts';
import type { BrokerColumns } from '../../edge-bff/backtest/src/core/datafile.ts';
import { Evaluator } from '../src/loop.ts';
import { openOfKey } from '../src/live.ts';
import type { LiveBar } from '../src/live.ts';
import type { History, HistorySource, LiveSource } from '../src/market.ts';
import { Sites } from '../src/sites.ts';
import { createHash } from 'node:crypto';

const arg = (k: string, d: number) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? Number(process.argv[i + 1]) : d };
const ALERTS = arg('alerts', 10000), TICKERS = arg('tickers', 950), FLOW_TICKERS = arg('flow-tickers', 200), DAYS = arg('days', 750),
  BROKERS = arg('brokers', 45), FLOW_SHARE = arg('flow-share', 0.4), TICKS = arg('ticks', 3), SEED = arg('seed', 1);
const r = rng(SEED);

/* ---- the market ---------------------------------------------------------------------------------------------------- */
const ALL = sessions('2023-01-02', DAYS + 1), TODAY = ALL[DAYS], PAST = ALL.slice(0, DAYS);
const name = (k: number) => `T${String(k).padStart(3, '0')}A`;
const CODES = Array.from({ length: BROKERS }, (_, k) => String.fromCharCode(65 + (k % 26)) + String.fromCharCode(65 + Math.floor(k / 26)));

/** A ticker's broker columns on `dates`: about 70% of the brokers a day on Regular, both investor types. */
function columns(t: Ticker, seed: number, upTo: number): BrokerColumns {
  const g = rng(seed), D: number[] = [], B: number[] = [], I: number[] = [], M: number[] = [], V: number[][] = [[], [], [], [], [], []], dates: string[] = [];
  for (let i = 0; i < upTo; i++) {
    dates.push(t.dates[i]);
    const px = t.bars.C[i] as number;
    for (let b = 0; b < BROKERS; b++) {
      if (g() > 0.7) continue;
      const bl = Math.round(g() * 3000), sl = Math.round(g() * 3000);
      D.push(dates.length - 1); B.push(b); I.push(g() < 0.35 ? 0 : 1); M.push(0);
      [bl * 100 * px, sl * 100 * px, bl, sl, 1 + Math.floor(g() * 30), 1 + Math.floor(g() * 30)].forEach((x, k) => V[k].push(x));
    }
  }
  const f = (a: number[]) => Float64Array.from(a);
  return { rows: D.length, dates, brokers: CODES, investor_types: ['Foreign', 'Domestic'], boards: ['Regular', 'Nego', 'Tunai'],
    D: Int32Array.from(D), B: Int32Array.from(B), I: Uint8Array.from(I), M: Uint8Array.from(M), BV: f(V[0]), SV: f(V[1]), BL: f(V[2]), SL: f(V[3]), BF: f(V[4]), SF: f(V[5]) };
}

const stocks = new Map<string, Ticker>();
for (let k = 0; k < TICKERS; k++) stocks.set(name(k), ticker(name(k), 100 + k, ALL));
const ihsg = ticker('IHSG', 11, ALL, true);

class FakeHistory implements HistorySource {
  through = DAYS;                       // the published sessions (the evening's publish adds TODAY)
  private kept = new Map<string, History>();
  history(t: string, tf: string, flow: boolean): Promise<History | null> {
    const s = t === 'IHSG' ? ihsg : stocks.get(t);
    if (!s || tf !== 'D') return Promise.resolve(null);
    const k = `${t}|${flow}`;
    let h = this.kept.get(k);       // terminal-api's files, cached as TerminalHistory caches them: one per ticker, the newest
    if (!h || h.dates.length !== this.through) {
      const n = this.through, cut = <T,>(a: ArrayLike<T>) => Array.from(a).slice(0, n);
      h = { dates: s.dates.slice(0, n), bars: { O: cut(s.bars.O), H: cut(s.bars.H), L: cut(s.bars.L), C: cut(s.bars.C), V: cut(s.bars.V) } as History['bars'],
        generated: `g${n}`, broker: flow && FLOW.has(t) ? { columns: columns(s, 7 + Number(t.slice(1, 4)), n) } : null };
      this.kept.set(k, h);
    }
    return Promise.resolve(h);
  }
  classification() { return Promise.resolve(Object.fromEntries(CODES.map((c, k) => [c, k % 3 ? 'Retail-heavy' : 'Institutional-heavy']))) }
}
class FakeLive implements LiveSource {
  seq = 0;
  read(tf: string, t: string): Promise<LiveBar[]> {
    const s = t === 'IHSG' ? ihsg : stocks.get(t);
    if (!s || tf !== 'D' || this.seq === 0) return Promise.resolve([]);
    const c = (s.bars.C[DAYS] as number) * (1 + 0.001 * Math.sin(this.seq + t.length));
    return Promise.resolve([{ b: openOfKey(TODAY) + 9 * 3600, key: TODAY, o: c, h: c * 1.01, l: c * 0.99, c, v: 1e6, closedMs: null,
      p: openOfKey(PAST[DAYS - 1]) + 9 * 3600, seq: this.seq }]);
  }
}

/* ---- the alerts: popular tickers take most of them (a Zipf-like weight), each with its own settings ------------------- */
const FLOW = new Set(Array.from({ length: Math.min(FLOW_TICKERS, TICKERS) }, (_, k) => name(k)));
const pick = (n: number) => Math.min(n - 1, Math.floor(n * r() ** 2.2));          // most picks near 0
const int = (lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
const close = { kind: 'price', field: 'close' }, low = { kind: 'price', field: 'low' };
function line(): Record<string, unknown> {
  const k = int(0, 5);
  if (k === 0) return { kind: 'indicator', indicator: 'I01', output: 'sma', params: { length: int(5, 200) } };
  if (k === 1) return { kind: 'indicator', indicator: 'I02', output: 'ema', params: { length: int(5, 200) } };
  if (k === 2) return { kind: 'indicator', indicator: 'I27', output: r() < 0.5 ? 'upper' : 'lower', params: { length: int(10, 50), std_dev: [1.5, 2, 2.5][int(0, 2)] } };
  if (k === 3) return { kind: 'indicator', indicator: 'I11', output: 'lower', params: { length: int(10, 50) } };
  if (k === 4) return { kind: 'indicator', indicator: 'I04', output: 'hma', params: { length: int(5, 60) } };
  return { kind: 'indicator', indicator: 'I10', output: 'upper', params: { length: int(10, 60) } };
}
function flowLine(): Record<string, unknown> {
  const k = int(0, 2), window = int(5, 60), top = int(1, 10);
  if (k === 0) return { kind: 'flow', metric: 'FL43', output: 'value', params: { scope: 'topn', top, rank: ['net_buy', 'gross_buy', 'net_sell'][int(0, 2)], window } };
  if (k === 1) return { kind: 'flow', metric: 'FL43', output: 'value', params: { scope: 'selected', brokers: [CODES[int(0, BROKERS - 1)], CODES[int(0, BROKERS - 1)]], window } };
  return { kind: 'flow', metric: 'FL42', output: 'value', params: { top, window } };
}
const alerts: unknown[] = [];
for (let k = 0; k < ALERTS; k++) {
  const flow = r() < FLOW_SHARE;
  const t = flow ? name(pick(FLOW.size)) : name(pick(TICKERS));
  const rhs = flow ? flowLine() : line(), lhs = r() < 0.5 ? close : low;
  // a line that holds the bar's own high or low (Donchian) is crossed one way only (the grammar's rule)
  const cross = (rhs as { indicator?: string }).indicator === 'I10' ? 'crosses_above' : 'crosses';
  // every alert compares a price with a line, so a Flow alert reads the bars too: read on the live bar against the latest
  // published line (EXEC-ALERT-LINE-GAP decision 6), the heaviest case; a distance from the line for a share of them
  const test = r() < 0.25 ? { kind: 'value', metric: { kind: 'transform', fn: 'pct_distance', of: rhs }, op: r() < 0.5 ? 'gt' : 'lt', value: (r() - 0.5) * 10 }
    : r() < 0.5 ? { kind: 'state', lhs, op: r() < 0.5 ? 'gt' : 'lt', rhs } : { kind: 'event', within: 1, signal: { lhs, op: cross, rhs } };
  alerts.push({ alert_id: `a_${String(k).padStart(20, '0')}`, ticker: t, timeframe: '1D', trigger: 'bar', state: null, conditions: [{ kind: 'test', test }] });
}

/* ---- the run -------------------------------------------------------------------------------------------------------- */
const hist = new FakeHistory(), live = new FakeLive(), sites = new Sites();
let now = Date.parse(`${TODAY}T10:00:00+07:00`);
const ev = new Evaluator(sites, hist, live, { now: () => now });
const mb = () => Math.round(process.memoryUsage().rss / 2 ** 20);
/** the heap still held after a full collection (run with --expose-gc; else the heap as it stands) */
const held = () => { (globalThis as { gc?: () => void }).gc?.(); return Math.round(process.memoryUsage().heapUsed / 2 ** 20) };
const tBuild = performance.now();
sites.exchange('beta', 'v1', alerts, []);
const counts = sites.counts().beta;
const out: Record<string, unknown>[] = [];
/* what a reading decided, as one fingerprint: every firing (id, bar, values, state) and every alert's state after it. Two
   runs with the same flags and seed must print the same `digest` per scenario: the measure that a change of the worker's
   speed changed nothing an alert does. */
const fired: unknown[] = [], record = sites.record.bind(sites);
sites.record = (site, id, firings, state) => { for (const f of firings) fired.push(f); record(site, id, firings, state) };
const digest = () => {
  const h = createHash('sha256');
  h.update(JSON.stringify(fired, (k, v) => k === 'arm' && v === null ? undefined : v)); fired.length = 0;      // these alerts have no arm: a build without it decides the same
  for (const a of sites.alerts('beta')) h.update(a.alert_id + JSON.stringify(a.state));
  return h.digest('hex').slice(0, 16);
};
/* --profile <scenario prefix> <file>: a CPU profile of the scenarios whose name starts with the prefix (e.g. tick, publish) */
const PROFILE = (() => { const i = process.argv.indexOf('--profile'); return i > 0 ? { of: process.argv[i + 1], file: process.argv[i + 2] } : null })();
const inspector = PROFILE ? await import('node:inspector/promises') : null, session = inspector ? new inspector.Session() : null;
if (session) { session.connect(); await session.post('Profiler.enable'); await session.post('Profiler.setSamplingInterval', { interval: 500 }) }
const profiles: unknown[] = [];
const run = async (scenario: string) => {
  const prof = !!session && scenario.startsWith(PROFILE!.of);
  if (prof) await session!.post('Profiler.start');
  const cpu0 = process.cpuUsage(), t0 = performance.now(), rep = await ev.cycle(), ms = Math.round(performance.now() - t0), cpu = process.cpuUsage(cpu0);
  if (prof) profiles.push((await session!.post('Profiler.stop')).profile);
  const row = { scenario, ms, cpu_ms: Math.round((cpu.user + cpu.system) / 1000), alerts: rep?.alerts, pairs: rep?.pairs, read: rep?.read, failed: rep?.failed, firings: rep?.firings, digest: digest(), rss_mb: mb(), heap_held_mb: held(), buffers_mb: Math.round(process.memoryUsage().arrayBuffers / 2 ** 20) };
  out.push(row); console.log(JSON.stringify(row));
  sites.exchange('beta', 'v1', null, []);
};
console.log(JSON.stringify({ setup: { alerts: ALERTS, readable: counts.alerts, unreadable: counts.unreadable, tickers: TICKERS, flow_tickers: FLOW.size, days: DAYS, brokers: BROKERS,
  flow_share: FLOW_SHARE, held_ms: Math.round(performance.now() - tBuild), node: process.version, cpus: (await import('node:os')).cpus().length } }));
const firstUnreadable = sites.alerts('beta').find(a => a.error);
if (firstUnreadable) console.log(JSON.stringify({ unreadable_example: firstUnreadable.error }));
await run('cold');
await run('quiet');
for (let k = 1; k <= TICKS; k++) { live.seq = k; now += 15_000; await run(`tick ${k}`) }
hist.through = DAYS + 1; live.seq = 0; now = Date.parse(`${TODAY}T19:30:00+07:00`);
await run('publish');
await run('quiet after publish');
if (PROFILE) (await import('node:fs')).writeFileSync(PROFILE.file, JSON.stringify(profiles));
const ticks = out.filter(o => String(o.scenario).startsWith('tick')).map(o => o.ms as number);
console.log(JSON.stringify({ summary: { tick_ms_max: Math.max(...ticks), tick_ms_mean: Math.round(ticks.reduce((a, b) => a + b, 0) / ticks.length), budget_ms: 5000,
  within_budget: Math.max(...ticks) <= 5000, rss_mb_max: Math.max(...out.map(o => o.rss_mb as number)) } }));
