/* EXEC-MULTI-TIMEFRAME F0: the bar keys (timekey.ts), the intraday decoder (datafile.ts intradaySeries) and the as-of
   alignment of one timeframe on another (frames.ts). The sessions here are those of the dev data (2026-12-03 Thu,
   2026-12-04 Fri): morning from 09:00, afternoon from 13:30 (Fri 14:00), IHSG's last 5m bar 16:00, a stock's 16:10.
   And the real-time door (barsource.ts): completed bars only, the history first. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DataError, intradaySeries } from '../../edge-bff/backtest/src/core/datafile.ts';
import type { Columnar, PriceSeries } from '../../edge-bff/backtest/src/core/datafile.ts';
import { barsFor, completedBars, mergeTail } from '../../edge-bff/backtest/src/core/barsource.ts';
import type { BarSource } from '../../edge-bff/backtest/src/core/barsource.ts';
import { alignIndex, knownKeys, projectSignal, projectValues } from '../../edge-bff/backtest/src/core/frames.ts';
import {
  DAILY, afterSession, atLeast, barKey, closeKey, dayOf, inPeriod, isIntradayKey, isTimeframe, periodEnd, plusMinutes, sessionEnds, tfMinutes,
} from '../../edge-bff/backtest/src/core/timekey.ts';
import { barKey as terminalBarKey } from '../../edge-bff/terminal/src/data/timeframe.ts';

const WIB = 7 * 3600;
const epoch = (wib: string) => Date.parse(`${wib}:00+07:00`) / 1000;
const code = (c: string) => (e: unknown) => { assert.ok(e instanceof DataError, String(e)); assert.equal((e as DataError).code, c, (e as Error).message); return true };

test('timekey: timeframes, their order and the bar key of the Terminal', () => {
  for (const tf of ['daily', '5m', '15m', '1h', '4h', '30m', '2h']) assert.ok(isTimeframe(tf), tf);
  for (const tf of ['', 'D', '1d', '0m', '5M', '5', 'h', '1w', 5, null]) assert.ok(!isTimeframe(tf), String(tf));
  assert.deepEqual(['5m', '15m', '1h', '4h', DAILY].map(tfMinutes), [5, 15, 60, 240, 1440]);
  assert.ok(atLeast('1h', '15m') && atLeast('15m', '15m') && atLeast(DAILY, '4h') && !atLeast('5m', '15m') && !atLeast('4h', DAILY));
  assert.throws(() => tfMinutes('1w'), RangeError);
  for (const wib of ['2026-12-04T09:00', '2026-12-04T16:10', '2026-12-03T13:30', '2026-01-01T00:05']) {
    const t = epoch(wib);
    assert.equal(barKey(t, WIB), wib);
    assert.equal(barKey(t, WIB), terminalBarKey(t, WIB), 'one key for the chart and the engines');
  }
  assert.equal(dayOf('2026-12-04T09:00'), '2026-12-04');
  assert.equal(dayOf('2026-12-04'), '2026-12-04');
  assert.ok(isIntradayKey('2026-12-04T09:00') && !isIntradayKey('2026-12-04'));
  assert.equal(plusMinutes('2026-12-04T23:55', 10), '2026-12-05T00:05');
});

test('timekey: a period ending on day `to` holds every bar of `to`, daily or intraday, and nothing of the next day; on daily keys it is the bare comparison', () => {
  const to = '2026-12-04';
  for (const k of ['2026-12-04', '2026-12-04T09:00', '2026-12-04T16:10', '2026-12-03T16:10']) assert.ok(k <= periodEnd(to), k);
  for (const k of ['2026-12-05', '2026-12-05T09:00']) assert.ok(!(k <= periodEnd(to)), k);
  assert.ok(!('2026-12-04T09:00' <= to), 'the failure periodEnd exists for: a bare comparison drops the bars of `to`');
  assert.ok(inPeriod('2026-12-03T09:00', '2026-12-03', to) && !inPeriod('2026-12-02T16:10', '2026-12-03', to));
  const days = ['2026-11-28', '2026-12-01', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-08'];
  for (const from of days) for (const t of days) for (const d of days) {
    assert.equal(inPeriod(d, from, t), d >= from && d <= t, `${d} in [${from}, ${t}]`);
  }
  assert.ok(afterSession('2026-12-04') > '2026-12-04T16:10' && afterSession('2026-12-04') < '2026-12-05');
  assert.ok(afterSession('2026-12-04') < '2026-12-05T09:00', 'known after the session: usable from the first bar of the next one (2A)');
});

test('timekey: when a bar is known — its close, held to its session end; the session end is the latest close over the market and the ticker', () => {
  const ihsg = ['2026-12-04T15:40', '2026-12-04T15:45', '2026-12-04T16:00'];             // IHSG ends at 16:00
  const bbca = ['2026-12-04T15:45', '2026-12-04T16:00', '2026-12-04T16:05', '2026-12-04T16:10'];
  assert.equal(sessionEnds('5m', ihsg).get('2026-12-04'), '2026-12-04T16:05');
  const ends = sessionEnds('5m', ihsg, bbca);
  assert.equal(ends.get('2026-12-04'), '2026-12-04T16:15', 'not the market\'s 16:05: the stock trades until 16:15');
  assert.equal(sessionEnds('5m', [...bbca].reverse(), ihsg).get('2026-12-04'), '2026-12-04T16:15', 'order of keys or calendars does not matter');
  assert.equal(sessionEnds(DAILY, ['2026-12-04']).size, 0);
  assert.equal(closeKey('2026-12-04T16:10', '5m', ends.get('2026-12-04')), '2026-12-04T16:15');
  assert.equal(closeKey('2026-12-04T09:00', '15m'), '2026-12-04T09:15');
  assert.equal(closeKey('2026-12-04T13:00', '4h', ends.get('2026-12-04')), '2026-12-04T16:15', 'the afternoon 4h bar: held to the session end, not 17:00');
  assert.equal(closeKey('2026-12-04T13:00', '4h'), '2026-12-04T17:00');
  assert.equal(closeKey('2026-12-04', DAILY, '2026-12-04T16:15'), '2026-12-04T16:15');
  assert.equal(closeKey('2026-12-04', DAILY), afterSession('2026-12-04'));
});

test('frames: as-of alignment — a base bar reads the last bar of another timeframe known by its own close, never a later one', () => {
  // 1h bars of BBCA on 2026-12-03 (the 13:00 bar covers 13:30-14:00) onto its 15m bars
  const h1 = ['2026-12-03T09:00', '2026-12-03T10:00', '2026-12-03T11:00', '2026-12-03T13:00', '2026-12-03T14:00', '2026-12-03T15:00', '2026-12-03T16:00'];
  const m15 = ['2026-12-03T09:00', '2026-12-03T09:15', '2026-12-03T09:30', '2026-12-03T09:45', '2026-12-03T10:00', '2026-12-03T11:45', '2026-12-03T13:30', '2026-12-03T13:45', '2026-12-03T15:45', '2026-12-03T16:00'];
  const ends = sessionEnds('15m', m15);
  const close = m15.map(k => closeKey(k, '15m', ends.get(dayOf(k))));
  const idx = alignIndex(knownKeys(h1, '1h', ends), close);
  // 09:00-09:30 close before 10:00: no 1h bar of the day is complete; 09:45 closes at 10:00 = the 09:00 bar's close
  assert.deepEqual(Array.from(idx), [-1, -1, -1, 0, 0, 2, 2, 3, 5, 6]);
  for (let i = 0; i < m15.length; i++) if (idx[i] >= 0) {
    assert.ok(knownKeys(h1, '1h', ends)[idx[i]] <= close[i], 'never a bar known after the base bar closes');
  }
  const s = projectSignal(Uint8Array.from([1, 0, 1, 1, 0, 0, 1]), idx);
  assert.deepEqual(Array.from(s), [0, 0, 0, 1, 1, 1, 1, 1, 0, 1]);
  assert.deepEqual(projectValues([10, 11, 12, 13, null, 15, 16], idx), [null, null, null, 10, 10, 12, 12, 13, 15, 16]);
});

test('frames: the daily price of a session is known at its end, a broker or event value from the first bar of the next session (2A)', () => {
  const days = ['2026-12-03', '2026-12-04'];
  const m5 = ['2026-12-03T15:45', '2026-12-03T16:00', '2026-12-03T16:10', '2026-12-04T09:00', '2026-12-04T09:05', '2026-12-04T16:10'];
  const ends = sessionEnds('5m', m5);
  const close = m5.map(k => closeKey(k, '5m', ends.get(dayOf(k))));
  assert.deepEqual(Array.from(alignIndex(knownKeys(days, DAILY, ends), close)), [-1, -1, 0, 0, 0, 1],
    'the daily bar of 12-03 from the last bar of 12-03 on (its close is the session end)');
  assert.deepEqual(Array.from(alignIndex(knownKeys(days, DAILY, ends, true), close)), [-1, -1, -1, 0, 0, 0],
    'broker data of 12-03 from the first bar of 12-04, never on 12-03 itself');
  assert.deepEqual(knownKeys(['2026-12-05'], DAILY, ends), [afterSession('2026-12-05')], 'a session without intraday bars: after it');
  // a daily base: broker values of day H are read on day H+1, as the daily engine does today
  assert.deepEqual(Array.from(alignIndex(knownKeys(days, DAILY, new Map(), true), ['2026-12-03', '2026-12-04', '2026-12-05'].map(d => closeKey(d, DAILY)))), [0, 1, 1]);
});

const doc = (tf: string, rows: [string, number | null, number | null, number | null, number | null, number | null][], extra: object = {}): Columnar => ({
  schema_version: 1, dataset: 'intraday', ticker: 'BBCA', timeframe: tf, columns: ['t', 'o', 'h', 'l', 'c', 'v'],
  t: rows.map(r => epoch(r[0])), o: rows.map(r => r[1]), h: rows.map(r => r[2]), l: rows.map(r => r[3]), c: rows.map(r => r[4]), v: rows.map(r => r[5]),
  ...extra,
}) as Columnar;

test('intradaySeries: the archive and the current file merge in time order, keys on the exchange clock; dropped rows are counted', () => {
  const archive = doc('15m', [['2026-12-03T15:45', 100, 101, 99, 100, 5], ['2026-12-03T16:00', 100, 100, 100, 100, null]]);
  const current = doc('15m', [['2026-12-04T09:00', 101, 102, 100, 101, 7], ['2026-12-04T09:15', null, null, null, null, 0], ['2026-12-04T09:30', 102, 103, 101, 103, 9]]);
  const s = intradaySeries('BBCA', '15m', [current, archive], WIB);
  assert.deepEqual(s.dates, ['2026-12-03T15:45', '2026-12-03T16:00', '2026-12-04T09:00', '2026-12-04T09:30']);
  assert.deepEqual(s.bars.C, [100, 100, 101, 103]);
  assert.deepEqual(s.bars.V, [5, null, 7, 9]);
  assert.equal(s.dropped, 1);
  assert.equal(s.bars.T, s.dates);
});

test('intradaySeries: another timeframe or ticker, a bar twice or out of order, a bad time, volume or offset are DATA_INTEGRITY; no bar is DATA_MISSING', () => {
  const ok = doc('15m', [['2026-12-04T09:00', 1, 1, 1, 1, 1]]);
  assert.throws(() => intradaySeries('BBCA', '1h', [ok], WIB), code('DATA_INTEGRITY'));
  assert.throws(() => intradaySeries('BBRI', '15m', [ok], WIB), code('DATA_INTEGRITY'));
  assert.throws(() => intradaySeries('BBCA', '15m', [{ ...ok, dataset: 'price' } as Columnar], WIB), code('DATA_INTEGRITY'));
  assert.throws(() => intradaySeries('BBCA', '15m', [ok, ok], WIB), code('DATA_INTEGRITY'), 'a bar in two files');
  assert.throws(() => intradaySeries('BBCA', '15m', [doc('15m', [['2026-12-04T09:15', 1, 1, 1, 1, 1], ['2026-12-04T09:00', 1, 1, 1, 1, 1]])], WIB), code('DATA_INTEGRITY'));
  assert.throws(() => intradaySeries('BBCA', '15m', [{ ...ok, t: ['2026-12-04'] } as unknown as Columnar], WIB), code('DATA_INTEGRITY'));
  assert.throws(() => intradaySeries('BBCA', '15m', [{ ...ok, t: [epoch('2026-12-04T09:00') + 0.5] } as Columnar], WIB), code('DATA_INTEGRITY'));
  assert.throws(() => intradaySeries('BBCA', '15m', [{ ...ok, v: ['7'] } as unknown as Columnar], WIB), code('DATA_INTEGRITY'));
  assert.throws(() => intradaySeries('BBCA', '15m', [{ ...ok, columns: ['t', 'o', 'h', 'l', 'c'] } as Columnar], WIB), code('DATA_INTEGRITY'));
  for (const off of [7.5 * 3600 + 0.5, 15 * 3600, NaN]) assert.throws(() => intradaySeries('BBCA', '15m', [ok], off), code('DATA_INTEGRITY'));
  assert.throws(() => intradaySeries('BBCA', '15m', [], WIB), code('DATA_MISSING'));
  assert.throws(() => intradaySeries('BBCA', '15m', [doc('15m', [['2026-12-04T09:00', null, 1, 1, 1, 1]])], WIB), code('DATA_MISSING'));
});

/* ---- the real-time door (barsource.ts) ----------------------------------------------------------------------------- */
const series = (keys: string[], c0 = 100): PriceSeries => {
  const C = keys.map((_, i) => c0 + i);
  return { ticker: 'BBCA', dates: keys, dropped: 0, bars: { O: C, H: C, L: C, C, V: keys.map(() => 1), T: keys } };
};

test('barsource: only completed bars enter — a bar still forming at `now` is never read; the end-of-day files lose nothing', () => {
  const s = series(['2026-12-04T15:30', '2026-12-04T15:45', '2026-12-04T16:00']);
  assert.equal(completedBars(s, '15m', '2026-12-04T17:30'), s, 'after the session: every bar, the same object');
  assert.deepEqual(completedBars(s, '15m', '2026-12-04T16:00').dates, ['2026-12-04T15:30', '2026-12-04T15:45']);
  assert.deepEqual(completedBars(s, '15m', '2026-12-04T15:59').dates, ['2026-12-04T15:30']);
  assert.deepEqual(completedBars(s, '15m', '2026-12-04T16:15').dates, s.dates, 'the last bar closes at the session end');
  const cut = completedBars(s, '15m', '2026-12-04T15:45');
  assert.deepEqual(cut.bars.C, [100], 'the 15:30 bar closes at 15:45');
  assert.deepEqual(completedBars(s, '15m', '2026-12-04T15:44').dates, [], 'a minute earlier it is still forming');
  assert.equal(cut.bars.T, cut.dates);
});

test('barsource: the history wins up to its last bar, a feed adds only later bars; one source or two give the same bars', async () => {
  const history = series(['2026-12-04T09:00', '2026-12-04T09:15'], 100);
  const tail = series(['2026-12-04T09:15', '2026-12-04T09:30', '2026-12-04T09:45'], 500);
  const m = mergeTail(history, tail);
  assert.deepEqual(m.dates, ['2026-12-04T09:00', '2026-12-04T09:15', '2026-12-04T09:30', '2026-12-04T09:45']);
  assert.deepEqual(m.bars.C, [100, 101, 501, 502], 'the 09:15 bar of the history, not the feed\'s');
  assert.equal(mergeTail(history, null), history);
  assert.equal(mergeTail(history, series(['2026-12-04T09:00'])), history);
  assert.throws(() => mergeTail(history, series(['2026-12-04T09:45', '2026-12-04T09:30'])), RangeError);
  const published: BarSource = { timeframe: '15m', history: async () => history };
  const live: BarSource = { timeframe: '15m', history: async () => history, tail: async (_t, after) => { assert.equal(after, '2026-12-04T09:15'); return tail } };
  assert.deepEqual((await barsFor(published, 'BBCA', '2026-12-04T17:30')).dates, history.dates);
  assert.deepEqual((await barsFor(live, 'BBCA', '2026-12-04T09:50')).dates, ['2026-12-04T09:00', '2026-12-04T09:15', '2026-12-04T09:30'],
    'at 09:50 the 09:45 bar is still forming');
});
