/* The settings window's and the legend's words (ERRORS M1405, M1407, M1412, M1413, M1420): the shared readings behind them, on
   the whole registry, so an indicator added later is held to the same. What the page draws from them is measured by
   verification/terminal_api/terminal_look/look_check11.mjs. */
import { describe, expect, it } from 'vitest';
// @ts-expect-error: the Terminal's tsconfig has no Node types; vitest runs in Node
import { readFileSync } from 'node:fs';
import { abbreviationsOf, optionWords, paramLabel, shortNumber, valueWords } from '../../../shared/param-words';
import { boundPairs, maxOf, MULTIPLIER_MAX, NO_MAX, readField } from '../../src/data/fieldNote';
import { candlesNeeded, firstAt } from '../../src/data/historyNeed';
import { dayTick } from '../../src/data/chartTime';
import { F, DEFAULTS } from '../../src/calc/indicators';
import '../../src/lab/index';

/* the registry as it is in Git: the page tests run the public build, which leaves the lab entries out */
const rows = JSON.parse(readFileSync(new URL('../../src/data/indRegistry.json', import.meta.url), 'utf8')) as any[], abbr = abbreviationsOf(rows);
describe('the registry in words', () => {
  it('an abbreviation the registry uses is written in capitals in every label', () => {
    expect(paramLabel('Di Length', abbr)).toBe('DI Length'); expect(paramLabel('Adx Smoothing', abbr)).toBe('ADX Smoothing'); expect(paramLabel('Rsi Length', abbr)).toBe('RSI Length');
    for (const r of rows) for (const p of r.params) for (const w of paramLabel(p.label, abbr).match(/\b[A-Z][a-z]+\b/g) || []) expect(abbr.has(w.toUpperCase()), `${r.key} ${p.label}`).toBe(false);
  });
  it('an ordinary word keeps its letters: a signal in capitals ("ENTER LONG") is no abbreviation', () => {
    expect(paramLabel('Long Length', abbr)).toBe('Long Length'); expect(paramLabel('Short Length', abbr)).toBe('Short Length'); expect(paramLabel('KAMA Length', abbr)).toBe('KAMA Length');
  });
  it('a choice is no key and a round number is short, exactly', () => {
    expect(optionWords('rolling_sma', abbr)).toBe('rolling SMA'); expect(optionWords('same_time_of_day', abbr)).toBe('same time of day'); expect(optionWords('close', abbr)).toBe('close'); expect(optionWords('Volume Z-Score', abbr)).toBe('Volume Z-Score');
    for (const r of rows) for (const p of r.params) for (const o of p.opts || []) expect(optionWords(String(o), abbr)).not.toMatch(/_/);
    expect(shortNumber(1_000_000)).toBe('1M'); expect(shortNumber(100_000_000)).toBe('100M'); expect(shortNumber(1_250_000)).toBe('1.25M'); expect(shortNumber(1_234_567)).toBe('1,234,567');
    expect(valueWords(5000, abbr)).toBe(5000); expect(valueWords('', abbr)).toBe('');
  });
});
describe('a number field says why it did not take the number (M1412)', () => {
  const show = (v: number) => String(v), whole = { min:1, max:5000, whole:true };
  it.each([[20.5, 21, 'Rounded to 21: whole numbers only'], [2.4, 2, 'Rounded to 2: whole numbers only'], [21, 21, ''], [9000, 5000, 'Set to 5000: the allowed range is 1–5000'], [0, 1, 'Set to 1: the allowed range is 1–5000'], [0.4, 1, 'Set to 1: the allowed range is 1–5000']])('%s in a field of whole numbers', (typed, value, note) => {
    expect(readField(typed, 50, whole, show)).toEqual({ value, note });
  });
  it('an empty field keeps the value it had, never the default', () => { expect(readField(null, 50, whole, show)).toEqual({ value:50, note:'Kept 50: the field was empty' }) });
  it('a bound the value must be above is named once, and the value stays', () => {
    expect(readField(0, 250, { min:0, max:NO_MAX, minExclusive:true, whole:false }, show)).toEqual({ value:250, note:'Kept 250: enter a number above 0' });
    expect(readField(-3, 1, { min:0.5, max:NO_MAX, whole:false }, show).note).toBe('Set to 0.5: enter 0.5 or more');
  });
});
describe('bounds and multipliers, by the parameter names (M1412)', () => {
  it('two bounds of one indicator are a pair', () => {
    expect(boundPairs(['atr_length', 'upper_band', 'lower_band'])).toEqual([['lower_band', 'upper_band']]); expect(boundPairs(['ob_level', 'os_level', 'tf1'])).toEqual([['os_level', 'ob_level']]); expect(boundPairs(['upper_band', 'length'])).toEqual([]);
  });
  it('every default of the registry keeps the lower one below', () => {
    let pairs = 0; for (const r of rows) { const d = Object.fromEntries(r.params.map((p: any) => [p.k, p.def])); for (const [lo, hi] of boundPairs(Object.keys(d))) { pairs++; expect(d[lo], r.key).toBeLessThan(d[hi]) } } expect(pairs).toBeGreaterThan(1);
  });
  it('a multiplier without a bound gets one; a scale, a divisor and a bound of the registry stay', () => {
    expect(maxOf({ k:'factor', type:'number' })).toBe(MULTIPLIER_MAX); expect(maxOf({ k:'band_1_multiplier', type:'number' })).toBe(MULTIPLIER_MAX); expect(maxOf({ k:'bb_mult', type:'number', max:50 })).toBe(50);
    for (const k of ['volume_scale', 'display_multiplier', 'freq_divisor', 'initial_value']) expect(maxOf({ k, type:'number' }), k).toBeUndefined();
    for (const r of rows) for (const p of r.params) { const m = maxOf(p); if (m !== undefined && typeof p.def === 'number') expect(p.def, `${r.key} ${p.k}`).toBeLessThanOrEqual(m) }
  });
});
describe('the history an indicator needs is asked of its formula (M1407)', () => {
  const need = (key: string, p: any = {}) => { const r = rows.find(x => x.key === key), keys = r.outs.filter((o: any) => o.r !== 'state' && o.r !== 'marker').map((o: any) => o.k), q = { ...(DEFAULTS as any)[key], ...p }; return candlesNeeded(key, q, keys, b => (F as any)[key](b, q)) };
  it('the first value of a simple average is its length', () => { expect(need('sma')).toBe(20); expect(need('sma', { length:50 })).toBe(50); expect(need('rsi', { length:5000 })).toBe(5001) });
  it('every indicator has a first value on the made-up history, and as many candles really give it', () => {
    for (const r of rows.filter(x => (F as any)[x.key] && !x.needs))     /* `needs`: figures beside the candles, a note of its own (lab/deriv) */ { const keys = r.outs.filter((o: any) => o.r !== 'state' && o.r !== 'marker').map((o: any) => o.k); if (!keys.length) continue; expect(need(r.key), r.key).toBeGreaterThan(0) }
  });
  it('no value at all is -1', () => { expect(firstAt({ a:[null, null, 3], b:[null, 2] }, ['a', 'b'])).toBe(1); expect(firstAt({ a:[null] }, ['a', 'x'])).toBe(-1) });
});
it("a day's label on the time axis names its month; years, months and hours keep the library's words (M1411)", () => {
  expect(dayTick('2026-04-02', 2)).toBe('2 Apr'); expect(dayTick(Date.UTC(2026, 5, 4, 9) / 1000, 2)).toBe('4 Jun'); expect(dayTick({ year:2026, month:6, day:4 }, 2)).toBe('4 Jun');
  for (const t of [0, 1, 3, 4]) expect(dayTick('2026-04-02', t)).toBeNull();
});
