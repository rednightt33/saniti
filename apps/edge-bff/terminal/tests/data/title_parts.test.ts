/* ERRORS M1410: a legend title in the parts a narrow row gives up in turn (src/data/titleParts.ts). */
// @ts-expect-error: the Terminal's tsconfig has no Node types; vitest runs in Node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { titleParts } from '../../src/data/titleParts';
const FLOW = JSON.parse(readFileSync(new URL('../../src/data/flowRegistry.json', import.meta.url), 'utf8')).indicators as any[];
describe('a title in its parts', () => {
  it('family, own word, settings', () => {
    expect(titleParts('Trade Flow · Net Ratio (5D)')).toEqual(['Trade Flow', ' · Net Ratio', ' (5D)']);
    expect(titleParts('Buy VWAP · Rolling · Distance % (Top 3 net buyers, Regular, 20D)')).toEqual(['Buy VWAP · Rolling', ' · Distance %', ' (Top 3 net buyers, Regular, 20D)']);
    expect(titleParts('RSI (14, close)')).toEqual(['', 'RSI', ' (14, close)']); expect(titleParts('OBV')).toEqual(['', 'OBV', '']);
  });
  it('a " · " among the settings belongs to them', () => expect(titleParts('Flow Ratio (Gross buy · Top 3 net buyers ÷ Gross buy · all)')).toEqual(['', 'Flow Ratio', ' (Gross buy · Top 3 net buyers ÷ Gross buy · all)']));
  it('the parts are the title to the letter, and two indicators of one family differ in their own word', () => {
    const by = new Map<string, string[]>();
    for (const r of FLOW) { const p = titleParts(r.name); expect(p.join('')).toBe(r.name); if (p[0]) by.set(p[0], [...(by.get(p[0]) || []), p[1]]) }
    for (const [fam, own] of by) expect(new Set(own).size, fam).toBe(own.length);
  });
});
