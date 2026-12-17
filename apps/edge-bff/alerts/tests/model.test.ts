// EXEC-TERMINAL-ALERTS A8: the Alerts page's pure rules (src/model.ts).
import { describe, expect, it } from 'vitest';
import { counts, dataOf, groupOf, isAlpha, kindOf, sentWords, terminalTf, watches, whenWords } from '../src/model.ts';

const price = { kind: 'test', test: { kind: 'event', signal: { lhs: { kind: 'price', field: 'close' }, op: 'crosses', rhs: { value: 4300 } } } };
const rsi = { kind: 'test', test: { kind: 'value', lhs: { kind: 'indicator', indicator: 'I13', output: 'rsi' }, op: 'gt', rhs: { value: 70 } } };
const alpha = { kind: 'test', test: { kind: 'event', signal: { lhs: { kind: 'indicator', indicator: 'I58', output: 'buy' } } } };
const flow = { kind: 'test', test: { kind: 'value', lhs: { kind: 'flow', metric: 'FL34', output: 'net' }, op: 'gt', rhs: { value: 12.7 } } };
const drawing = { kind: 'drawing', subject: { kind: 'price', field: 'close' }, op: 'crosses', drawing: { set_id: 's', drawing_id: 'd' } };

describe('what an alert watches', () => {
  it('is its drawing, then a Flow, then an Alpha (by its registry name), another indicator, else the price', () => {
    expect(kindOf({ conditions: [price] })).toBe('Price');
    expect(kindOf({ conditions: [rsi] })).toBe('Indicator');
    expect(isAlpha('I58')).toBe(true); expect(isAlpha('I13')).toBe(false);
    expect(kindOf({ conditions: [alpha] })).toBe('Alpha');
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
    expect(dataOf({ data_date: '2026-12-16', bar_time: null, timeframe: '1D', late: false })).toBe('Broker data of Wed 16 Dec');
    expect(dataOf({ data_date: null, bar_time: '2026-12-17 10:00', timeframe: '1h', late: true })).toBe('1h bar of 2026-12-17 10:00 · late');
    expect(sentWords({ toast: 'sent', browser: 'sent', email: 'email_failed' })).toBe('Toast, Browser · Email failed');
    expect(sentWords({ toast: 'muted_schedule', browser: 'muted_schedule' })).toBe('Muted');
    expect(sentWords({})).toBe('—');
  });
});
