/* EXEC-REFINE-23DEC D25 (UD528 A: "sebaran jarak close ke garis"; the user's 2 standard deviations over 20 sessions): the
   deviation bands of a Flow line that is a price (calc/deviation.ts), and which Flow indicators offer them. */
import { describe, expect, it } from 'vitest';
import { deviationBands, spreadBefore } from '../../src/calc/deviation';
import FLOW from '../../src/data/flowRegistry.json';
import { BAND_INPUTS, isPriceLine } from '../../src/app/flowIndicators';

const close = [10, 12, 11, 15, 14, 18, 17, 20], line = [9, 10, 11, 12, 13, 14, 15, 16];
describe('the spread before a session', () => {
  it('is the root mean square of close minus line over the sessions before it, today left out', () => {
    expect(spreadBefore(close, line, 4, 3)).toBeCloseTo(Math.sqrt((2 ** 2 + 0 + 3 ** 2) / 3), 12);
    const later = close.slice(); later[4] = 999; expect(spreadBefore(later, line, 4, 3)).toBe(spreadBefore(close, line, 4, 3));
  });
  it('needs two sessions with both values, and a spread of 0 is no band', () => {
    expect(spreadBefore(close, line, 1, 3)).toBeNull();
    expect(spreadBefore(line, line, 4, 3)).toBeNull();
    expect(spreadBefore([null, 12, 11, 15] as any, [9, null, 11, 12] as any, 3, 3)).toBeNull();
  });
});
describe('the bands', () => {
  it('stand k spreads above and below the line', () => {
    const b = deviationBands(line, close, 3, 2), s = spreadBefore(close, line, 5, 3)!;
    expect(b.upper[5]).toBeCloseTo(14 + 2 * s, 12); expect(b.lower[5]).toBeCloseTo(14 - 2 * s, 12); expect(b.upper[0]).toBeNull();
  });
  it('read nothing from today or later (cut at any session, the same values)', () => {
    const full = deviationBands(line, close, 3, 2);
    for (let t = 1; t <= close.length; t++) expect(deviationBands(line.slice(0, t), close.slice(0, t), 3, 2).upper).toEqual(full.upper.slice(0, t));
  });
});
describe('which Flow indicators have them', () => {
  const L = ((FLOW as any).indicators || FLOW) as any[];
  it('the six lines that are a price', () => { expect(L.filter(isPriceLine).map(r => r.id).sort()).toEqual(['FL17', 'FL18', 'FL19', 'FL42', 'FL43', 'FL44']) });
  it('off at the start, 20 sessions and 2 standard deviations', () => {
    expect(BAND_INPUTS.map(x => [x.key, x.def])).toEqual([['bands', false], ['band_length', 20], ['band_sd', 2]]);
  });
});
