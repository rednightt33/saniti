/* EXEC-TERMINAL-ALERTS A5: the triggers (engine.ts, CONTRACT.md 2.2, 2.3) on bars made by hand: the first reading, once
   per bar on the live bar and at its close, once per bar close, once per minute, once only, late and log-only firings
   after a gap (UD330 3A), the catch-up bound, a Flow alert's data dates day by day (UD329 2A), the state handed back. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATCH_UP_MS, LATE_MS, LOG_ONLY_MS, MAX_FIRINGS, TRIGGERS, step, stateOf } from '../src/engine.ts';
import { tailOf } from '../src/loop.ts';
import type { AlertState, Evaluated, Trigger } from '../src/engine.ts';

const T0 = Date.parse('2026-12-17T03:00:00Z');                  // 10:00 WIB
const min = 60_000;
/** bars at 5-minute keys; closeMs null for a live one */
function bars(sig: number[], closes: (number | null)[], data?: number[]): Evaluated {
  const keys = sig.map((_, i) => `2026-12-17T${String(9 + Math.floor((i * 5) / 60)).padStart(2, '0')}:${String((i * 5) % 60).padStart(2, '0')}`);
  return { keys, closeMs: closes, signal: Uint8Array.from(sig), values: i => ({ close: 100 + i, value: null, target: null, time: keys[i] }), ...(data ? { dataDays: Uint8Array.from(data) } : {}) };
}
const ids = (fs: { firing_id: string }[]) => fs.map(f => f.firing_id);
const run = (trigger: Trigger, e: Evaluated, s: AlertState | null, now: number) => step('a_0123456789abcdef0123', trigger, e, s, now);

test('first reading: the live bar fires when it holds (not bar_close); with no live bar, the newest closed candle that holds fires once (UD470 B)', () => {
  const e = bars([1, 1, 1], [T0 - 10 * min, T0 - 5 * min, null]);
  for (const t of ['once', 'bar', 'minute'] as const) {
    const r = run(t, e, null, T0);
    assert.equal(r.firings.length, 1, t);
    assert.equal(r.firings[0].bar_time, e.keys[2]);
    assert.equal(r.state.seen, e.keys[1]);
  }
  const c = run('bar_close', e, null, T0);
  assert.deepEqual([c.firings.length, c.state.seen], [0, e.keys[1]]);
  // UD470 B (the user 2026-12-19: "langsung lah"; "A harusnya alert langsung bunyi, B tidak"): after hours the newest closed
  // candle is the price now: it fires once when it holds, for every trigger, dated by it; an older candle that held does not
  for (const t of ['once', 'bar', 'minute', 'bar_close'] as const) {
    const r = run(t, bars([1, 1], [T0 - 10 * min, T0 - 5 * min]), null, T0);
    assert.deepEqual([r.firings.length, r.firings[0]?.bar_time, r.firings[0]?.at_creation], [1, bars([1, 1], [T0 - 10 * min, T0 - 5 * min]).keys[1], true], t);
    assert.equal(run(t, bars([1, 1], [T0 - 10 * min, T0 - 5 * min]), r.state, T0 + 60_000).firings.length, 0, `${t}: once, not at every reading`);
  }
  assert.equal(run('bar', bars([1, 0], [T0 - 10 * min, T0 - 5 * min]), null, T0).firings.length, 0, 'only the newest candle is the price now');
  // with a live candle that does not hold, the newest closed one that held does not fire: the live candle is the price now
  assert.equal(run('bar', bars([1, 1, 0], [T0 - 10 * min, T0 - 5 * min, null]), null, T0).firings.length, 0);
});

test('once per bar: fires once on the live bar, not again at its close; a bar that held only at its close fires then', () => {
  let s = run('bar', bars([0, 0], [T0 - 5 * min, null]), null, T0).state;
  const live = run('bar', bars([0, 0, 1], [T0 - 10 * min, T0 - 5 * min, null]), s, T0);
  assert.equal(live.firings.length, 1);
  s = live.state;
  assert.equal(run('bar', bars([0, 0, 1], [T0 - 10 * min, T0 - 5 * min, null]), s, T0 + 10_000).firings.length, 0);     // same bar again
  const closed = run('bar', bars([0, 0, 1, 0], [T0 - 10 * min, T0 - 5 * min, T0 + 60_000, null]), s, T0 + 70_000);
  assert.equal(closed.firings.length, 0, 'the bar fired while forming');
  // a bar that was false while forming but held at its close
  const s2 = run('bar', bars([0, 0, 0], [T0 - 10 * min, T0 - 5 * min, null]), stateOf({ v: 1, seen: '2026-12-17T09:00' }), T0).state;
  const at = run('bar', bars([0, 0, 1, 0], [T0 - 10 * min, T0 - 5 * min, T0 + 60_000, null]), s2, T0 + 70_000);
  assert.deepEqual(ids(at.firings), ['a_0123456789abcdef0123:2026-12-17T09:10']);
  assert.equal(at.firings[0].late, false);
});

test('once per bar close fires only at a close; once per minute fires again after a minute on the live bar', () => {
  const s = stateOf({ v: 1, seen: '2026-12-17T09:05' });
  assert.equal(run('bar_close', bars([0, 0, 1], [T0 - 10 * min, T0 - 5 * min, null]), s, T0).firings.length, 0);
  assert.equal(run('bar_close', bars([0, 0, 1, 0], [T0 - 10 * min, T0 - 5 * min, T0, null]), s, T0 + 5_000).firings.length, 1);
  const a = run('minute', bars([0, 0, 1], [T0 - 10 * min, T0 - 5 * min, null]), s, T0);
  assert.equal(a.firings.length, 1);
  assert.equal(run('minute', bars([0, 0, 1], [T0 - 10 * min, T0 - 5 * min, null]), a.state, T0 + 30_000).firings.length, 0);
  const b = run('minute', bars([0, 0, 1], [T0 - 10 * min, T0 - 5 * min, null]), a.state, T0 + min);
  assert.equal(b.firings.length, 1);
  assert.notEqual(b.firings[0].firing_id, a.firings[0].firing_id);
});

test('once only: the first firing ends it, even with several bars to catch up', () => {
  const s = stateOf({ v: 1, seen: '2026-12-17T09:00' });
  const r = run('once', bars([0, 1, 1, 1], [T0 - 15 * min, T0 - 10 * min, T0 - 5 * min, null]), s, T0);
  assert.deepEqual(r.firings.map(f => f.bar_time), ['2026-12-17T09:05']);
});

test('after a gap: late within the hour, log only beyond it, nothing beyond the catch-up bound; at most MAX_FIRINGS', () => {
  const s = stateOf({ v: 1, seen: '2026-12-17T09:00' });
  const r = run('bar_close', bars([0, 1, 1, 1, 1], [T0 - 30 * min, T0 - CATCH_UP_MS - min, T0 - 2 * LOG_ONLY_MS, T0 - 2 * LATE_MS, T0 - 60_000]), s, T0);
  assert.deepEqual(r.firings.map(f => [f.bar_time, f.late, !!f.log_only]), [
    ['2026-12-17T09:10', true, true], ['2026-12-17T09:15', true, false], ['2026-12-17T09:20', false, false]]);
  assert.equal(r.state.seen, '2026-12-17T09:20');
  const many = run('bar_close', bars(Array(200).fill(1), Array(200).fill(T0 - min)), stateOf({ v: 1, seen: '' }), T0);
  assert.equal(many.firings.length, MAX_FIRINGS);
  assert.equal(many.firings.at(-1)!.bar_time, many.state.seen);               // the newest, not the oldest
});

/* ERRORS E2-02 (the re-check of 2026-12-18): sixty old bars that hold and one real hit 35 minutes ago: the hit is fired (not
   crowded out by fifty log-only firings); a once alert records one log-only bar, then its real hit */
test('after a long gap the real hit fires first; the log-only ones fill what is left; a once alert writes one of them', () => {
  const sig = [0, ...Array(60).fill(1), 1], close = [T0 - 6 * 3600e3, ...Array(60).fill(0).map((_, k) => T0 - 5 * 3600e3 + k * 60e3), T0 - 35 * min];
  const r = run('bar_close', bars(sig, close), stateOf({ v: 1, seen: bars([0]).keys[0] }), T0);
  assert.equal(r.firings.length, MAX_FIRINGS);
  assert.ok(r.firings.some(f => !f.log_only && f.bar_time === bars(sig).keys[61]), 'the real hit is fired');
  const o = run('once', bars(sig, close), stateOf({ v: 1, seen: bars([0]).keys[0] }), T0);
  assert.deepEqual(o.firings.map(f => !!f.log_only), [true, false]);
});

test('a Flow alert: each data date after the last one read, in order, with its data date; the first reading fires only its newest date when it holds (UD470 B)', () => {
  const e = bars([1, 0, 1, 1, 0], [1, 1, 1, 1, null], [1, 1, 1, 1, 0]);
  const first = run('bar', e, null, T0);
  assert.deepEqual([first.firings.map(f => [f.data_date, f.at_creation]), first.state.day], [[[e.keys[3], true]], e.keys[3]]);
  assert.equal(run('bar', e, first.state, T0).firings.length, 0, 'once');
  assert.equal(run('bar', bars([1, 0, 1, 0, 0], [1, 1, 1, 1, null], [1, 1, 1, 1, 0]), null, T0).firings.length, 0, 'the newest date does not hold: nothing');
  const r = run('bar', e, stateOf({ v: 1, day: e.keys[0] }), T0);      // three dates published at once
  assert.deepEqual(r.firings.map(f => f.data_date), [e.keys[2], e.keys[3]]);
  assert.equal(r.state.day, e.keys[3]);
  assert.equal(run('bar', e, r.state, T0).firings.length, 0);
});

test('stateOf reads back what step writes and drops anything else', () => {
  const s = run('bar', bars([0, 1], [T0 - 5 * min, null]), stateOf({ v: 1, seen: '2026-12-17T08:55' }), T0).state;
  assert.deepEqual(stateOf(JSON.parse(JSON.stringify(s))), s);
  assert.equal(stateOf({ v: 2 }), null);
  assert.deepEqual(stateOf({ v: 1, prev: { k: { d: '2026-12-16', v: 3, pd: '2026-12-15', pv: null }, bad: { d: 1 } } }), { v: 1, prev: { k: { d: '2026-12-16', v: 3, pd: '2026-12-15', pv: null } } });
});

/* ERRORS T-04 (the 21-item check of 2026-12-17): a log-only catch-up firing (a bar closed over an hour before) does not
   spend a "once only" alert: the reading goes on, and a later bar that holds fires and ends it */
test('once only: a log-only catch-up firing is recorded and the alert reads on', () => {
  const s = run('once', bars([0, 0], [T0 - 3 * 3600e3 - 5 * min, null]), null, T0 - 3 * 3600e3).state;
  const r = run('once', bars([0, 1, 1, 0], [T0 - 3 * 3600e3 - 5 * min, T0 - 2 * 3600e3, T0 - min, null]), s, T0);
  assert.deepEqual(r.firings.map(f => [f.bar_time, !!f.log_only]), [[bars([0, 1]).keys[1], true], [bars([0, 1, 1]).keys[2], false]]);
  assert.ok(r.firings.every(f => typeof f.detected_at === 'number'));       // ERRORS D-03: dated when read
});

/* ERRORS T-02: the newest week closes at its Friday session's close (read then, not 55 hours later at Monday 00:00 and passed
   over as too old); a week whose Friday has no session closes when the week ends */
import { periodRows } from '../src/market.ts';
test('a weekly bar closes at its last weekday\'s close; a holiday Friday closes it at the week\'s end', () => {
  const day = (d: string, close: number | null) => ({ d, close });
  const rows = (xs: { d: string; close: number | null }[]) => ({ dates: xs.map(x => x.d), O: xs.map(() => 1), H: xs.map(() => 2), L: xs.map(() => 0.5), C: xs.map(() => 1.5), V: xs.map(() => 10),
    closeMs: xs.map(x => x.close), stamp: 's', live: false });
  const fri = Date.parse('2026-12-18T09:00:00Z');                                      // 16:00 WIB
  const week = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'].map((d, k) => day(d, fri - (4 - k) * 864e5));
  const full = periodRows(rows([...week, day('2026-12-18', fri)]) as never, '1W', fri + 60_000);
  assert.equal(full.closeMs.at(-1), fri);
  const live = periodRows(rows([...week, day('2026-12-18', null)]) as never, '1W', fri - 60_000);
  assert.equal(live.closeMs.at(-1), null);
  const holiday = rows(week);                                                          // no Friday session
  assert.equal(periodRows(holiday as never, '1W', fri + 3600e3).closeMs.at(-1), null);
  const monday = Date.parse('2026-12-21T00:00:00+07:00');
  assert.equal(periodRows(holiday as never, '1W', monday + 60_000).closeMs.at(-1), monday);
});

/* EXEC-ALERT-LINE-GAP decisions 6 and 7 (the user 2026-12-18): an alert that reads the bars and the broker data is read on
   the live bar (against the latest published Flow values) and again on each new broker data date; a candle that fired
   during the day does not fire again when its broker data is out; one that did not, fires then with its data date. */
test('an alert on the bars and the broker data: the live bar fires; the day\'s data re-reads it without a second firing', () => {
  const mixed = (sig: number[], closes: (number | null)[], data: number[]): Evaluated => ({ ...bars(sig, closes, data), intraday: true });
  // the first reading: the live bar (index 2) holds against the carried line; the data dates up to index 1 mark `day`
  let r = run('bar', mixed([0, 0, 1], [T0 - 10 * min, T0 - 5 * min, null], [1, 1, 0]), null, T0);
  assert.deepEqual(r.firings.map(f => [f.bar_time, f.data_date]), [[bars([0, 0, 0], [0, 0, 0]).keys[2], undefined]]);
  assert.equal(r.state.day, bars([0, 0, 0], [0, 0, 0]).keys[1]);
  // the day's broker data out: the candle (now closed, index 2) holds on its own data too: no second firing
  r = run('bar', mixed([0, 0, 1], [T0 - 10 * min, T0 - 5 * min, T0 + min], [1, 1, 1]), r.state, T0 + 2 * min);
  assert.equal(r.firings.length, 0, 'decision 7: once per candle');
  assert.equal(r.state.day, bars([0, 0, 0], [0, 0, 0]).keys[2]);
  // the next candle did not hold during the day (against yesterday's line) but holds on its own day's data: it fires then
  r = run('bar', mixed([0, 0, 0, 0], [T0 - 10 * min, T0 - 5 * min, T0 + min, T0 + 6 * min], [1, 1, 1, 0]), r.state, T0 + 7 * min);
  assert.equal(r.firings.length, 0);
  r = run('bar', mixed([0, 0, 0, 1], [T0 - 10 * min, T0 - 5 * min, T0 + min, T0 + 6 * min], [1, 1, 1, 1]), r.state, T0 + 8 * min);
  assert.deepEqual(r.firings.map(f => f.data_date), [bars([0, 0, 0, 0], [0, 0, 0, 0]).keys[3]]);
  // a Flow-only alert (no intraday) is still read at its data dates only: the live bar fires nothing
  assert.equal(run('bar', bars([0, 0, 1], [T0 - 10 * min, T0 - 5 * min, null], [1, 1, 0]), null, T0).firings.length, 0);
});

test('a reading fires only on the bars after what its state has read (loop.ts keeps the message values of those alone)', () => {
  // every trigger, a price, a Flow and a mixed alert, random signals, data dates and states (none, behind, ahead), read three
  // times in a row with the state each reading left: no reading asks the values of a bar before tailOf's `from`
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const day = (i: number) => new Date(Date.UTC(2026, 0, 5) + i * 86400_000).toISOString().slice(0, 10);
  let asked = 0;
  for (let round = 0; round < 4000; round++) {
    const n = 1 + Math.floor(rnd() * 12), keys = Array.from({ length: n }, (_, i) => day(i)), live = rnd() < 0.5;
    const end = Date.parse(keys[n - 1] + 'T16:30:00+07:00'), closeMs = keys.map((k, i) => live && i === n - 1 ? null : Date.parse(k + 'T16:30:00+07:00'));
    const signal = Uint8Array.from({ length: n }, () => +(rnd() < 0.6));
    const kind = Math.floor(rnd() * 3), dataDays = kind === 0 ? null : Uint8Array.from({ length: n }, () => +(rnd() < 0.7));
    const pick = () => rnd() < 0.25 ? undefined : rnd() < 0.1 ? '' : day(Math.floor(rnd() * (n + 2)) - 1);
    let state: AlertState | null = rnd() < 0.2 ? null : { v: 1, seen: pick(), day: kind === 0 ? undefined : pick(), fired: rnd() < 0.3 ? pick() : undefined, at: rnd() < 0.3 ? end : undefined };
    if (state) for (const k of ['seen', 'day', 'fired', 'at'] as const) if (state[k] === undefined) delete state[k];
    const trigger = TRIGGERS[Math.floor(rnd() * TRIGGERS.length)], { from } = tailOf(keys, closeMs, dataDays, state);
    const e: Evaluated = { keys, closeMs, signal, dataDays, intraday: kind === 2,
      values: i => { asked++; assert.ok(i >= from && i < n, `round ${round}: bar ${i} asked, kept from ${from} of ${n} (${trigger}, ${JSON.stringify(state)})`); return { close: 1, value: null, target: null, time: keys[i] } } };
    for (let k = 0, now = end + Math.floor(rnd() * 30) * 3600_000; k < 3; k++, now += 61_000) state = step('a', trigger, e, state, now).state;
  }
  assert.ok(asked > 2000, `the readings fired (${asked})`);
});

test('the audit of 2026-12-30: an arm is a life of its own, an old price is not the price now, a candle others follow has closed', () => {
  const e = bars([1, 1], [T0 - 5 * min, null]), first = run('bar', e, stateOf({ v: 1, arm: 'k3' }), T0), again = run('bar', e, stateOf({ v: 1, arm: 'k4' }), T0 + min);
  assert.deepEqual([first.firings[0].firing_id, first.firings[0].arm, first.state.arm, first.firings[0].alert_id], [`a_0123456789abcdef0123:k3:${e.keys[1]}`, 'k3', 'k3', 'a_0123456789abcdef0123']);
  assert.notEqual(first.firings[0].firing_id, again.firings[0].firing_id);                                             // ERRORS M1763: an edited alert was silent for the rest of its candle, on a weekly one for the week
  assert.equal(run('bar', e, first.state, T0 + 2 * min).firings.length, 0); assert.equal(run('bar', e, null, T0).firings[0].arm, null);
  // ERRORS M1762: the source does not say what the price is now
  for (const t of TRIGGERS) { const r = step('a_0123456789abcdef0123', t, bars([1, 1], [T0 - 10 * min, T0 - 5 * min]), null, T0, false); assert.deepEqual([r.firings.length, r.state.seen], [0, undefined], t) }
  const s = { v: 1 as const, seen: e.keys[0] }; assert.equal(step('a_0123456789abcdef0123', 'minute', e, s, T0, false).firings.length, 0);
  assert.deepEqual(step('a_0123456789abcdef0123', 'bar_close', bars([0, 1], [T0 - 10 * min, T0 - min]), s, T0, false).firings.map(f => f.bar_time), [bars([0, 1], [0, 0]).keys[1]]);     // what has closed is read all the same
  const left = bars([0, 1, 0], [T0 - 10 * min, null, null]); assert.deepEqual(run('bar_close', left, { v: 1, seen: left.keys[0] }, T0).firings.map(f => f.bar_time), [left.keys[1]]);
});

test('the audit of 2026-12-31: a log-only firing does not hold back the day\'s own reading of its candle; a day whose data comes late is still read (ERRORS M1837, M1836)', () => {
  const day = (sig: number[], data: number[], now: number, state: AlertState | null) => { const keys = sig.map((_, i) => `2026-12-${14 + i}`); return step('a', 'bar', { ...bars(sig, sig.map((_, i) => Date.parse(`2026-12-${14 + i}T09:30:00Z`)), data), keys, values: i => ({ close: 1, value: null, target: null, time: keys[i] }), intraday: true }, state, now) };
  const start: AlertState = { v: 1, seen: '2026-12-15', day: '2026-12-15' }, evening = Date.parse('2026-12-16T14:00:00Z');
  /* the line of the day before says yes three hours after the close: written down; then the day's own data comes: told */
  const a = day([0, 0, 1], [1, 1, 0], evening, start); assert.deepEqual(a.firings.map(f => [f.bar_time, !!f.log_only, f.firing_id.endsWith(':late')]), [['2026-12-16', true, true]]); assert.equal(a.state.fired, undefined);
  const b = day([0, 0, 1], [1, 1, 1], evening + 3600_000, a.state); assert.deepEqual(b.firings.map(f => [f.bar_time, f.data_date, !!f.log_only]), [['2026-12-16', '2026-12-16', false]]); assert.equal(day([0, 0, 1], [1, 1, 1], evening + 7200_000, b.state).firings.length, 0);
  /* both at once, three hours late: told, not only written down */
  assert.deepEqual(day([0, 0, 1], [1, 1, 1], evening, start).firings.map(f => [f.data_date, !!f.log_only]), [['2026-12-16', false]]);
  /* 16 December has no data while 17 has: waited for, read when it comes, once */
  const c = day([0, 0, 1, 0], [1, 1, 0, 1], Date.parse('2026-12-17T10:00:00Z'), { ...start, seen: '2026-12-17' }); assert.deepEqual([c.firings.length, c.state.day, c.state.open], [0, '2026-12-17', ['2026-12-16']]);
  const d = day([0, 0, 1, 0], [1, 1, 1, 1], Date.parse('2026-12-17T12:00:00Z'), c.state); assert.deepEqual([d.firings.map(f => f.data_date), d.state.open], [['2026-12-16'], undefined]); assert.equal(day([0, 0, 1, 0], [1, 1, 1, 1], Date.parse('2026-12-17T13:00:00Z'), d.state).firings.length, 0);
  assert.equal(tailOf(['2026-12-15', '2026-12-16', '2026-12-17'], [1, 2, 3], Uint8Array.from([1, 1, 1]), c.state).from, 1, 'the waited candle is computed too');
});
