// EXEC-TERMINAL-ALERTS A8: the Alerts page's pure rules (src/model.ts).
import { describe, expect, it } from 'vitest';
import { conditionWords, conditionsWords, copyName, counts, expiredNow, dataOf, groupOf, intervalWords, isEdge, kindOf, olderKept, sentParts, sentWords, terminalTf, watches, whenWords } from '../src/model.ts';

const price = { kind: 'test', test: { kind: 'event', signal: { lhs: { kind: 'price', field: 'close' }, op: 'crosses', rhs: { value: 4300 } } } };
const rsi = { kind: 'test', test: { kind: 'value', lhs: { kind: 'indicator', indicator: 'I13', output: 'rsi' }, op: 'gt', rhs: { value: 70 } } };
const alpha = { kind: 'test', test: { kind: 'event', signal: { lhs: { kind: 'indicator', indicator: 'I58', output: 'buy' } } } };
const flow = { kind: 'test', test: { kind: 'value', lhs: { kind: 'flow', metric: 'FL34', output: 'net' }, op: 'gt', rhs: { value: 12.7 } } };
const drawing = { kind: 'drawing', subject: { kind: 'price', field: 'close' }, op: 'crosses', drawing: { set_id: 's', drawing_id: 'd' } };

describe('what an alert watches', () => {
  it('is its drawing, then a Flow, then an EDGE indicator (by its registry group), another indicator, else the price', () => {
    expect(kindOf({ conditions: [price] })).toBe('Price');
    expect(kindOf({ conditions: [rsi] })).toBe('Indicator');
    expect(isEdge('I58')).toBe(true); expect(isEdge('I13')).toBe(false);
    expect(kindOf({ conditions: [alpha] })).toBe('EDGE');
    expect(kindOf({ conditions: [rsi, flow] })).toBe('Flow');
    expect(kindOf({ conditions: [flow, drawing] })).toBe('Drawing');
    expect(watches({ conditions: [rsi] })).toMatch(/^Indicator · /);
    expect(watches({ conditions: [price] })).toBe('Price · Close');
  });
});

describe('words of the page', () => {
  it('groups the statuses as the tabs count them', () => {
    expect(groupOf('expired')).toBe('stopped');
    expect(counts([{ status: 'active' }, { status: 'active' }, { status: 'paused' }, { status: 'expired' }, { status: 'triggered' }]))
      .toEqual({ all: 5, active: 2, triggered: 1, paused: 1, stopped: 1 });
  });
  it("writes times on the exchange's clock and the Terminal's timeframe keys", () => {
    const now = new Date('2026-12-17T08:00:00Z');                                  // 15:00 WIB
    expect(whenWords('2026-12-17T07:45:00Z', now)).toBe('Today 14:45');
    expect(whenWords('2026-12-16T09:05:00Z', now)).toBe('Wed 16 Dec 16:05');
    expect(whenWords(null, now)).toBe('—');
    expect([terminalTf('1D'), terminalTf('1W'), terminalTf('15m')]).toEqual(['D', 'W', '15m']);
  });
  it("names a log row's data and its channels", () => {
    // the server words it (app/alerts.py data_words, tests/test_alerts.py); the page shows it as given
    expect(dataOf({ data_words: 'Broker data of Wed 16 Dec' })).toBe('Broker data of Wed 16 Dec');
    expect(dataOf({ data_words: '' })).toBe('—');
    expect(sentWords({ toast: 'sent', browser: 'sent', email: 'email_failed' })).toBe('Toast, Browser · Email failed');
    expect(sentWords({ toast: 'muted_schedule', browser: 'muted_schedule' })).toBe('Muted');
    expect(sentWords({})).toBe('—');
  });
});

/* UD343 (ALERTS_PAGE_MOCKUP): the line under a name is the alert's conditions in words, read back from the grammar the
   Terminal writes (alertModel.ts), with its operators' and drawings' words and the registries' names */
describe('the conditions in words', () => {
  const c = (test: unknown) => ({ kind: 'test', test });
  it('says a line condition, a signal, a channel, a move and a drawing', () => {
    expect(conditionWords(price)).toBe('Close Crossing 4,300');
    expect(conditionWords(c({ kind: 'state', lhs: { kind: 'indicator', indicator: 'I13', output: 'rsi' }, op: 'gt', rhs: { value: 70 } }))).toBe('RSI Greater Than 70');
    expect(conditionWords(c({ kind: 'event', within: 1, signal: { lhs: { kind: 'indicator', indicator: 'I58', output: 'long' }, op: 'crosses_above', rhs: { value: 0.5 } } })))
      .toMatch(/^EDGE KAMA · .+ appears$/);
    expect(conditionWords(c({ kind: 'state', lhs: { kind: 'indicator', indicator: 'I58', output: 'long' }, op: 'gt', rhs: { value: 0.5 } }))).toMatch(/^EDGE KAMA · .+ appears$/);
    expect(conditionWords(c({ kind: 'channel', of: { kind: 'price', field: 'close' }, op: 'enters', upper: { value: 4420 }, lower: { value: 4310 } }))).toBe('Close Entering Channel 4,420–4,310');
    expect(conditionWords(c({ kind: 'value', metric: { kind: 'transform', fn: 'change', of: { kind: 'indicator', indicator: 'I13', output: 'rsi' }, args: { bars: 5 } }, op: 'ge', value: 10 })))
      .toBe('RSI Moving Up 10 in 5 bars');
    // EXEC-ALERT-LINE-GAP (ALERT_LINE_GAP_MOCKUP box 2): Above By / Below By, the bars of Std dev only when not 20
    const gap = (args: object, op: string, value: number) => c({ kind: 'value', op, value, metric: { kind: 'transform', fn: 'gap', of: { kind: 'indicator', indicator: 'I01', output: 'sma' }, args } });
    expect(conditionWords(gap({ unit: 'pct', base: 'low', length: 20 }, 'le', -3))).toMatch(/^Low Below By 3% \S/);
    expect(conditionWords(gap({ unit: 'sd', base: 'close', length: 20 }, 'ge', 2))).toMatch(/^Close Above By 2 std dev \S/);
    expect(conditionWords(gap({ unit: 'sd', base: 'close', length: 50 }, 'ge', 2))).toMatch(/^Close Above By 2 std dev over 50 bars \S/);
    expect(conditionWords(gap({ unit: 'price', base: 'high', length: 20 }, 'ge', 150))).toMatch(/^High Above By 150 \S/);
    // UD545: either side of the line; the bounds sent are the last numbers inside (alertModel.ts justBelow), read back whole
    const either = c({ kind: 'value', op: 'outside', value: -99.99999999999999, value2: 99.99999999999999, metric: { kind: 'transform', fn: 'gap', of: { kind: 'indicator', indicator: 'I01', output: 'sma' }, args: { unit: 'price', base: 'close' } } });
    expect(conditionWords(either)).toMatch(/^Close Above or Below By 100 \S/);
    // UD545: a Flow value against its own Reference line, in the dialog's words; the value named where there are two
    const ref = (metric: string, output: string, params: object) => c({ kind: 'event', within: 1, signal: { lhs: { kind: 'flow', metric, output, params }, op: 'crosses_above', rhs: { value: 0.5 } } });
    expect(conditionWords(ref('FL14', 'asym_above', { ref: 'pctl', ref_pct: 90, ref_window: 40 }))).toMatch(/ · Above Percentile 90 \(40\) starts$/i);
    expect(conditionWords(ref('FL14', 'asym_out', { ref: 'sd', ref_sd: 1, ref_sd_len: 120 }))).toMatch(/ · Outside ±1 SD \(120\) starts$/i);
    expect(conditionWords(ref('FL01', 'sell_below', { ref: 'avg', ref_avg: 20 }))).toMatch(/ · Sell below Average 20 starts$/i);
    expect(conditionWords(c({ kind: 'window', mode: 'streak', length: 3, test: { kind: 'state', lhs: { kind: 'indicator', indicator: 'I58', output: 'long' }, op: 'gt', rhs: { value: 0.5 } } })))
      .toMatch(/^EDGE KAMA · .+ holds 3 bars$/);
    expect(conditionWords(drawing, { 's/d': 'trend-line' })).toBe('Close Crossing trend line');
    expect(conditionWords(drawing)).toBe('Close Crossing a drawing no longer on the chart');
    expect(conditionsWords({ conditions: [price, drawing], drawing_kinds: { 's/d': 'horizontal-ray' } })).toBe('Close Crossing 4,300 · Close Crossing horizontal ray');
    /* UD548: a price against a Flow line's Deviation bands is said as the band, never "Buy VWAP Rolling Crossing 2" */
    const line = { kind: 'flow', metric: 'FL17', output: 'value', params: {} }, dist = (base = 'close', length = 20) => ({ kind: 'transform', fn: 'gap', of: line, args: { unit: 'sd', base, length } });
    expect(conditionWords(c({ kind: 'event', within: 1, signal: { lhs: dist(), op: 'crosses', rhs: { value: 2 } } }))).toMatch(/^Close Crossing \S.* Upper band \(2 std dev\)$/);
    expect(conditionWords(c({ kind: 'state', lhs: dist('low', 60), op: 'lt', rhs: { value: -2.5 } }))).toMatch(/^Low Less Than \S.* Lower band \(2\.5 std dev over 60 bars\)$/);
    expect(conditionWords(c({ kind: 'channel', of: dist(), op: 'outside', upper: { value: 2 }, lower: { value: -2 } }))).toMatch(/^Close Outside Channel \S.* bands \(2 std dev\)$/);
  });
  it("names a Flow alert's interval Daily and a log row's channels as icons and reasons", () => {
    expect(intervalWords('1D', 'Flow')).toBe('Daily'); expect(intervalWords('1D', 'Price')).toBe('1D'); expect(intervalWords('15m')).toBe('15m');
    expect(sentParts({ toast: 'sent', browser: 'sent', email: 'email_failed' })).toEqual({ went: ['toast', 'browser'], not: ['Email failed'] });
    expect(sentParts({ toast: 'muted_schedule', browser: 'muted_schedule' })).toEqual({ went: [], not: ['Muted'] });
  });
});

// ERRORS R2-03, R2-04: an alert past its expiry, whatever its status, is offered Edit expiry (the server refuses a Resume)
describe('an alert past its expiry', () => {
  it('is expired by its status or by its date', () => {
    const now = Date.parse('2026-12-18T05:00:00Z');
    expect(expiredNow({ status: 'expired', expires_at: null }, now)).toBe(true);
    expect(expiredNow({ status: 'paused', expires_at: '2026-12-18T04:59:00Z' }, now)).toBe(true);
    expect(expiredNow({ status: 'triggered', expires_at: '2026-12-18T04:59:00Z' }, now)).toBe(true);
    expect(expiredNow({ status: 'paused', expires_at: '2026-12-19T00:00:00Z' }, now)).toBe(false);
    expect(expiredNow({ status: 'triggered', expires_at: null }, now)).toBe(false);
  });
});

describe('the re-check of 2026-12-18 (P2-09, P2-10)', () => {
  it('names a copy within 120 characters: (copy), then (copy 2), a long name cut on a word', () => {
    expect(copyName('RSI cross')).toBe('RSI cross (copy)');
    expect(copyName('RSI cross (copy)')).toBe('RSI cross (copy 2)');
    expect(copyName('RSI cross (copy 2)')).toBe('RSI cross (copy 3)');
    const long = 'Close Crossing Down horizontal line on the weekly chart '.repeat(3).trim().slice(0, 118);
    const c = copyName(long);
    expect(c.length).toBeLessThanOrEqual(120); expect(c.endsWith('… (copy)')).toBe(true);
  });
  it("says a drawing's level, so two Fibonacci levels do not read the same", () => {
    const fib = (level: number) => ({ kind: 'drawing', subject: { kind: 'price', field: 'close' }, op: 'crosses', drawing: { set_id: 's', drawing_id: 'f', level } });
    const kinds = { 's/f': 'fib-retracement' };
    expect(conditionWords(fib(0.618), kinds)).not.toBe(conditionWords(fib(0.5), kinds));
    expect(conditionWords(fib(0.618), kinds)).toMatch(/ 0\.618$/);
  });
});

describe('check round r2 P-02: the Log keeps the older rows a reader opened only inside the period', () => {
  const row = (id: number, at: string) => ({ event_id: id, fired_at: at });
  const held = [row(14, '2026-12-17T08:00:00Z'), row(13, '2026-12-17T07:00:00Z'), row(12, '2026-12-17T06:00:00Z'), row(11, '2026-12-16T09:00:00Z'), row(10, '2026-12-16T08:00:00Z')];
  it('after 00:00 WIB an empty Today page keeps nothing of yesterday', () => {
    expect(olderKept(held, [], '2026-12-17T17:00:00+00:00')).toEqual([]);
  });
  it('a fresh page keeps the older rows still inside the period, below it', () => {
    expect(olderKept(held, [row(14, '2026-12-17T08:00:00Z'), row(13, '2026-12-17T07:00:00Z')], '2026-12-16T17:00:00+00:00').map(x => x.event_id)).toEqual([12]);
    expect(olderKept(held, [row(14, '2026-12-17T08:00:00Z')], '2026-12-10T17:00:00+00:00').map(x => x.event_id)).toEqual([13, 12, 11, 10]);
  });
  it('nothing is kept when the reader opened no older rows', () => {
    expect(olderKept(held.slice(0, 2), held.slice(0, 2), null)).toEqual([]);
  });
});

describe('UD467: a held firing in the Log', () => {
  it('says it waits for the schedule, then what went', () => {
    expect(sentWords({ toast: 'deferred', browser: 'deferred', email: 'deferred' })).toBe('Held until the schedule opens');
    expect(sentWords({ toast: 'sent', browser: 'sent', email: 'sent' })).toBe('Toast, Browser, Email');
    expect(sentWords({ toast: 'stopped' })).toBe('Not sent: the alert stopped first');
  });
});

describe('the audit of 2026-12-30', () => {
  const dv = (output: string, test: any, says: string, out: string) => ({ kind: 'test', test, src: [{ at: 'test.lhs', iid: '0123456789abcdef', says, out }] });
  it('names a futures figure and its signal in the words it was made with (ERRORS M1775)', () => {
    const ref = (output: string) => ({ kind: 'contract', indicator: 'DV10', output, params: {} }), size = dv('xl', { kind: 'state', lhs: ref('xl'), op: 'gt', rhs: { value: 0.0000071 } }, 'OI Flow · Long buildup, size', 'value'),
      state = dv('is_xl', { kind: 'state', lhs: ref('is_xl'), op: 'gt', rhs: { value: 0.5 } }, 'OI Flow · Long buildup', 'state');
    expect(conditionWords(size)).toBe('OI Flow · Long buildup, size Greater Than 0.0000071'); expect(conditionWords(state)).toBe('OI Flow · Long buildup is on'); expect(watches({ conditions: [size] })).toBe('Futures · OI Flow · Long buildup, size');
    /* a share's lab indicator is a Flow one (EXEC-BREAKOUT-ALERTS) */
    const share = { kind: 'test', test: { kind: 'event', within: 1, signal: { lhs: { kind: 'contract', indicator: 'FL902', output: 'new_up', params: {} }, op: 'crosses_above', rhs: { value: 0.5 } } }, src: [{ at: 'test.signal.lhs', iid: '0123456789abcdef', says: 'Breakout V1 · New breakout up', out: 'event' }] } as any;
    expect(watches({ conditions: [share] })).toBe('Flow · Breakout V1 · New breakout up'); expect(conditionWords(share)).toBe('Breakout V1 · New breakout up appears');
    expect(conditionWords({ kind: 'test', test: size.test })).toBe('Futures figure Greater Than 0.0000071'); expect((size.test as any).lhs.says).toBeUndefined();
  });
  it('says why a browser showed nothing', () => { expect(sentWords({ browser: 'no_permission' })).toBe('Browser notification not shown: this browser does not allow it') });
});
