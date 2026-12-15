// EDGE Design Spec v1.2 section 6 "Format angka" (user 2026-11-01): one set of number rules for every place an indicator
// appears (legend, pane axis, card).
import { describe, expect, it } from 'vitest';
import { change, idr, indicator, num, pctLevel, price, ratio, smart, titled } from '../../src/data/specFormat';

describe('Design Spec v1.2 numbers', () => {
  it('en-US separators and the minus sign U+2212', () => {
    expect(num(-1234.5, 1)).toBe('−1,234.5');
    expect(price(9875)).toBe('9,875');
  });
  it('change: sign and 2 decimals', () => {
    expect(change(1.234)).toBe('+1.23%');
    expect(change(-0.4)).toBe('−0.40%');
    expect(change(0)).toBe('0.00%');
  });
  /* EXEC-TERMINAL-REFINE R10 (UD280, the user 2026-12-15: "Ok" to A, "Rp 200M, Rp 13.3B, Rp 8T"): one rupiah short form,
     T / B / M / K with at most 1 decimal (spec v1.2's "never M" replaced); the Flow Timeline's rupiah() is the same */
  it('transaction value in the short form: T, B, M or K, at most 1 decimal', () => {
    expect(idr(96.3e9)).toBe('Rp 96.3B');
    expect(idr(13.3e9)).toBe('Rp 13.3B');
    expect(idr(7.71e12)).toBe('Rp 7.7T');
    expect(idr(8e12)).toBe('Rp 8T');
    expect(idr(1217e12)).toBe('Rp 1,217T');
    expect(idr(-4.41e12)).toBe('−Rp 4.4T');
    expect(idr(200e6)).toBe('Rp 200M');
    expect(idr(87_500_000)).toBe('Rp 87.5M');
    expect(idr(5_400_000)).toBe('Rp 5.4M');            // FL02's Rp 5,400,000 per transaction (the axis it widened)
    expect(idr(999_960_000)).toBe('Rp 1B');            // the unit after rounding, never "Rp 1,000M"
    expect(idr(540_000)).toBe('Rp 540K');
    expect(idr(950)).toBe('Rp 950');
    expect(idr(0)).toBe('Rp 0');
    expect(idr(-0.01)).toBe('Rp 0');                   // a value that rounds to 0 takes no minus
    expect(idr(null)).toBe('–');
  });
  it('no rupiah value is written longer than its short form (the right axis kept to its width, R10)', () => {
    for (let e = 0; e <= 15; e++) for (const m of [1, 2.5, 5.4321, 9.99]) {
      const t = idr(m * 10 ** e); expect(t.length, t).toBeLessThanOrEqual('Rp 999.9K'.length + 1);
    }
  });
  it('ratio with ×, indicator with 1 decimal, a small value with three significant digits', () => {
    expect(ratio(15.2)).toBe('15.20×');
    expect(indicator(48.21)).toBe('48.2');
    expect(indicator(0.00042)).toBe('0.00042');
    expect(pctLevel(-5.62)).toBe('−5.6%');
    expect(smart(-0.0123, 1)).toBe('−0.0123');
  });
  it('parameters in parentheses: RSI (14)', () => {
    expect(titled('RSI', [14, 'close'])).toBe('RSI (14, close)');
    expect(titled('OBV', [])).toBe('OBV');
    expect(titled('Top Brokers · %', ['Top 3', '10D'])).toBe('Top Brokers · % (Top 3, 10D)');
  });
});
