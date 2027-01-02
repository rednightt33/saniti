/* EXEC-TERMINAL-ALERTS A5: the worker end to end on the look-ahead gate's market (backtest-worker tests/lookahead/
   fixture.ts: daily bars and broker rows), with terminal-api and Redis replaced by fakes:
   - the exchange (sites.ts): a worker without a feed asks for it (resend); a feed replaces the last one; an alert it
     cannot read is held with its error and never read; firings wait until acknowledged; a definition edited in edge-bff
     takes edge-bff's state, the worker keeps its own otherwise;
   - a price alert: nothing on the first reading, then the live D bar from Redis joined by its link fires once per bar;
     a live bar whose link does not reach the published bars is not read;
   - a Flow alert: three data dates published at once fire day by day with their data dates (UD329 2A);
   - a drawing condition follows its drawing: a new geometry in the feed is read at once. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { brokerColumns, head, market } from '../../backtest-worker/tests/lookahead/fixture.ts';
import { Evaluator } from '../src/loop.ts';
import { openOfKey } from '../src/live.ts';
import type { LiveBar } from '../src/live.ts';
import type { History, HistorySource, LiveSource } from '../src/market.ts';
import { Sites } from '../src/sites.ts';

const M = market(), A = M.stocks[0], CLS = { AA: 'Institutional-heavy', BK: 'Retail-heavy', SQ: 'Institutional-heavy', YP: 'Retail-heavy', XL: 'Mixed' };
const ID = (k: number) => `a_${String(k).padStart(20, '0')}`;

class FakeHistory implements HistorySource {
  through = 500;
  history(ticker: string, tf: string, flow: boolean): Promise<History | null> {
    const t = ticker === 'IHSG' ? M.ihsg : M.stocks.find(s => s.ticker === ticker);
    if (!t || tf !== 'D') return Promise.resolve(null);
    const h = head(t, this.through), last = h.dates[h.dates.length - 1];
    return Promise.resolve({ dates: h.dates, bars: h.bars, generated: `g${this.through}`,
      broker: flow && M.rows[ticker] ? { columns: brokerColumns(M.rows[ticker].filter(r => r.d <= last)) } : null });
  }
  classification() { return Promise.resolve(CLS) }
}
class FakeLive implements LiveSource {
  bars: LiveBar[] = [];
  read(tf: string, ticker: string) { return Promise.resolve(tf === 'D' && ticker === A.ticker ? this.bars : []) }
}
const nextDay = (d: string) => { let t = Date.parse(d + 'T00:00:00Z') + 86400000; while ([0, 6].includes(new Date(t).getUTCDay())) t += 86400000; return new Date(t).toISOString().slice(0, 10) };
const liveBar = (key: string, prevKey: string, c: number, linked = true): LiveBar =>
  ({ b: openOfKey(key) + 9 * 3600, key, o: c, h: c * 1.01, l: c * 0.99, c, v: 1000, closedMs: null, p: linked ? openOfKey(prevKey) + 9 * 3600 : null, seq: 1 });

function setup() {
  const hist = new FakeHistory(), live = new FakeLive(), sites = new Sites();
  let now = Date.parse(A.dates[hist.through - 1] + 'T17:00:00+07:00');
  const ev = new Evaluator(sites, hist, live, { now: () => now });
  return { hist, live, sites, ev, at: (ms: number) => { now = ms }, now: () => now };
}
const priceAlert = (k: number, value: number, trigger = 'bar') => ({ alert_id: ID(k), ticker: A.ticker, timeframe: '1D', trigger, state: null,
  conditions: [{ kind: 'test', test: { kind: 'state', lhs: { kind: 'price', field: 'close' }, op: 'gt', rhs: { value } } }] });

test('the exchange: resend without a feed, an unreadable alert held, firings kept until acknowledged', async () => {
  const { sites, ev } = setup();
  assert.equal(sites.exchange('beta', 'v0', null, []).resend, true);
  sites.exchange('beta', 'v1', [priceAlert(1, 1), { ...priceAlert(2, 1), conditions: [{ kind: 'test', test: { kind: 'state' } }] }, { alert_id: 'bad' }], []);
  assert.deepEqual(sites.counts().beta, { alerts: 2, unreadable: 1, pending: 0 });
  const r = await ev.cycle();
  assert.equal(r!.alerts, 1);
  assert.equal(sites.exchange('beta', 'v1', null, []).resend, false);
  assert.equal(sites.exchange('live', 'v1', null, []).resend, true, 'each site apart');
});

test('a price alert: after hours the first reading fires the newest closed candle that holds (UD470 B), once; the live D bar joined by its link fires once per bar', async () => {
  const { hist, live, sites, ev } = setup();
  const last = A.dates[hist.through - 1], close = A.bars.C[hist.through - 1] as number;
  sites.exchange('beta', 'v1', [priceAlert(3, close * 0.5)], []);
  await ev.cycle();
  let out = sites.exchange('beta', 'v1', null, []);
  assert.deepEqual(out.firings.map(f => [f.bar_time, f.at_creation]), [[last, true]], 'the condition already met: it fires at once');
  assert.equal((out.states[ID(3)] as { seen?: string }).seen, last);
  sites.exchange('beta', 'v1', null, out.firings.map(f => f.firing_id));
  await ev.cycle();
  assert.equal(sites.exchange('beta', 'v1', null, []).firings.length, 0, 'once, not at every reading');
  // a live bar whose link is unknown is not joined: nothing read
  live.bars = [liveBar(nextDay(last), last, close * 2, false)];
  await ev.cycle();
  assert.equal(sites.exchange('beta', 'v1', null, []).firings.length, 0);
  live.bars = [liveBar(nextDay(last), last, close * 2)];
  await ev.cycle();
  out = sites.exchange('beta', 'v1', null, []);
  assert.deepEqual(out.firings.map(f => [f.alert_id, f.bar_time, f.late, f.values.close]), [[ID(3), nextDay(last), false, close * 2]]);
  await ev.cycle();
  const again = sites.exchange('beta', 'v1', null, [out.firings[0].firing_id]);
  assert.equal(again.firings.length, 0, 'acknowledged, and the bar does not fire twice');
});

test('a Flow alert: three data dates published at once fire day by day, each with its data date', async () => {
  const { hist, sites, ev, at } = setup();
  const flowAlert = { alert_id: ID(4), ticker: A.ticker, timeframe: '1D', trigger: 'bar', state: null,
    conditions: [{ kind: 'test', test: { kind: 'value', metric: { kind: 'transform', fn: 'change', of: { kind: 'flow', metric: 'FL01', output: 'buy' }, args: { bars: 1 } }, op: 'gt', value: -1e18 } }] };
  sites.exchange('beta', 'v1', [flowAlert], []);
  assert.equal(sites.alerts('beta')[0].error, undefined, JSON.stringify(sites.alerts('beta')[0].error));
  assert.equal(sites.alerts('beta')[0].reads_flow, true);
  await ev.cycle();
  // UD470 B: the first reading fires the newest data date when it already holds (this condition always holds), once
  const first = sites.exchange('beta', 'v1', null, []);
  const rows0 = new Set(M.rows[A.ticker].map(r => r.d)), newest = A.dates.slice(0, 500).filter(d => rows0.has(d)).pop();
  assert.deepEqual(first.firings.map(f => [f.data_date, f.at_creation]), [[newest, true]]);
  sites.exchange('beta', 'v1', null, first.firings.map(f => f.firing_id));
  hist.through = 503;
  at(Date.parse(A.dates[502] + 'T19:00:00+07:00'));
  await ev.cycle();
  const out = sites.exchange('beta', 'v1', null, []);
  const rows = new Set(M.rows[A.ticker].map(r => r.d)), expect = A.dates.slice(500, 503).filter(d => rows.has(d));
  assert.ok(expect.length >= 1);
  assert.deepEqual(out.firings.map(f => f.data_date), expect);
});

test('a drawing condition follows its drawing; an edit in edge-bff resets the state, a new geometry does not', async () => {
  const { hist, live, sites, ev } = setup();
  const last = A.dates[hist.through - 1], close = A.bars.C[hist.through - 1] as number;
  const line = (price: number) => ({ id: 'h1', type: 'horizontal-line', points: [{ time: A.dates[10], price }] });
  const alert = (price: number, op = 'gt') => ({ alert_id: ID(5), ticker: A.ticker, timeframe: '1D', trigger: 'bar', state: { v: 1, seen: '1999-01-01' },
    conditions: [{ kind: 'drawing', subject: { kind: 'price', field: 'close' }, op, drawing: { set_id: 'chart', drawing_id: 'h1' }, geometry: line(price) }] });
  live.bars = [liveBar(nextDay(last), last, close)];
  sites.exchange('beta', 'v1', [alert(close * 2)], []);
  await ev.cycle();
  assert.equal(sites.exchange('beta', 'v1', null, []).firings.length, 0, 'the close is under the line');
  const before = sites.alerts('beta')[0].state;
  sites.exchange('beta', 'v2', [alert(close * 0.5)], []);          // the line moved under the price
  assert.deepEqual(sites.alerts('beta')[0].state, before, 'the geometry is not the definition');
  await ev.cycle();
  assert.equal(sites.exchange('beta', 'v2', null, []).firings.length, 1);
  sites.exchange('beta', 'v3', [alert(close * 0.5, 'lt')], []);     // edited: edge-bff's state
  assert.deepEqual(sites.alerts('beta')[0].state, { v: 1, seen: '1999-01-01' });
});

/* EXEC-ALERT-LINE-GAP L2 (the load test of 2026-12-18: 10,000 alerts took 26-28 s a live reading): the work a reading does is
   counted, not timed (a CI machine's speed varies; KNOWN SLOP KS-29). A Flow alert reads its broker data dates only, so a
   live bar computes nothing of it; a reading where nothing changed computes nothing; IHSG's bars are read once a reading,
   not once a pair. */
test('the work of a reading: a live bar recomputes only the alerts it can change; IHSG read once a reading', async () => {
  const { hist, live, sites, ev } = setup();
  const last = A.dates[hist.through - 1], close = A.bars.C[hist.through - 1] as number;
  const flowAlert = { alert_id: ID(20), ticker: A.ticker, timeframe: '1D', trigger: 'bar', state: null,
    conditions: [{ kind: 'test', test: { kind: 'value', metric: { kind: 'transform', fn: 'change', of: { kind: 'flow', metric: 'FL01', output: 'buy' }, args: { bars: 1 } }, op: 'gt', value: -1e18 } }] };
  sites.exchange('beta', 'v1', [priceAlert(21, close * 0.5), flowAlert], []);
  let r = await ev.cycle();
  assert.equal(r!.read, 2, 'the first reading computes both');
  r = await ev.cycle();
  assert.equal(r!.read, 0, 'nothing changed: nothing computed');
  const reads: string[] = [];
  const read = live.read.bind(live);
  live.read = (tf: string, t: string) => { reads.push(t); return read(tf, t) };
  live.bars = [liveBar(nextDay(last), last, close * 2)];
  r = await ev.cycle();
  assert.equal(r!.read, 1, 'a live bar: the price alert only, the Flow alert keeps its reading');
  assert.equal(reads.filter(t => t === 'IHSG').length, 1, 'IHSG read once a reading');
  assert.equal(reads.filter(t => t === A.ticker).length, 1, 'the Flow alert\'s frame reads no live bar');
});


/* EXEC-ALERT-LINE-GAP decision 6 (the user 2026-12-18: "Intraday terhadap garis terbaru yang sudah terbit (T-1)"): an alert
   that reads the price and a Flow line is read on the live bar, the live price against the line's latest published value
   (the live bar has no broker data yet). A comparison of the two sides directly already read the line's last value
   (ERRORS T-07, conditions.ts carried); a measure over the line (a distance) needs the line itself to carry it
   (CalcMeta.carryFlow), else the measure on the live bar would be yesterday's. */
test('price against a Flow line: the live bar is read against the latest published line value', async () => {
  const { hist, live, sites, ev } = setup();
  const last = A.dates[hist.through - 1], close = A.bars.C[hist.through - 1] as number;
  const line = { kind: 'flow', metric: 'FL42', output: 'value', params: { top: 3, window: 20 } };
  // the distance of the live close from the line, in percent: a transform over the Flow line, so the line itself must hold
  // its latest published value on the live bar (a carried distance would be yesterday's close against yesterday's line,
  // a few percent; the live close is 50 times the last one)
  const mixed = { alert_id: ID(30), ticker: A.ticker, timeframe: '1D', trigger: 'bar', state: null,
    conditions: [{ kind: 'test', test: { kind: 'value', metric: { kind: 'transform', fn: 'pct_distance', of: line }, op: 'gt', value: 1000 } }] };
  sites.exchange('beta', 'v1', [mixed], []);
  const held = sites.alerts('beta')[0];
  assert.deepEqual([held.reads_flow, held.reads_bars], [true, true]);
  await ev.cycle();
  sites.exchange('beta', 'v1', null, []);
  live.bars = [liveBar(nextDay(last), last, close * 50)];
  const r = await ev.cycle();
  assert.equal(r!.read, 1, 'the live bar is read');
  const out = sites.exchange('beta', 'v1', null, []);
  assert.deepEqual(out.firings.map(f => f.bar_time), [nextDay(last)], 'the live bar against the carried line fires');
  assert.ok((out.firings[0].values.value as number) > 1000, 'the live close against the line\'s latest published value');
});

/* EXEC-ALERT-LINE-GAP (the load test of 2026-12-18, memory): a kept reading holds the message values of the bars its state
   has not read yet, nothing of the frame's series. A state that went back (an alert taken out of the feed and handed again
   with edge-bff's older state before the next reading) is read again, so the bars it now reads have their values. */
test('a kept reading holds only the bars its state has not read; a state that went back is read again', async () => {
  const { hist, sites, ev } = setup();
  const last = A.dates[hist.through - 1], close = A.bars.C[hist.through - 1] as number;
  sites.exchange('beta', 'v1', [priceAlert(40, close * 0.5)], []);
  let r = await ev.cycle();
  assert.deepEqual([r!.read, r!.failed], [1, 0]);
  sites.exchange('beta', 'v2', [], []);
  sites.exchange('beta', 'v3', [{ ...priceAlert(40, close * 0.5), state: { v: 1, seen: A.dates[hist.through - 4] } }], []);
  r = await ev.cycle();
  assert.deepEqual([r!.read, r!.failed], [1, 0], 'read again on the same bars: the state stands before the kept values');
  const out = sites.exchange('beta', 'v3', null, []);
  assert.deepEqual(out.firings.map(f => [f.bar_time, f.values.close]), [[last, close]], 'the bar closed within the day fires with its own close');
  r = await ev.cycle();
  assert.deepEqual([r!.read, r!.failed, r!.firings], [0, 0, 0], 'then kept');
});

/* check round r2 L-01: a live source that fails (or hangs past its time limit) is down for its backoff (gate.ts): one reading
   asks it at most once per lane, the alerts read the published bars meanwhile, and it is asked again after the backoff */
test('r2 L-01: a failing live source is asked once per lane in a reading, not once per pair, and again after its backoff', async () => {
  const hist = new FakeHistory(), sites = new Sites();
  let calls = 0, wall = Date.now();
  const { SourceGate } = await import('../src/gate.ts');
  const gate = new SourceGate('live');
  const live: LiveSource = { read: () => { calls++; return Promise.reject(new Error('Redis did not answer in time.')) }, gate, newest: { at: 0 } };
  const ev = new Evaluator(sites, hist, live, { now: () => wall, concurrency: 4 });
  sites.exchange('beta', 'v1', M.stocks.slice(0, 12).map((s, k) => ({ ...priceAlert(100 + k, 1), ticker: s.ticker })), []);
  await ev.cycle();
  assert.ok(calls <= 4, `asked ${calls} times in one reading of 12 tickers`);
  assert.equal(gate.failing, true);
  const first = calls;
  await ev.cycle();
  assert.equal(calls, first, 'not asked during the backoff');
  gate.down_until = 0;                          // the backoff has passed
  await ev.cycle();
  assert.ok(calls > first, 'asked again after the backoff');
});

/* Check round r2 E-04 (run agents_20261218-alerts-r2, verified by the session): an edited alert starts afresh. The state
   its old definition left, not yet handed to edge-bff, was handed in the very exchange that brought the edit and saved onto
   the edited alert; a cycle running across the edit recorded the old definition's reading onto the new one. */
test('r2 E-04: an alert whose definition changed is not given, nor hands, the old definition\'s state', async () => {
  const { live, sites, ev, hist } = setup();
  const last = A.dates[hist.through - 1], close = A.bars.C[hist.through - 1] as number;
  sites.exchange('beta', 'v1', [priceAlert(7, close * 0.5)], []);
  await ev.cycle();
  const made = sites.exchange('beta', 'v1', null, []);                // UD470 B: the condition already met fires at once
  sites.exchange('beta', 'v1', null, made.firings.map(f => f.firing_id));
  live.bars = [liveBar(nextDay(last), last, close * 2)];
  await ev.cycle();                                              // the old definition fires on the live bar: a state and a firing wait
  // the person edits the conditions; the feed brings them with the state edge-bff reset ({})
  const out = sites.exchange('beta', 'v2', [{ ...priceAlert(7, close * 3), state: {} }], []);
  assert.equal(out.states[ID(7)], undefined, 'the old definition\'s state is not handed with the edit');
  assert.equal(out.firings.length, 1, 'the firing of the old definition still goes to the Log');
  assert.equal((out.firings[0] as { state?: unknown }).state, undefined, '... without a state to save onto the edited alert');
  const held = sites.alerts('beta')[0];
  assert.equal(held.state, null, 'the edited alert starts afresh (no state: its first reading)');
  // a reading of the old definition that ends after the edit records nothing
  sites.record('beta', ID(7), [], { v: 1, seen: 'x' } as never, 'an older definition');
  assert.equal(sites.alerts('beta')[0].state, null);
  sites.record('beta', ID(7), [], { v: 1, seen: 'y' } as never, held.def);
  assert.equal((sites.alerts('beta')[0].state as { seen?: string }).seen, 'y', 'a reading of the current definition is recorded');
});

/* EXEC-ALERT-LAYOUTS L3 (ERRORS M996): each state goes with the revision it was read under, and an edit that keeps the
   definition (a name, the notices: a new revision) hands the state again, so edge-bff, which saves a state only onto its
   revision, never loses it. */
test('L3: a state is handed with its revision, and again after an edit of the same definition', async () => {
  const { sites, ev, hist } = setup();
  const close = A.bars.C[hist.through - 1] as number;
  const at = (revision: number) => ({ ...priceAlert(8, close * 3), revision });       // does not hold: no firing
  sites.exchange('beta', 'v1', [at(1)], []);
  await ev.cycle();
  const first = sites.exchange('beta', 'v1', null, []);
  assert.ok(first.states[ID(8)], 'the first reading\'s state');
  assert.deepEqual(first.revs, { [ID(8)]: 1 });
  // edge-bff dropped it (an edit overlapped the exchange); the edit kept the definition: revision 2 brings it back
  const again = sites.exchange('beta', 'v2', [{ ...at(2), state: {} }], []);
  assert.deepEqual(again.states[ID(8)], first.states[ID(8)]);
  assert.deepEqual(again.revs, { [ID(8)]: 2 });
  assert.equal(Object.keys(sites.exchange('beta', 'v2', null, []).states).length, 0, 'handed once per revision');
  // a feed that only resends the same revision hands nothing
  assert.equal(Object.keys(sites.exchange('beta', 'v3', [{ ...at(2), state: {} }], []).states).length, 0);
});

test('the audit of 2026-12-30: a stock whose live prices have stopped, or cannot be read, is not judged on an old one, and that is told', async () => {
  const { hist, live, sites, ev, at, now } = setup(), last = A.dates[hist.through - 1], today = nextDay(last), t = Date.parse(today + 'T10:00:00+07:00'); at(t); let heard: number | null = t;
  (live as LiveSource).heard = () => Promise.resolve(heard); const real = Date.now; Date.now = () => now();
  try {
    const why = () => sites.exchange('beta', 'v1', null, []).blind; live.bars = [liveBar(today, last, 5)]; heard = t - 200_000;
    sites.exchange('beta', 'v1', [priceAlert(1, 1), { ...priceAlert(2, 1), conditions: [{ kind: 'test', test: { kind: 'state' } }] }, { ...priceAlert(3, 1), ticker: 'NONE' }], []); await ev.cycle();
    const b = why()!; assert.deepEqual([b[ID(1)].why, b[ID(2)].why, b[ID(3)].why], ['live_stopped', 'unreadable', 'no_data']); assert.equal(sites.exchange('beta', 'v1', null, []).firings.length, 0);
    assert.deepEqual(Object.entries(sites.blind()).map(([k, x]) => [k, x.alerts]).sort(), [['live_stopped', 1], ['no_data', 1], ['unreadable', 1]]);
    heard = null; at(t + 15_000); await ev.cycle(); assert.equal(why()![ID(1)].since, b[ID(1)].since);                                          // its writer is gone: the same trouble, since the same moment
    heard = t + 30_000; at(t + 30_000); await ev.cycle(); const x = sites.exchange('beta', 'v1', null, []); assert.equal(x.blind![ID(1)], undefined); assert.deepEqual(x.firings.map(f => f.bar_time), [today]);
  } finally { Date.now = real }
});

/* ERRORS M2070 (the user 2027-01-02: "seharusnya ini dihitung hanya sekali sehari"): the broker data of an alert that reads it once a day goes once it is read. The same days, with the data let go and with it held, give the same firings
   and states: through new data, a second alert made while it is gone, a state put back, and a stock that has an alert on the live price too (its data stays) */
class Letting extends FakeHistory {
  gone = new Set<string>(); loads = 0; private stamp = new Map<string, string>(); lets: boolean;
  constructor(lets: boolean) { super(); this.lets = lets }
  async history(ticker: string, tf: string, flow: boolean, trade = false, whole = false): Promise<History | null> {
    const h = await super.history(ticker, tf, flow), k = `${ticker}|${tf}|${trade}`; if (!h || !flow) return h;
    if (this.gone.has(k) && !whole && this.stamp.get(k) === h.generated) return { ...h, broker: null, light: true };
    if (this.gone.delete(k) || this.stamp.get(k) !== h.generated) this.loads++;
    this.stamp.set(k, h.generated!); return h;
  }
  release(ticker: string, tf: string, trade = false) { if (this.lets) this.gone.add(`${ticker}|${tf}|${trade}`) }
}
test('M2070: the broker data let go after the day\'s reading changes no firing and no state, and is loaded again only when an alert has to read it', async () => {
  const flow = (k: number, test: object, ticker = A.ticker) => ({ alert_id: ID(k), ticker, timeframe: '1D', trigger: 'bar', state: null, conditions: [{ kind: 'test', test }] });
  const net = { kind: 'flow', metric: 'FL34', output: 'value', params: { window: 5 } }, buy = { kind: 'flow', metric: 'FL01', output: 'buy', params: {} }, line = { kind: 'flow', metric: 'FL18', output: 'value', params: { anchor: A.dates[300] } };
  const run = async (lets: boolean) => {
    const hist = new Letting(lets), live = new FakeLive(), sites = new Sites(); let now = 0; const ev = new Evaluator(sites, hist, live, { now: () => now }), told: unknown[] = [];
    let early: object | null = null, alerts: object[] = [flow(61, { kind: 'state', lhs: net, op: 'gt', rhs: { value: 0 } }), flow(62, { kind: 'value', metric: { kind: 'transform', fn: 'change', of: buy, args: { bars: 2 } }, op: 'ge', value: 1 })], v = 1;
    const other = M.stocks[1].ticker; alerts.push(flow(63, { kind: 'state', lhs: net, op: 'lt', rhs: { value: 0 } }, other));
    const cycle = async (note: string) => { const r = await ev.cycle(), out = sites.exchange('beta', `v${v}`, null, []); assert.equal(r!.failed, 0, note); told.push([note, out.firings.map(f => [f.alert_id, f.bar_time, f.values.value, f.values.target]), out.states]); sites.exchange('beta', `v${v}`, null, out.firings.map(f => f.firing_id)); if (note === 'day 503') early = (out.states as Record<string, object>)[ID(61)] };
    const feed = () => sites.exchange('beta', `v${++v}`, alerts, []);
    feed();
    for (let day = 500; day < 512; day++) {
      hist.through = day; now = Date.parse(A.dates[day - 1] + 'T20:00:00+07:00'); await cycle(`day ${day}`); await cycle(`day ${day} again`);
      if (day === 503) { alerts = [...alerts, flow(64, { kind: 'state', lhs: buy, op: 'gt', rhs: { value: 0 } })]; feed(); await cycle('a new alert on the same day') }
      if (day === 506) { const [a, ...rest] = alerts; alerts = rest; feed(); alerts = [{ ...a, state: early }, ...rest]; feed(); await cycle('taken out and put back with an older state') }
      if (day === 508) { alerts = [...alerts, flow(65, { kind: 'event', within: 1, signal: { lhs: { kind: 'price', field: 'close' }, op: 'crosses', rhs: line } })]; feed(); await cycle('an alert on the live price beside them') }
    }
    return { told, loads: hist.loads, gone: [...hist.gone] };
  };
  const held = await run(false), let_go = await run(true);
  assert.deepEqual(let_go.told, held.told); assert.ok(held.told.some(t => (t as [string, unknown[]])[1].length));
  // one load a stock and day, and one each for the alert made on a day already read, the state put back and the alert on the live price; held for good once an alert reads the live price beside them
  assert.deepEqual([held.loads, let_go.loads], [24, 24 + 3]); assert.deepEqual(let_go.gone, [`${M.stocks[1].ticker}|D|false`]);
});
