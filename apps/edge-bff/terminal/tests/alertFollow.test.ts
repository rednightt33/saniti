/* EXEC-ALERT-LAYOUTS L1 (UD464 nomor 5, the user 2026-12-19: "alert itu ikut value indikator yang dikasih alertnya. Kalau
   value indikator berubah karena settingsnya berubah, otomatis ya alert ngikut valuenya. Jadi alert should stick to value."):
   a condition names the chart's indicator each source was read from (src), and follows that indicator's new settings. */
import { describe, expect, it } from 'vitest';
import { OWN_BAND, followed, followedParams, followedRef, keptStart, staying, signalCondition, kindOf, lineCondition, replacedAt, retitled, sourcePaths, srcInScope, valueAt, withSrc, drawingCondition } from '../src/app/alertModel';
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

/* UD545 (the user 2026-12-23: "ketika value HI keluar dari, in this case percentile, maka alert akan trigger"): a Flow value
   against its own Reference line, an output of the indicator (`asym_above`), follows the indicator and its line. */
describe('a Flow value against its own Reference line', () => {
  const pctl = { window: 5, scope: 'all', ref: 'pctl', ref_pct: 90, ref_window: 40 };
  const HHI = (output: string, params: Record<string, unknown>): Source => ({ kind: 'flow', metric: 'FL14', output, params });
  const title = (p: Record<string, unknown>) => `Concentration HHI (${p.window})`;
  const made = (output: string, params: Record<string, unknown>, words: string) => ({ name: `${title(params)} ${words} Starts`, message: `{{ticker}} ${title(params)} ${words} Starts`,
    conditions: [withSrc(signalCondition({ source: HHI(output, params), way: 'starts' }), [{ source: HHI(output, params), iid: A1 }], LAY)] });
  const at = (f: any) => valueAt(f.conditions[0], 'test.signal.lhs') as any;
  const chart = (outs: string[], now: Record<string, unknown>) => new Map([[A1, live(outs.map(o => [`flow:FL14:${o}`, now]), title, now)]]);
  it('is a state, derived from its name and the series it reads', () => {
    expect(['asym_above', 'asym_below', 'asym_out'].map(o => kindOf(HHI(o, pctl)))).toEqual(['state', 'state', 'state']);
    expect(kindOf(HHI('nothing_above', pctl))).toBe('none');
    expect(kindOf({ kind: 'flow', metric: 'FL34', output: 'band_above', params: {} })).toBe('none');         // a series that is no value
  });
  it('follows the line: its numbers, another kind of line with its own numbers, and the name', () => {
    const a = made('asym_above', pctl, 'Above Percentile 90 (40)');
    const f = followed(a, chart(['asym', 'asym_above', 'asym_below'], { ...pctl, ref_pct: 95, ref_color: true }), LAY)!;
    expect(at(f).params).toEqual({ ...pctl, ref_pct: 95 });
    expect(f.name).toBe('Concentration HHI (5) Above Percentile 95 (40) Starts');
    const g = followed(a, chart(['asym', 'asym_above', 'asym_below', 'asym_out'], { window: 5, scope: 'all', ref: 'sd', ref_sd: 1, ref_sd_len: 120, ref_color: true }), LAY)!;
    expect(at(g).params).toEqual({ window: 5, scope: 'all', ref: 'sd', ref_sd: 1, ref_sd_len: 120 });
    expect(g.message).toBe('{{ticker}} Concentration HHI (5) Above +1 SD (120) Starts');
  });
  it('keeps the line it was made with when the chart has none, its other settings following', () => {
    const f = followed(made('asym_above', pctl, 'Above Percentile 90 (40)'), chart(['asym'], { window: 10, scope: 'all', ref: 'off' }), LAY)!;
    expect(at(f).params).toEqual({ ...pctl, window: 10 });
    expect(f.name).toBe('Concentration HHI (10) Above Percentile 90 (40) Starts');
    const sd = { window: 5, scope: 'all', ref: 'sd', ref_sd: 2, ref_sd_len: 120 };
    // "outside the band" has no meaning on a single line: the band is kept
    expect(followed(made('asym_out', sd, 'Outside ±2 SD (120)'), chart(['asym', 'asym_above', 'asym_below'], { window: 5, scope: 'all', ref: 'avg', ref_avg: 20 }), LAY)).toBeNull();
    expect(followedRef('asym_above', pctl, { ...pctl, ref_color: true })).toBeNull();
  });
});
/* ERRORS M1026: a start date kept by the alert while the chart's follows the view names the alert's title, not the chart's */
it('M1026: the title of a followed alert is of the settings the alert holds', () => {
  const src = (p: Record<string, unknown>): Source => ({ kind: 'flow', metric: 'FL18', output: 'value', params: p });
  const t = (p: Record<string, unknown>) => `Buy VWAP · Anchored (${p.anchor}, top ${p.top})`;
  const was = { anchor: '2026-10-01', top: 3 }, c = withSrc(lineCondition({ source: { kind: 'price', field: 'close' }, op: 'crosses', target: src(was) }), [{ source: src(was), iid: A1 }], LAY);
  const f = followed({ conditions: [c], name: `Close Crossing ${t(was)}`, message: '' }, new Map([[A1, { outs: new Map([['flow:FL18:value', { top: 5 }]]), base: t({ anchor: 'view', top: 5 }), titleOf: t }]]), LAY)!;
  expect(f.name).toBe('Close Crossing Buy VWAP · Anchored (2026-10-01, top 5)');
  expect((valueAt(f.conditions[0], 'test.signal.rhs') as any).params).toEqual({ anchor: '2026-10-01', top: 5 });
});
/* EXEC-REFINE-23DEC UD541 A (the user 2026-12-24: "4A", the picture "Kunci tanggal awalnya"; ERRORS M1030): a line that starts at
   the first candle in view: the alert keeps the date it was made with and the dialog says it */
describe('UD541 A: the start date an alert keeps', () => {
  it('is said only for a start that moves with the view', () => {
    expect(keptStart({ anchor: '2026-06-02', top: 3 }, ['anchor'])).toBe('2026-06-02');
    expect(keptStart({ start: '2026-06-02', brokers: 'grow' }, ['start', 'brokers'])).toBe('2026-06-02');
    expect(keptStart({ anchor: '2026-06-02', top: 3 }, [])).toBeNull();                    // a date the person chose
    expect(keptStart({ brokers: 'BK,AK' }, ['brokers'])).toBeNull();                       // a list that moves holds no date
  });
  it('a chart scrolled on changes no alert, a setting changed does, also for a drawing on the line\'s pane', () => {
    const was = { anchor: '2026-06-02', top: 3 };
    expect(followedParams(was, staying({ anchor: '2026-09-01', top: 3 }, ['anchor']))).toBeNull();
    expect(followedParams(was, staying({ anchor: '2026-09-01', top: 5 }, ['anchor']))).toEqual({ anchor: '2026-06-02', top: 5 });
    expect(followedParams(was, staying({ anchor: '2026-09-01', top: 3 }, []))).toEqual({ anchor: '2026-09-01', top: 3 });   // a date chosen later
  });
});

/* EXEC UD1173 (the user 2027-01-02: "insti dan indi band alert dibangun juga"): the STD band Institutional vs Retail Net is drawn with, read as a Reference line of its own: the alert follows that band and never the Reference line chosen beside it */
describe('a Flow value against the STD band it is drawn with', () => {
  const base = { window: 20, lag: '1', ref: 'off' }, band = (n: number) => ({ ref: 'sd', ref_sd: 1, ref_sd_len: n }), NET = (output: string, params: Record<string, unknown>): Source => ({ kind: 'flow', metric: 'FL34', output, params });
  const title = (p: Record<string, unknown>) => `Institutional vs Retail Net (${p.window})`, s = NET('value_out', { ...base, ...band(120) });
  const a = { conditions: [withSrc(signalCondition({ source: s, way: 'starts' }), [{ source: s, iid: A1, bands: true }], LAY)], name: `${title(base)} Outside \u00b11 SD (120) Starts`, message: '' };
  const chart = (now: Record<string, unknown>, own: Record<string, unknown> | null) => new Map([[A1, live([['flow:FL34:value', now], ...(now.ref !== 'off' ? [['flow:FL34:value_above', now], ['flow:FL34:value_out', now]] as [string, Record<string, unknown>][] : []), ...(own ? [[`flow:FL34:value_out${OWN_BAND}`, { ...now, ...own }]] as [string, Record<string, unknown>][] : [])], title, now)]]);
  const got = (f: any) => f && (valueAt(f.conditions[0], 'test.signal.lhs') as any).params;
  it('says so beside the indicator it names, which a test against the Reference line does not', () => {
    expect((a.conditions[0] as any).src).toEqual([{ at: 'test.signal.lhs', iid: A1, layout_id: LAY, bands: true }]); expect(withSrc(signalCondition({ source: s, way: 'starts' }), [{ source: s, iid: A1 }], null).src).toEqual([{ at: 'test.signal.lhs', iid: A1 }]);
  });
  it('takes the band\'s new look-back and the indicator\'s other settings, its name with them', () => {
    const f = followed(a, chart({ ...base, window: 10 }, band(60)), LAY)!; expect(got(f)).toEqual({ ...base, window: 10, ...band(60) }); expect(f.name).toBe('Institutional vs Retail Net (10) Outside \u00b11 SD (60) Starts');
  });
  it('stays on its band when a Reference line is switched on, or the band is no longer drawn; the rest still follows', () => {
    const avg = { ref: 'avg', ref_avg: 20 }; expect(followed(a, chart({ ...base, ...avg }, band(120)), LAY)).toBeNull(); expect(followed(a, chart({ ...base, ...avg }, null), LAY)).toBeNull(); expect(got(followed(a, chart({ ...base, ...avg, window: 5 }, null), LAY))).toEqual({ ...base, window: 5, ...band(120) });
  });
});
