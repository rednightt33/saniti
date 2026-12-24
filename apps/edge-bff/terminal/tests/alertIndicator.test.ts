/* UD548 (the user 2026-12-24: "ideally kondisi awalnya adalah price"; "Seharusnya hanya VWAP rolling saja, karena kita add alertnya
   dari indikator VWAP rolling right?"; "tidak bisa kita buat default / atau ambil dari parameter yang VWAP rolling indicator yang
   user currently applied?"; "Go, bangun sesuai gambar"): an alert opened from an indicator, and one on a Flow line's Deviation
   bands: what it opens on, what it sends, its words, how it follows the bands. The dialog itself, in a browser:
   verification/terminal_api/alerts/from_indicator_check.mjs. */
import { describe, expect, it } from 'vitest';
import { bandsFit, bandsOff, channelPair, crossOff, crossesOneWay, followed, isPriceLevel, lineCondition, lineName, lineOps, openingOn, repeats, splitTitle, withSrc } from '../src/app/alertModel';
import type { Bands, BandTarget, LiveIndicator, Source } from '../src/app/alertModel';
import { bandTestOf, bandWords } from '../../shared/alert-words';
import REG from '../src/data/indRegistry.json';
import FLOW from '../src/data/flowRegistry.json';
import KINDS from '../../shared/alert-output-kinds.json';

const ind = (indicator: string, output: string, params = {}): Source => ({ kind: 'indicator', indicator, output, params });
const CLOSE: Source = { kind: 'price', field: 'close' }, LOW: Source = { kind: 'price', field: 'low' }, VOL: Source = { kind: 'price', field: 'volume' };
const FL17: Source = { kind: 'flow', metric: 'FL17', output: 'value', params: { window: 20 } }, A1 = '0123456789abcdef';
const band = (b: 'upper' | 'lower', sd = 2, bars = 20): BandTarget => ({ band: b, line: FL17, sd, bars });
const NAME = 'Buy VWAP · Rolling (Top 3 net buyers, Regular, 20D)', label = (s: Source) => s.kind === 'price' ? s.field : NAME;

describe('the condition an alert opens on from an indicator', () => {
  it('the price crossing a line on the price chart, the volume crossing its average; any other stays on its own output', () => {
    const opens: Record<string, string> = {};
    for (const r of REG as { id: string; unit: string }[]) for (const [output, kind] of Object.entries((KINDS.indicators as Record<string, Record<string, string>>)[r.id] ?? {})) {
      const o = openingOn({ source: ind(r.id, output), unit: r.unit, kind: kind as never }); if (o) (opens[`${o.field} ${o.op}`] ??= '', opens[`${o.field} ${o.op}`] += ` ${r.id}.${output}`);
    }
    // the ones the user was shown (I01-I05, I09-I12, I27, I42, I43, the volume averages), and the price levels of the EDGE signals
    for (const id of ['I01.sma', 'I02.ema', 'I03.wma', 'I04.hma', 'I05.kama', 'I09.supertrend', 'I11.upper', 'I12.sar', 'I27.upper', 'I42.vwma', 'I43.vwap']) expect(opens['close crosses'].split(' ')).toContain(id);
    expect(opens['close crosses_above'].trim()).toBe('I10.upper'); expect(opens['close crosses_below'].trim()).toBe('I10.lower');
    expect(opens['volume crosses'].trim()).toBe('I35.volume_sma I36.volume_ema');
    expect(Object.keys(opens).length).toBe(4);
    for (const r of (FLOW as { indicators: { id: string; unit: string; place: string }[] }).indicators.filter(x => x?.unit === 'price' && x.place === 'price'))
      expect(openingOn({ source: { kind: 'flow', metric: r.id, output: 'value', params: {} }, unit: r.unit, kind: 'value' })).toEqual({ field: 'close', op: 'crosses' });
  });
  it('not a direction code or a percent of an indicator in price units, a pane line, a signal', () => {
    expect([isPriceLevel(ind('I09', 'supertrend'), 'price'), isPriceLevel(ind('I09', 'direction'), 'price'), isPriceLevel(ind('I65', 'distance_pct'), 'price'), isPriceLevel(CLOSE, 'price'), isPriceLevel(VOL, 'raw_volume')]).toEqual([true, false, false, true, false]);
    expect(openingOn({ source: ind('I13', 'rsi'), unit: 'index_0_100', kind: 'value' })).toBeNull();
    expect(openingOn({ source: ind('I01', 'sma'), unit: 'price', kind: 'value', pid: '0123' })).toBeNull();
    expect(openingOn({ source: ind('I58', 'long'), unit: 'price', kind: 'event' })).toBeNull();
    expect(openingOn({ source: CLOSE, unit: 'price', kind: 'value' })).toBeNull();
  });
  it('Crossing either way is off against a line that holds the bar\'s own high or low, on either side', () => {
    const upper = ind('I10', 'upper'), basis = ind('I10', 'basis');
    expect([crossesOneWay(upper), crossesOneWay(ind('I10', 'lower')), crossesOneWay(basis), crossesOneWay(CLOSE)]).toEqual(['crosses_above', 'crosses_below', null, null]);
    expect(crossOff(CLOSE, upper)).toMatch(/Crossing Up or Crossing Down/); expect(crossOff(upper, CLOSE)).toMatch(/Crossing Up/);
    expect([crossOff(CLOSE, basis), crossOff(CLOSE, { value: 5 }), crossOff(CLOSE, band('upper')), crossOff(upper, basis)]).toEqual([null, null, null, null]);
  });
  it('a channel is filled with the upper and lower line of an indicator, not with a smoothing\'s', () => {
    const outs = (id: string, ...o: string[]) => o.map(k => ({ id: k, source: ind(id, k) }));
    expect(Object.values(channelPair(outs('I27', 'upper', 'basis', 'lower')) ?? {}).map(x => x.id)).toEqual(['upper', 'lower']);
    expect(Object.values(channelPair(outs('I43', 'vwap', 'upper1', 'lower1')) ?? {}).map(x => x.id)).toEqual(['upper1', 'lower1']);
    expect(channelPair(outs('I01', 'sma', 'smooth_ma', 'smooth_upper', 'smooth_lower'))).toBeNull();
    expect(channelPair([{ source: FL17 }])).toBeNull();
  });
  it('says why no distance can be measured from an indicator that is not a line on the price chart', () => {
    const why = 'OBV is not a line on the price chart to measure the price from.';
    expect(lineOps(CLOSE, 'price', why).filter(o => o.op.endsWith('_by')).map(o => o.off)).toEqual([why, why, why]);
  });
});

describe('a name in two lines', () => {
  it('its settings apart from the name, whole, whatever they hold', () => {
    expect(splitTitle(NAME)).toEqual({ name: 'Buy VWAP · Rolling', settings: 'Top 3 net buyers, Regular, 20D' });
    expect(splitTitle('EDGE Price Action BUY (30, High (wick))')).toEqual({ name: 'EDGE Price Action BUY', settings: '30, High (wick)' });
    expect(splitTitle('OBV')).toEqual({ name: 'OBV', settings: '' });
  });
  it('the output is not said again where it only repeats the name', () => {
    expect([repeats('Rolling', NAME), repeats('SMA', 'SMA (20, close)'), repeats('Upper', 'BB (20, 2)'), repeats('Daily Top-N', NAME)]).toEqual([true, true, false, false]);
  });
});

describe('a price against a Flow line\'s Deviation bands', () => {
  const lhs = (base = 'close', length = 20) => ({ kind: 'transform', fn: 'gap', of: FL17, args: { unit: 'sd', base, length } });
  it('is the price\'s distance from the line in its spreads, read back as the band', () => {
    const up = lineCondition({ source: CLOSE, op: 'crosses', target: band('upper') }), low = lineCondition({ source: LOW, op: 'lt', target: band('lower', 2.5, 60) });
    const ch = lineCondition({ source: CLOSE, op: 'outside', upper: band('upper'), lower: band('lower') });
    expect(up).toEqual({ kind: 'test', test: { kind: 'event', within: 1, signal: { lhs: lhs(), op: 'crosses', rhs: { value: 2 } } } });
    expect(low).toEqual({ kind: 'test', test: { kind: 'state', lhs: lhs('low', 60), op: 'lt', rhs: { value: -2.5 } } });
    expect(ch).toEqual({ kind: 'test', test: { kind: 'channel', of: lhs(), op: 'outside', upper: { value: 2 }, lower: { value: -2 } } });
    expect([up, low, ch].map(c => { const b = bandTestOf((c as { test: Record<string, unknown> }).test)!; return [b.base, b.op, b.side, b.sd, b.bars] })).toEqual([
      ['close', 'crosses', 'upper', 2, 20], ['low', 'lt', 'lower', 2.5, 60], ['close', 'outside', 'both', 2, 20]]);
  });
  it('is named as the band with its numbers', () => {
    expect(lineName({ source: CLOSE, op: 'crosses', target: band('upper') }, label)).toBe(`Close Crossing ${NAME} Upper band (2 std dev)`);
    expect(lineName({ source: LOW, op: 'lt', target: band('lower', 2.5, 60) }, label)).toBe(`Low Less Than ${NAME} Lower band (2.5 std dev over 60 bars)`);
    expect(lineName({ source: CLOSE, op: 'outside', upper: band('upper'), lower: band('lower') }, label)).toBe(`Close Outside Channel ${NAME} bands (2 std dev)`);
    expect(bandWords('both', 1, 20)).toBe('bands (1 std dev)');
  });
  it('fits an alert only over the sessions the worker measures (5 to 250), with why', () => {
    expect([2, 5, 20, 250, 251].map(bars => bandsFit({ sd: 2, bars }))).toEqual([false, true, true, true, false]);
    expect(bandsOff({ bars: 400 })).toBe('An alert measures the spread over 5 to 250 sessions; these bands use 400.');
  });
});

describe('an alert on the bands follows them', () => {
  const live = (bands: Bands | null, params = { window: 20 }): Map<string, LiveIndicator> => new Map([[A1, { outs: new Map([['flow:FL17:value', params]]), base: `Buy VWAP · Rolling (${params.window}D)`,
    titleOf: (p: Record<string, unknown>) => `Buy VWAP · Rolling (${p.window ?? params.window}D)`, bands }]]);
  const T = 'Buy VWAP · Rolling (20D)', say = (s: Source) => s.kind === 'price' ? s.field : T;
  const made = (choice: Parameters<typeof lineCondition>[0], bands: boolean) => { const name = lineName(choice, say);
    return { conditions: [withSrc(lineCondition(choice), [{ source: FL17, iid: A1, bands }], null)], name, message: `{{ticker}} ${name}` } };
  const to: Bands = { on: true, sd: 2.5, bars: 60 };
  it('its numbers and its default words, on every form: a band, a channel, a distance', () => {
    for (const [choice, word] of [
      [{ source: CLOSE, op: 'crosses', target: band('upper') }, `Close Crossing ${T} Upper band (2.5 std dev over 60 bars)`],
      [{ source: CLOSE, op: 'gt', target: band('lower') }, `Close Greater Than ${T} Lower band (2.5 std dev over 60 bars)`],
      [{ source: CLOSE, op: 'exits', upper: band('upper'), lower: band('lower') }, `Close Exiting Channel ${T} bands (2.5 std dev over 60 bars)`],
      [{ source: LOW, op: 'below_by', target: FL17, amount: 2, gapUnit: 'sd', gapN: 20 }, `Low Below By 2.5 std dev over 60 bars ${T}`],
      [{ source: CLOSE, op: 'either_by', target: FL17, amount: 2, gapUnit: 'sd', gapN: 20 }, `Close Above or Below By 2.5 std dev over 60 bars ${T}`]] as [Parameters<typeof lineCondition>[0], string][]) {
      const a = made(choice, true), f = followed(a, live(to), null)!;
      // the same condition the dialog makes on the new bands, the indicator still named, still on the bands
      const now = made('amount' in choice ? { ...choice, amount: 2.5, gapN: 60 } : Object.fromEntries(Object.entries(choice).map(([k, v]) => [k, v && typeof v === 'object' && 'band' in v ? { ...v, sd: 2.5, bars: 60 } : v])) as never, true);
      expect(f.conditions).toEqual(now.conditions); expect([f.name, f.message]).toEqual([word, `{{ticker}} ${word}`]); expect(now.name).toBe(word);
    }
  });
  it('with the indicator\'s own settings when both change', () => {
    const f = followed(made({ source: CLOSE, op: 'crosses', target: band('lower') }, true), live(to, { window: 50 }), null)!;
    expect(f.name).toBe('Close Crossing Buy VWAP · Rolling (50D) Lower band (2.5 std dev over 60 bars)');
    expect(JSON.stringify(f.conditions[0])).toContain('"window":50');
  });
  it('not the person\'s own number, bands switched off, past what an alert measures, or unchanged', () => {
    const own = { source: CLOSE, op: 'above_by', target: FL17, amount: 3, gapUnit: 'sd', gapN: 20 } as Parameters<typeof lineCondition>[0], on = { source: CLOSE, op: 'crosses', target: band('upper') } as Parameters<typeof lineCondition>[0];
    expect(followed(made(own, false), live(to), null)).toBeNull();
    for (const b of [{ ...to, on: false }, { ...to, bars: 400 }, { on: true, sd: 2, bars: 20 }, null]) expect(followed(made(on, true), live(b), null)).toBeNull();
  });
  it('says so on the line of a distance in Std dev only', () => {
    const src = (c: Parameters<typeof lineCondition>[0]) => (made(c, true).conditions[0] as { src?: unknown[] }).src;
    expect(src({ source: CLOSE, op: 'crosses', target: band('upper') })).toEqual([{ at: 'test.signal.lhs.of', iid: A1, bands: true }]);
    expect(src({ source: CLOSE, op: 'above_by', target: FL17, amount: 2, gapUnit: 'pct' })).toEqual([{ at: 'test.metric.of', iid: A1 }]);
    expect(src({ source: CLOSE, op: 'crosses', target: FL17 })).toEqual([{ at: 'test.signal.rhs', iid: A1 }]);
  });
});
