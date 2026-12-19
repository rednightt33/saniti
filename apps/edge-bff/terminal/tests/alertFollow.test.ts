/* EXEC-ALERT-LAYOUTS L1 (UD464 nomor 5, the user 2026-12-19: "alert itu ikut value indikator yang dikasih alertnya. Kalau
   value indikator berubah karena settingsnya berubah, otomatis ya alert ngikut valuenya. Jadi alert should stick to value."):
   a condition names the chart's indicator each source was read from (src), and follows that indicator's new settings. */
import { describe, expect, it } from 'vitest';
import { followed, followedParams, lineCondition, replacedAt, retitled, sourcePaths, srcInScope, valueAt, withSrc, drawingCondition } from '../src/app/alertModel';
import type { LiveIndicator, Source } from '../src/app/alertModel';

const RSI = (length: number): Source => ({ kind: 'indicator', indicator: 'I13', output: 'rsi', params: { length, source: 'close' } });
const SMA = (length: number): Source => ({ kind: 'indicator', indicator: 'I01', output: 'sma', params: { length, source: 'close' } });
const FL = (window: number): Source => ({ kind: 'flow', metric: 'FL34', output: 'value', params: { window } });
const CLOSE: Source = { kind: 'price', field: 'close' };
const LAY = 'lay_' + 'a'.repeat(32), A1 = '0123456789abcdef', A2 = 'fedcba9876543210';
const live = (outs: [string, Record<string, unknown>][], title: (p: Record<string, unknown>) => string, now: Record<string, unknown>): LiveIndicator =>
  ({ outs: new Map(outs), base: title(now), titleOf: p => title({ ...now, ...p }) });
const rsiTitle = (p: Record<string, unknown>) => `RSI (${p.length}, ${p.source})`;

describe('the indicator each source was read from', () => {
  it('names each source by its place, a price field and a value none', () => {
    const c = lineCondition({ source: RSI(14), op: 'crosses', target: SMA(20) });
    expect(sourcePaths(c)).toEqual(['test.signal.lhs', 'test.signal.rhs']);
    const s = withSrc(c, [{ source: RSI(14), iid: A1 }, { source: SMA(20), iid: A2 }], LAY);
    expect(s.src).toEqual([{ at: 'test.signal.lhs', iid: A1, layout_id: LAY }, { at: 'test.signal.rhs', iid: A2, layout_id: LAY }]);
    // a channel, a move and a gap: every place found; a value bound and a price field name nothing
    expect(sourcePaths(lineCondition({ source: CLOSE, op: 'inside', upper: SMA(50), lower: { value: 1 } }))).toEqual(['test.upper']);
    expect(sourcePaths(lineCondition({ source: FL(5), op: 'moving_up', amount: 3, bars: 2 }))).toEqual(['test.metric.of']);
    expect(sourcePaths(lineCondition({ source: CLOSE, op: 'above_by', target: SMA(20), amount: 3, gapUnit: 'pct' }))).toEqual(['test.metric.of']);
    expect(sourcePaths(drawingCondition(SMA(20), 'crosses', 'chart', 'd1'))).toEqual(['subject']);
    // no indicator id (the price, an option made before L1), no layout: no src, or one without layout_id
    expect('src' in withSrc(lineCondition({ source: CLOSE, op: 'gt', target: { value: 1 } }), [{ source: CLOSE }], LAY)).toBe(false);
    expect(withSrc(lineCondition({ source: RSI(14), op: 'gt', target: { value: 70 } }), [{ source: RSI(14), iid: A1 }], null).src).toEqual([{ at: 'test.lhs', iid: A1 }]);
  });
  it('reads and replaces at a place without changing the rest', () => {
    const c = lineCondition({ source: RSI(14), op: 'gt', target: { value: 70 } });
    const d = replacedAt(c, 'test.lhs', RSI(21));
    expect(valueAt(d, 'test.lhs')).toEqual(RSI(21));
    expect(valueAt(c, 'test.lhs')).toEqual(RSI(14));                           // a copy
    expect(valueAt(d, 'test.rhs')).toEqual({ value: 70 });
  });
  it('takes only the settings the source holds, the layout rule of the drawings', () => {
    expect(followedParams({ length: 14, source: 'close', ma_type: 'SMA' }, { length: 21, source: 'close', colour: '#fff' })).toEqual({ length: 21, source: 'close', ma_type: 'SMA' });
    expect(followedParams({ length: 14, source: 'close' }, { length: 14, source: 'close', extra: 1 })).toBeNull();
    expect(srcInScope({ at: 'x', iid: A1, layout_id: LAY }, LAY)).toBe(true);
    expect(srcInScope({ at: 'x', iid: A1, layout_id: LAY }, null)).toBe(false);
    expect(srcInScope({ at: 'x', iid: A1 }, null)).toBe(true);
    expect(srcInScope({ at: 'x', iid: A1 }, LAY)).toBe(false);
  });
  it('renames a default name, not one the person wrote', () => {
    expect(retitled('RSI (14, close) Crossing 70', 'RSI (14, close)', 'RSI (21, close)')).toBe('RSI (21, close) Crossing 70');
    expect(retitled('My RSI alert', 'RSI (14, close)', 'RSI (21, close)')).toBe('My RSI alert');
  });
});

describe('an alert follows its indicator', () => {
  const made = (cond: object) => ({ conditions: [cond], name: 'RSI (14, close) Crossing 70', message: '{{ticker}}, {{interval}} RSI (14, close) Crossing 70' });
  const cond = withSrc(lineCondition({ source: RSI(14), op: 'crosses', target: { value: 70 } }), [{ source: RSI(14), iid: A1 }], LAY);
  it('takes the new settings, its default name and message with them', () => {
    const f = followed(made(cond), new Map([[A1, live([['indicator:I13:rsi', { length: 21, source: 'close' }]], rsiTitle, { length: 21, source: 'close' })]]), LAY)!;
    expect(valueAt(f.conditions[0], 'test.signal.lhs')).toEqual(RSI(21));
    expect((f.conditions[0] as { src: unknown }).src).toEqual(cond.src);                 // it still names its indicator
    expect([f.name, f.message]).toEqual(['RSI (21, close) Crossing 70', '{{ticker}}, {{interval}} RSI (21, close) Crossing 70']);
  });
  it('stays as it is on another layout, for another indicator, an output no longer drawn, or the same settings', () => {
    const now = live([['indicator:I13:rsi', { length: 21, source: 'close' }]], rsiTitle, { length: 21, source: 'close' });
    expect(followed(made(cond), new Map([[A1, now]]), 'lay_' + 'b'.repeat(32))).toBeNull();   // a copy of the layout
    expect(followed(made(cond), new Map([[A2, now]]), LAY)).toBeNull();
    expect(followed(made(cond), new Map([[A1, live([['indicator:I13:other', { length: 21 }]], rsiTitle, { length: 21 })]]), LAY)).toBeNull();
    expect(followed(made(cond), new Map([[A1, live([['indicator:I13:rsi', { length: 14, source: 'close' }]], rsiTitle, { length: 14, source: 'close' })]]), LAY)).toBeNull();
    // an alert made before L1 (no src) keeps its own settings
    expect(followed(made(lineCondition({ source: RSI(14), op: 'crosses', target: { value: 70 } })), new Map([[A1, now]]), LAY)).toBeNull();
  });
  it('follows a Flow indicator, and only the source that names the changed indicator of two', () => {
    const two = withSrc(lineCondition({ source: SMA(20), op: 'crosses', target: SMA(50) }), [{ source: SMA(20), iid: A1 }, { source: SMA(50), iid: A2 }], null);
    const f = followed({ conditions: [two], name: 'SMA (20, close) Crossing SMA (50, close)', message: '' },
      new Map([[A2, live([['indicator:I01:sma', { length: 100, source: 'close' }]], p => `SMA (${p.length}, ${p.source})`, { length: 100, source: 'close' })]]), null)!;
    expect([valueAt(f.conditions[0], 'test.signal.lhs'), valueAt(f.conditions[0], 'test.signal.rhs')]).toEqual([SMA(20), SMA(100)]);
    expect(f.name).toBe('SMA (20, close) Crossing SMA (100, close)');
    const flow = withSrc(lineCondition({ source: FL(5), op: 'gt', target: { value: 0 } }), [{ source: FL(5), iid: A1 }], null);
    const g = followed({ conditions: [flow], name: 'FL34 (5) Greater Than 0', message: '' }, new Map([[A1, live([['flow:FL34:value', { window: 10 }]], p => `FL34 (${p.window})`, { window: 10 })]]), null)!;
    expect(valueAt(g.conditions[0], 'test.lhs')).toEqual(FL(10));
  });
});
