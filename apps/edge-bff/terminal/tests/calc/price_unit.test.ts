/* ERRORS M1130 (EXEC-CRYPTO-PAGES T0, the user 2026-12-24): what an indicator says about an instrument does not depend
   on the unit its price is quoted in. The same market quoted in a unit 2^k times larger has prices 2^k times smaller and
   volumes 2^k times larger (a coin at 0.000004 against the same coin sold by the million); every output must then be
   the same number (an oscillator, a flag), or the same number in the new unit (a price level, a volume). Powers of two
   only move a float's exponent, so "the same" is to the bit here, with no tolerance.

   The test reads the registry, so an indicator added later is covered without a change here: one that compares a price,
   or a difference of prices, with a fixed small number fails it, as Bollinger's bands did (flat on 172 of 1,287 daily
   candles of a coin at 0.000004) while TA-Lib's and Pine's fixed tolerances were used at every price.
   Prices of 1 and more keep those fixed tolerances (unitOf = 1), so every IDX value stays what it was. */
import { describe, expect, it } from 'vitest';
import '../../src/lab/index';
import { F, unitOf } from '../../src/calc/indicators';
import { loadFixtures, loadRegistry } from './fixtures.mjs';

type Row = { id: string; key: string; params: { k: string; def: unknown }[] };
/* the registry as its file holds it, the lab items included: imported, the page's public build filters them out
   (vite.config.ts releaseFilter), and the workers run every one of them */
const REG = loadRegistry() as Row[];
/* I67 reads the bars of other timeframes through its own loader (calc/mtf.ts), not the bars given here; its SMI is the
   one of smiOfBars, which I64 runs below */
const NOT_HERE: Record<string, string> = { alpha_smi_mtf: 'reads other timeframes through calc/mtf.ts; its SMI formula runs in I64' };
const fixtures: any[] = loadFixtures();
const STEP = 40;
const quoted = (d: any, k: number) => { const p = 2 ** -k, v = 2 ** k, m = (x: number[], f: number) => x.map(y => y === null || y === undefined ? y : y * f);
  return { T: d.T, O: m(d.O, p), H: m(d.H, p), L: m(d.L, p), C: m(d.C, p), V: m(d.V, v) } };
/** the power d of the price in an output: b[i] = a[i] x 2^(-d x step) on every bar (0: the same number, 1: a price, -1: a
    volume), or null when no power fits */
function power(a: any[], b: any[], step: number): number | null {
  search: for (const d of [0, -1, 1, -2, 2, -3, 3, -4, 4]) {
    const f = 2 ** (-d * step);
    for (let i = 0; i < a.length; i++) { const x = a[i], y = b[i];
      if (typeof x !== 'number' || typeof y !== 'number') { if (x !== y) continue search; continue }
      if (x * f !== y) continue search }
    return d;
  }
  return null;
}

describe('the price unit (ERRORS M1130)', () => {
  it('is 1 from a price of 1 upward and the price itself below', () => {
    expect([unitOf(1), unitOf(4380), unitOf(-7), unitOf(0.25), unitOf(-0.25), unitOf(0), unitOf(NaN)]).toEqual([1, 1, 1, 0.25, 0.25, 1, 1]);
  });
  /* A series that touches zero (a yield, a spread, a macro figure) has bars whose price is exactly 0, and a tolerance
     that follows the price would be 0 there: the tests that keep a division from a zero denominator then let 0 / 0
     through, and RSI, ADX, PPO, BOP, NATR and others lost their value on a series standing at 0 (found 2026-12-25,
     before any deploy; verification/asset_door/price_unit/ holds the run against the formulas of before). So whatever
     the price, every tolerance the formulas take from it is a positive number: the unit itself (times 1e-10, 1e-12 and
     1e-14) and its square (times 1e-14, a variance). */
  it('gives a tolerance above 0 for every price, 0 and the smallest floats included', () => {
    const prices = [0, -0, 5e-324, -5e-324, 2.3e-308, 1e-200, -1e-200, 2 ** -256, 2 ** -257, 1e-60, 4e-6, 0.999, 1, 1e300, Infinity, -Infinity, NaN];
    for (const p of prices) {
      const u = unitOf(p);
      expect(u > 0 && u <= 1, `unit of ${p}`).toBe(true);
      for (const t of [1e-10 * u, 1e-12 * u, 1e-14 * u, 1e-14 * u * u]) expect(t > 0, `tolerance of ${p}`).toBe(true);
    }
    expect([unitOf(2 ** -256), unitOf(2 ** -257), unitOf(1e-60), unitOf(5e-324)]).toEqual([2 ** -256, 1, 1e-60, 1]);
  });
  it('every registry indicator answers the same in another price unit', () => {
    const bad: string[] = [];
    let outputs = 0;
    for (const d of fixtures) {
      if (!d.V || d.V.some((v: unknown) => typeof v !== 'number')) continue;         // an index has no volume to quote
      /* the first unit puts the highest price just below 1 (the tolerances at their largest, as for a price of 1), the
         second 2^40 times further (a price near 1e-13): a fixed tolerance left in a formula shows in the second only */
      const near = Math.ceil(Math.log2(Math.max(...d.H))) + 1, A = quoted(d, near), B = quoted(d, near + STEP);
      for (const r of REG) {
        if (NOT_HERE[r.key]) continue;
        const p = Object.fromEntries(r.params.map(q => [q.k, q.def]));
        const a = F[r.key](A as never, p) as Record<string, unknown>, b = F[r.key](B as never, p) as Record<string, unknown>;
        for (const k of Object.keys(a)) {
          if (!Array.isArray(a[k]) || k === '_breaks') continue;
          outputs++;
          if (power(a[k] as any[], b[k] as any[], STEP) === null) bad.push(`${d.ticker} ${r.id} ${r.key}.${k}`);
        }
      }
    }
    expect(outputs).toBeGreaterThan(900);
    expect(bad).toEqual([]);
  }, 300000);
});
