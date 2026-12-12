/* EXEC-UI-CONSISTENCY decision 7 (the user 2026-12-12: "7 OK"): the Backtest writes its figures as every EDGE page
   (shared/fmt.ts, design system rule 7), the Indonesian format ended. format.ts keeps only what the result's fractions
   add (pctf, pctfu) and the typed amount of a field (fmtMoney, read back by parseMoney). */
import { describe, expect, it } from 'vitest';
import { fmtMoney, parseMoney, pctf, pctfu } from '../src/format.ts';
import { num, rp } from '../../shared/fmt.ts';
import * as F from '../src/format.ts';

const M = '−';
describe('the Backtest figures in the shared format', () => {
  it('writes a fraction as a signed percent, en-US digits and the U+2212 minus', () => {
    expect(pctf(0.0123)).toBe('+1.2%');
    expect(pctf(-0.0456, 2)).toBe(`${M}4.56%`);
    expect(pctf(0)).toBe('0.0%');
    expect(pctf(12.345, 1)).toBe('+1234.5%');
    expect(pctf(null)).toBe('—');
    expect(pctfu(0.45)).toBe('45.0%');
    expect(pctfu(-0.1, 0)).toBe(`${M}10%`);
  });
  it('groups a typed amount with commas and reads it back', () => {
    expect(fmtMoney(100000000)).toBe('100,000,000');
    expect(parseMoney(fmtMoney(123456789))).toBe(123456789);
    expect(fmtMoney('x')).toBe('0');
  });
  it('takes rupiah and plain numbers from shared/fmt.ts (no copy kept here)', () => {
    expect(rp(4.57e9)).toBe('Rp 4.6B');
    expect(rp(-1e8)).toBe(`${M}Rp 100.0M`);
    expect(num(1236, 0)).toBe('1,236');
    for (const name of ['nf', 'pct', 'pctu', 'num', 'rp', 'cls', 'NUM_LOCALE']) expect(name in F, name).toBe(false);
  });
});
