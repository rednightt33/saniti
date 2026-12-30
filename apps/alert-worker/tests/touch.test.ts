/* EXEC-COIN-ALERTS UD1071 (the user 2026-12-30: "Ok agree"): a price that touched its level counts, whatever it did before the next reading (the audit of 2026-12-30, A5-1-F2, A5-5-F3, A5-1-F11). Made-up prices, the real loop. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '@edge-lab';
import { Evaluator } from '../src/loop.ts';
import { Sites } from '../src/sites.ts';
import { stateOf } from '../src/engine.ts';
import { readsPrice } from '../src/touch.ts';
import type { History, HistorySource, LiveSource } from '../src/market.ts';
import type { LiveBar } from '../src/live.ts';

const DAYS: string[] = []; for (let t = Date.UTC(2026, 9, 1); DAYS.length < 60; t += 86400_000) { const d = new Date(t); if (d.getUTCDay() % 6) DAYS.push(d.toISOString().slice(0, 10)) }
const open = (d: string) => Date.parse(d + 'T00:00:00+07:00') / 1000, ID = `a_${'1'.repeat(20)}`, close = { kind: 'price', field: 'close' };
const cross = (op: string, value: number, lhs: unknown = close) => [{ kind: 'test', test: { kind: 'event', within: 1, signal: { lhs, op, rhs: { value } } } }], is = (op: string, value: number, lhs: unknown = close) => [{ kind: 'test', test: { kind: 'state', lhs, op, rhs: { value } } }];

/** a stock whose last 40 days closed at `was`; bar() sets the candle that forms today, close() ends it and opens the next day's */
class World {
  sites = new Sites(); day = 40; bars: LiveBar[] = []; now = 0; ev: Evaluator; closes: number[];
  constructor(was = 100) {
    this.closes = DAYS.map(() => was); const h = (): History => { const n = 40, C = this.closes.slice(0, n); return { dates: DAYS.slice(0, n), bars: { O: C, H: C.map(x => x + 1), L: C.map(x => x - 1), C, V: C.map(() => 1000) }, generated: 'g', broker: null } as unknown as History };
    const one = h(), hist: HistorySource = { history: t => Promise.resolve(t === 'AAA' ? one : null), classification: () => Promise.resolve({}) } as unknown as HistorySource, live: LiveSource = { read: (tf, t) => Promise.resolve(t === 'AAA' ? this.bars : []) };
    this.ev = new Evaluator(this.sites, hist, live, { now: () => this.now });
  }
  alert(conditions: unknown, trigger = 'bar', state: unknown = null) { this.sites.exchange('beta', `v${Math.random()}`, [{ alert_id: ID, ticker: 'AAA', timeframe: '1D', trigger, state, conditions }], []); const e = this.sites.alerts('beta')[0].error; if (e) throw new Error(e.message); return this }
  private put(i: number, h: number, l: number, c: number, closed: boolean) { const d = DAYS[i], b: LiveBar = { b: open(d) + 9 * 3600, key: d, o: c, h, l, c, v: 1000, closedMs: closed ? (open(d) + 16.5 * 3600) * 1000 : null, p: open(DAYS[i - 1]) + 9 * 3600, seq: this.now } as LiveBar; this.bars = [...this.bars.filter(x => x.key !== d), b] }
  /** the forming candle's high, low and last price, then one reading: what rang */
  async at(h: number, l: number, c: number) { this.now = Math.max(this.now + 15_000, (open(DAYS[this.day]) + 10 * 3600) * 1000); this.put(this.day, h, l, c, false); return this.read() }
  async close(h: number, l: number, c: number) { this.now = (open(DAYS[this.day]) + 16.5 * 3600) * 1000 + 20_000; this.put(this.day, h, l, c, true); this.day++; return this.read() }
  async read() { await this.ev.cycle(); const f = this.sites.exchange('beta', 'v', null, []).firings; this.sites.exchange('beta', 'v', null, f.map(x => x.firing_id)); return f.map(x => [x.bar_time, x.values.close, !!x.values.touch] as const) }
  get state() { return this.sites.alerts('beta')[0].state }
}
const D = (k: number) => DAYS[40 + k];

test('a wick between two readings rings once, at the price it reached; what came before the alert is no touch', async () => {
  for (const op of ['crosses', 'crosses_above']) {
    const w = new World().alert(cross(op, 105)); assert.deepEqual(await w.at(107, 99, 101), [], 'the candle had been at 107 before the alert was made');
    assert.deepEqual(await w.at(107, 99, 102), []); assert.deepEqual(await w.at(108, 99, 101), [[D(0), 108, true]]); assert.deepEqual(await w.at(111, 99, 101), [], 'once per bar'); assert.deepEqual(await w.close(111, 99, 101), [], 'nor at its close');
    assert.deepEqual(await w.at(103, 100, 102), []); assert.deepEqual(await w.at(106, 100, 102), [[D(1), 106, true]], 'the next candle counts whole');
  }
  const low = new World().alert(is('lt', 95), 'once'); assert.deepEqual(await low.at(101, 99, 100), []); assert.deepEqual(await low.at(101, 94, 100), [[D(0), 94, true]]);
  const last = new World().alert(cross('crosses_above', 105)); await last.at(101, 99, 101); assert.deepEqual(await last.at(106, 99, 106), [[D(0), 106, false]], 'the last price itself, as before');
});

test('a touch in the last seconds of a candle is told when it has closed; Once per bar close asks for the close alone', async () => {
  const w = new World().alert(cross('crosses_above', 105)); await w.at(101, 99, 101); assert.deepEqual(await w.close(106, 99, 101), [[D(0), 106, true]]);
  const c = new World().alert(cross('crosses_above', 105), 'bar_close'); await c.at(101, 99, 101); assert.deepEqual(await c.at(108, 99, 101), []); assert.deepEqual(await c.close(108, 99, 101), []); assert.deepEqual(await c.close(109, 99, 106), [[D(1), 106, false]]);
});

test('Once per minute rings while the price is there, not for the rest of the candle', async () => {
  const w = new World().alert(is('gt', 105), 'minute'); await w.at(101, 99, 101); assert.deepEqual(await w.at(106, 99, 101), [[D(0), 106, true]]); for (let k = 0; k < 12; k++) assert.deepEqual(await w.at(106, 99, 101), []);
  assert.deepEqual(await w.at(107, 99, 101), [[D(0), 107, true]]);
});

test('a crossing within the candle: the price stands on the other side of where it was', async () => {
  const up = new World(101).alert(cross('crosses_above', 100)); assert.deepEqual(await up.at(101, 99, 99), []); assert.deepEqual(await up.at(102, 99, 102), [[D(0), 102, true]], 'made at 99 after a close of 101: it said nothing at 102');
  const back = new World(101).alert(cross('crosses_above', 100)); await back.at(102, 101, 102); assert.deepEqual(await back.at(102, 98, 101), [[D(0), 101, true]], 'down and up again between two readings');
  const not = new World(101).alert(cross('crosses_above', 100)); await not.at(102, 98, 102); assert.deepEqual(await not.at(103, 98, 103), [], 'it had been below before the alert was made'); const down = new World(101).alert(cross('crosses_above', 100)); await down.at(102, 101, 102); assert.deepEqual(await down.at(102, 99, 99), [], 'down is not up');
});

test('a drawn line, and how far the price moved', async () => {
  const line = (op: string) => [{ kind: 'drawing', subject: close, op, drawing: { set_id: 'chart', drawing_id: 'd' }, geometry: { type: 'horizontal-line', points: [{ time: DAYS[5], price: 105 }] } }];
  const w = new World().alert(line('crosses')); await w.at(101, 99, 101); assert.deepEqual(await w.at(106, 99, 101), [[D(0), 106, true]]);
  const box = new World().alert([{ kind: 'drawing', subject: close, op: 'enters', drawing: { set_id: 'chart', drawing_id: 'd' }, geometry: { type: 'rectangle', points: [{ time: DAYS[5], price: 105 }, { time: DAYS[50], price: 110 }] } }]); await box.at(101, 99, 101); assert.deepEqual(await box.at(107, 99, 101), [[D(0), 107, true]]);
  const move = new World().alert([{ kind: 'test', test: { kind: 'value', metric: { kind: 'transform', fn: 'change_pct', of: close, args: { bars: 1 } }, op: 'ge', value: 5 } }]); await move.at(101, 99, 101); assert.deepEqual(await move.at(106, 99, 101), [[D(0), 106, true]]);
});

test('two conditions must have held at one price, and an average is what it was then', async () => {
  const both = (a: number, b: number) => [...is('gt', a), ...is('lt', b)]; const w = new World().alert(both(105, 95)); await w.at(101, 99, 100); assert.deepEqual(await w.at(110, 90, 100), [], 'above 105 and below 95, never at once');
  const sma = { kind: 'indicator', indicator: 'I01', output: 'sma', params: { length: 5, source: 'close' } }, over = [{ kind: 'test', test: { kind: 'state', lhs: close, op: 'gt', rhs: sma } }]; const s = new World().alert(over); await s.at(101, 99, 99); const [f] = await (async () => { await s.at(110, 99, 99); return [s.sites.alerts('beta')[0].state] })(); assert.equal(f!.fired, D(0));
});

test('what is not the price is read at the last price alone; a restart loses nothing', async () => {
  const rsi = { kind: 'indicator', indicator: 'I13', output: 'rsi', params: {} }; assert.deepEqual([cross('crosses', 1)[0], is('gt', 1, rsi)[0], is('gt', 1, { kind: 'price', field: 'volume' })[0], { kind: 'drawing', subject: close, op: 'crosses' }, { kind: 'drawing', subject: rsi, op: 'crosses' }].map(c => readsPrice(c as never)), [true, false, false, true, false]);
  const w = new World().alert(cross('crosses_above', 105)); await w.at(101, 99, 101); const kept = stateOf(JSON.parse(JSON.stringify(w.state))); assert.deepEqual(kept!.began, { k: D(0), h: 101, l: 99, c: 101 });
  const again = new World().alert(cross('crosses_above', 105), 'bar', kept); assert.deepEqual(await again.at(107, 99, 101), [[D(0), 107, true]], 'rung by the engine that began anew: the candle still says it (A5-1-F11)');
  const old = new World().alert(cross('crosses_above', 105), 'bar', { v: 1, seen: DAYS[39] }); assert.deepEqual(await old.at(107, 99, 101), [], 'an alert of before this rule counts from its next reading on'); assert.deepEqual(await old.at(108, 99, 101), [[D(0), 108, true]]);
});
