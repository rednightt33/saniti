/* Check 3 of EXEC-SECTOR-ANALYSIS V11-V13 (2026-11-28, ERRORS M580): the words and labels behind SB-1 and SB-3. The
   pixels (heads whole, the Advancers bar's counts, the retry of a failed stock file): tests/look/check3.mjs. */
import { describe, expect, it } from 'vitest';
import * as M from '../src/model.ts';
import { W } from '../src/words.ts';

const NB = ' ';

describe('SB-1: a narrow column head says its range short, each date whole', () => {
  it('a range inside one year keeps its dates without a year', () => {
    expect(M.rangeShort('2026-09-30', '2026-11-26')).toBe(`30${NB}Sep – 26${NB}Nov`);
    expect(M.rangeShort('2026-09-30', '2026-11-26')).toBe(M.rangeLabel('2026-09-30', '2026-11-26'));
  });
  it('a range across a year end writes each year as \'25, never cut inside a number', () => {
    expect(M.rangeLabel('2025-11-28', '2026-11-26')).toBe(`28${NB}Nov${NB}2025 – 26${NB}Nov${NB}2026`);
    expect(M.rangeShort('2025-11-28', '2026-11-26')).toBe(`28${NB}Nov${NB}'25 – 26${NB}Nov${NB}'26`);
  });
  it('a range of another year than the page\'s date carries its year too', () => {
    expect(M.rangeShort('2025-10-01', '2025-11-26', '2026-11-26')).toBe(`1${NB}Oct${NB}'25 – 26${NB}Nov${NB}'25`);
  });
  it('a sign ("Δ") is never alone on a head\'s line', () => {
    expect(W.brT.dl.startsWith(`Δ${NB}`)).toBe(true);
    expect(W.brT.dx(200, '1M').startsWith(`Δ${NB}`)).toBe(true);
  });
});

describe('SB-3: the cell tip agrees with its count', () => {
  it('one stock "has no return and is not counted"; more "have" and "are"', () => {
    expect(W.brT.cellTip(40, 120, 33.3, 121, '1M')).toContain('1 of the 121 stocks has no 1M return and is not counted');
    expect(W.brT.cellTip(40, 118, 33.9, 121, '1M')).toContain('3 of the 121 stocks have no 1M return and are not counted');
  });
});
