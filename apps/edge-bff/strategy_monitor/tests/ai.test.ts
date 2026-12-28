/* The AI Trader tab's own arithmetic (src/ai.ts). Every other figure is the engine's. */
import { describe, expect, it } from 'vitest';
import { away, curve, drop, isSession, nearStep, nice, px, spark } from '../src/ai.ts';
import type { AiState } from '../src/ai-types.ts';
import SAID from './look/ai_state.json';
const S = SAID as unknown as AiState, T = S.traders[0];

describe('the curve', () => {
  it('ends at the value now, and begins at the last point before the period', () => {
    const all = curve(T, 50000, S.now, 0), day = curve(T, 50000, S.now, 86400); expect(all.own.at(-1)).toBe(T.value); expect(all.own.length).toBe(T.points.filter(p => p[0] < S.now).length + 1);
    expect(day.t[0]).toBeLessThanOrEqual(S.now - 86400); expect(day.t[1]).toBeGreaterThan(S.now - 86400);
  });
  it('holding BTC begins with the same money', () => { const c = curve(T, T.points[0][2]! * 1.1, S.now, 0); expect(c.btc[0]).toBeCloseTo(T.limits.start_balance, 6); expect(c.btc.at(-1)).toBeCloseTo(T.limits.start_balance * 1.1, 6) });
  it('an account of this minute, and a price of BTC that is not there', () => { const c = curve({ ...T, points: [] }, null, S.now, 86400); expect(c.own).toEqual([T.value]); expect(c.btc).toEqual([null]) });
});
describe('words and figures', () => {
  it('the deepest fall from a high', () => { expect(drop([100, 120, 90, 130, 117])).toBeCloseTo(-25, 9); expect(drop([1, 2, 3])).toBe(0) });
  it('a price as its size needs it', () => expect([48512.374, 69.8123, .003243, .00000379, 0, null].map(px)).toEqual(['48,512.37', '69.812', '0.003243', '0.000003790', '0.000', '—']));
  it('how far a condition is', () => { expect(away(98, 100)).toBeCloseTo(2, 9); expect(away(null, 100)).toBeNull(); expect(away(5, 0)).toBeNull() });
  it('the small line fills its box, and a flat or a missing day breaks nothing', () => { expect(spark([1, 3, 2])).toBe('0.0,24.0 32.0,2.0 64.0,13.0'); expect(spark([5, 5])).toBe('0.0,13.0 64.0,13.0'); expect(spark([5])).toBe('') });
  it('nearness in the steps of the Setups', () => expect([[true, null], [false, .5], [false, 1.5], [false, 4], [false, 8], [false, 30], [false, null]].map(([met, far]) => nearStep({ met: met as boolean }, far as number | null))).toEqual(['h5', 'h4', 'h3', 'h2', 'h1', 'h0', 'h0']));
  it('names, and only the AI\'s own sessions are linked', () => { expect(nice('claude-1')).toBe('Claude 1'); expect([isSession('https://claude.ai/code/session_1'), isSession('http://claude.ai/x'), isSession('https://claude.ai.evil.com/x'), isSession('javascript:alert(1)'), isSession(null)]).toEqual([true, false, false, false, false]) });
});
