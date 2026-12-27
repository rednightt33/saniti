/* UD664: EDGE Volatile's Market temperature (app/heat.ts): which candle shows which session, the words, and that the public
   build's entry holds the display and nothing of the original (shared/release-filter.mjs servedFace) */
import { describe, expect, it } from 'vitest';
import * as Heat from '../../src/app/heat';
import IND from '../../src/data/indRegistry.json';
import { servedFace, withoutServed } from '../../../shared/release-filter.mjs';
// @ts-ignore node types are not part of the app's compile
import { readFileSync } from 'node:fs';

const M = { through:'2026-12-23', d:['2026-12-18', '2026-12-21', '2026-12-22', '2026-12-23'], up:[1, 2, null, .71], dn:[0, 3, null, 1.43] };
const S = { ticker:'BBRI', through:'2026-12-23', from:'2026-12-21', d:['2026-12-21', '2026-12-23'], v:[3, -5] };

describe('the bars on the candles', () => {
  it('a candle shows its own session, a weekly one its last; a day not measured is empty, never 0', () => {
    expect(Heat.marketValues(M, ['2026-12-18', '2026-12-22', '2026-12-23', '2026-12-28'])).toEqual({ up:[1, null, .71, null], dn:[0, null, 1.43, null] });
    expect(Heat.marketValues(null, ['2026-12-23'])).toEqual({ up:[null], dn:[null] });
  });
  it('a session inside the usual range is 0 and Normal; before the first and after the last there is nothing', () => {
    const { lv, ink } = Heat.stockValues(S, ['2026-12-18', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-28']);
    expect(lv).toEqual([null, 3, 0, -5, null]); expect(ink).toEqual([null, 2, Heat.GREY, 9, null]);
    const pal = Heat.outsOf({ show:Heat.STOCK })[0].palette;
    expect(pal[ink[1]!]).toBe('#33b89b'); expect(pal[ink[3]!]).toBe('#a81c2c');
  });
  it('says it in words', () => {
    expect([3, -5, 0].map(Heat.levelWords)).toEqual(['Oversold 3', 'Overbought 5', 'Normal']);
    expect([.71, -1.43, 41.02, 0].map(Heat.shareWords)).toEqual(['0.7%', '1.4%', '41%', '0.0%']); expect([0, -40, 2.5].map(Heat.shareAxis)).toEqual(['0%', '40%', '2.5%']);
  });
  it('the zero stands in the middle', () => {
    expect(Heat.rangeOf({}, -7, 41)).toEqual({ minValue:-41, maxValue:41 }); expect(Heat.rangeOf({ show:Heat.STOCK }, 0, 2)).toEqual({ minValue:-5, maxValue:5 });
  });
});

describe('the public build', () => {
  const e = (IND as any[]).find(r => r.id === 'I54');
  it('holds the display alone', () => {
    expect(e.served).toBe(true); expect(e.params.map((p: any) => p.k)).toEqual(['show']); expect(e.outs.map((o: any) => o.k)).toEqual(['up', 'dn']);
    expect(JSON.stringify(e)).not.toMatch(/moving average|standar deviasi|desil|decile|lookback|ma_length|z_multiplier|upper_z|distance/i);
  });
  it('an entry without a served display passes as it is', () => { const x = { id:'I01', params:[1] }; expect(servedFace(x)).toBe(x) });
  it('leaves the formula out, and only it', () => {
    const code: string = readFileSync(new URL('../../src/calc/indicators.ts', import.meta.url), 'utf8'), out = withoutServed(code);
    expect(code).toMatch(/F\.alpha_volatile = /); expect(out).not.toMatch(/alpha_volatile|AV_OUTS/); expect(out).toMatch(/F\.inside_bar = /);
    expect(code.match(/^F\.\w+ = /gm)!.length - out.match(/^F\.\w+ = /gm)!.length).toBe(1);
    expect(() => withoutServed('/*@served x */ a')).toThrow(/no end mark/);
  });
});
