// EXEC-TERMINAL-LOOK 2 (user 2026-11-06, "1A"): the price axis's decimals come from the instrument's own prices
import { describe, expect, it } from 'vitest';
import { barDecimals, priceDecimals, priceText } from '../../src/data/priceFormat';

describe('price decimals derived from the data', () => {
  it('whole Rupiah shares need none; an index two; a yield three', () => {
    expect(priceDecimals([1320, 1325, 2660])).toBe(0);
    expect(priceDecimals([7123.45, 7100.1, 7088])).toBe(2);
    expect(priceDecimals([4.108, 4.05])).toBe(3);
  });
  it('floating-point noise does not add decimals; non-finite values are skipped', () => {
    expect(priceDecimals([0.1 + 0.2, 7123.45 * 1])).toBe(2);
    expect(priceDecimals([NaN, Infinity, 50])).toBe(0);
  });
  it('a price of 1 and more with more decimals than the cap keeps the cap', () => {
    expect(priceDecimals([10 / 3], 4)).toBe(4);
    expect(priceDecimals([2.3456, 2.35], 2)).toBe(2);
  });
  /* ERRORS M1097: the cap is for prices of 1 and more; below 1 the price's own decimals, at most 6 significant digits */
  it('a price below 1 takes the decimals it is written with, whatever the cap of a share', () => {
    expect(priceDecimals([0.00000412, 0.00000398], 2)).toBe(8);        // a coin at 0.000004 wrote 0.00
    expect(priceDecimals([0.12345, 0.1201], 2)).toBe(5);
    expect(priceDecimals([0.5, 1320], 2)).toBe(1);
    expect(priceText(0.00000412, priceDecimals([0.00000412], 2))).toBe('0.00000412');
  });
  it('a price below 0.000001 is not "written exactly" by 0', () => {
    expect(priceDecimals([4.1e-7, 3.9e-7], 2)).toBe(8);                // read 0 decimals: the rounding test saw 0
    expect(priceDecimals([1.25e-10], 2)).toBe(12);
    expect(priceDecimals([0, 50], 2)).toBe(0);                         // a price of 0 itself needs none
  });
  it('below 1 the most is six significant digits', () => {
    expect(priceDecimals([1 / 3], 4)).toBe(6);
    expect(priceDecimals([0.000001234567891], 2)).toBe(11);
    expect(barDecimals([{ open:0.00000412, high:0.0000042, low:0.0000041, close:0.00000415 }], 2)).toBe(8);
  });
  it('an index feed with three decimals is capped at two for a share or an index (reviewer 2: IHSG 4,904.287)', () => {
    expect(barDecimals([{ open:4904.287, high:4910.5, low:4890.114, close:4904.287 }], 2)).toBe(2);
    expect(priceText(4904.287, 2)).toBe('4,904.29');
  });
  it('reads every price of the bars', () => {
    expect(barDecimals([{ open:1320, high:1330, low:1310, close:1325 }])).toBe(0);
    expect(barDecimals([{ open:7000, high:7010.5, low:6990, close:7005 }])).toBe(1);
  });
});

describe('price text', () => {
  it('thousands separators, exact decimals, minus sign kept', () => {
    expect(priceText(1320, 0)).toBe('1,320');
    expect(priceText(7123.4, 2)).toBe('7,123.40');
    expect(priceText(4.1, 3)).toBe('4.100');
    expect(priceText(-1500, 0)).toBe('-1,500');
    expect(priceText(NaN, 0)).toBe('');
  });
});

/* ERRORS M682 (UD236, the user 2026-12-14: "2A"): the decimals follow the instrument's recent prices */
import { recentDecimals } from '../../src/data/priceFormat';
const day = (d: string, o: number, c = o) => ({ time:d, open:o, high:Math.max(o, c), low:Math.min(o, c), close:c });
describe('decimals from the recent prices (ERRORS M682)', () => {
  const adjusted = [day('2021-01-04', 4048.7317, 4204.82738), day('2021-09-07', 3795.07622)];
  const lastYear = Array.from({ length:260 }, (_, i) => day(new Date(Date.UTC(2025, 11, 1) + i * 86400000 * 1.4).toISOString().slice(0, 10), 2800 + 10 * (i % 30)));
  it('adjusted prices with decimals years ago do not lift a whole-Rupiah share (BBRI "2,800.00")', () => {
    expect(barDecimals([...adjusted, ...lastYear], 2)).toBe(2);           // the whole history: the defect
    expect(recentDecimals([...adjusted, ...lastYear], 2)).toBe(0);
  });
  it('an index keeps two, its recent prices carry them', () => {
    expect(recentDecimals(lastYear.map((b, i) => day(b.time, 5000 + i + 0.37)), 2)).toBe(2);
  });
  it('the same on weekly, monthly and intraday bars (time in seconds)', () => {
    const months = Array.from({ length:72 }, (_, i) => day(new Date(Date.UTC(2021, i, 1)).toISOString().slice(0, 10), i < 9 ? 4048.7317 : 3000 + i * 10));
    expect(recentDecimals(months, 2)).toBe(0);
    const t0 = Date.UTC(2026, 11, 14, 2) / 1000, bars = Array.from({ length:300 }, (_, i) => ({ time:t0 + i * 300, open:2800, high:2810, low:2790, close:2800 }));
    expect(recentDecimals(bars, 2)).toBe(0);
  });
  it('a short series reads all of its bars, and never fewer than the last 20', () => {
    expect(recentDecimals([day('2026-12-10', 101.5), day('2026-12-11', 102)], 2)).toBe(1);
    const sparse = [day('2019-01-02', 7123.45), ...Array.from({ length:5 }, (_, i) => day(`2026-12-0${i + 1}`, 7100))];
    expect(recentDecimals(sparse, 2)).toBe(2);                            // fewer than 20 bars in the year: the last 20 count
    expect(recentDecimals([], 2)).toBe(0);
  });
  it('bars without a time read the last 20', () => {
    expect(recentDecimals([{ open:1.25, close:1.25, high:1.25, low:1.25 }, ...Array.from({ length:20 }, () => ({ open:7, high:7, low:7, close:7 }))], 2)).toBe(0);
  });
});

/* UD246 / UD249 1A (the user 2026-12-14): the legend line's candle change against the candle before it */
import { changeText } from '../../src/data/priceFormat';
describe('the candle change of the legend line', () => {
  it('signed, in the instrument\'s decimals, with the percent to two', () => {
    expect(changeText(2820, 2835, 0)).toEqual({ text:'+15 (+0.53%)', tone:'up' });
    expect(changeText(2835, 2820, 0)).toEqual({ text:'−15 (−0.53%)', tone:'down' });
    expect(changeText(5194.49, 5170.501, 2)).toEqual({ text:'−23.99 (−0.46%)', tone:'down' });
    expect(changeText(1200, 1200, 0)).toEqual({ text:'0 (0.00%)', tone:'flat' });
    expect(changeText(12000, 13250, 0)?.text).toBe('+1,250 (+10.42%)');
  });
  it('none without both closes', () => {
    expect(changeText(undefined, 10, 0)).toBeNull(); expect(changeText(0, 10, 0)).toBeNull(); expect(changeText(10, NaN, 0)).toBeNull();
  });
});
