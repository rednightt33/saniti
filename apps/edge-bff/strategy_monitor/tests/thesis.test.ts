import { describe, expect, it } from 'vitest';
import { outs, thesisHtml, type Levels } from '../src/thesis.ts';
import type { StatsAnswer, ThesisAnswer } from '../src/types.ts';

const T: ThesisAnswer = { why: 'A <b>fall</b> ends.', fails: 'It goes on.', steps: ['One.', 'Two.'], needs: ['Three.'], outs: { timeframe: '1h', stop_atr: 2.5, target_atr: 3, hours: 48 } };
const open: Levels = { open: true, entry: 100, entry_t: 1767225600, stop: 97.5, target: 103, until: 1767398400 }, A: StatsAnswer = { since: 1, source: 'EDGE', paper_from: 50, past: [[1, 2, 3, 'target'], [3, 4, -2, 'stop'], [5, 6, -4, 'stop']], paper: [[60, 70, 1, 'time']] };
const text = (h: string) => h.replace(/<svg.*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '), price = (v: number) => v.toFixed(2);

describe('the thesis of a strategy', () => {
  it('says the ways out of the rule itself, for a long and for a short', () => {
    expect(outs(T.outs, true).map(x => x.when)).toEqual(['Price rises 3 times its usual hourly move.', 'Price falls 2.5 times its usual hourly move.', '48 hours have passed, whatever the price is.']);
    expect(outs({ timeframe: '15m', stop_atr: 3, target_atr: 12, hours: 120 }, false).map(x => x.when)).toEqual(['Price falls 12 times its usual 15-minute move.', 'Price rises 3 times its usual 15-minute move.', '5 days have passed, whatever the price is.']);
  });
  it('shows the levels of the trade that is open, and how often each way out came', () => {
    const t = text(thesisHtml(T, true, open, A, price));
    expect(t).toContain('Bought at 100.00 on'); expect(t).toMatch(/Take profit .*103\.00 \+3\.0% 25% \+3\.0% on average/); expect(t).toMatch(/Stop loss .*97\.50 −2\.5% 50% −3\.0% on average/); expect(t).toMatch(/Time limit .*25% \+1\.0% on average/); expect(t).toContain('of the 4 trades so far');
  });
  it('shows where they would be now while none is open, of a short on the other side', () => {
    const t = text(thesisHtml(T, false, { open: false, entry: 100, entry_t: null, stop: 102.5, target: 97, until: null }, A, price)); expect(t).toContain('If it went in now'); expect(t).not.toContain('Sold short'); expect(t).toMatch(/97\.00 −3\.0%/); expect(t).toMatch(/102\.50 \+2\.5%/);
  });
  it('stands without its trades and without a price, and puts no mark-up of a text into the page', () => {
    const h = thesisHtml(T, true, null, null, price), t = text(h); expect(h).toContain('A &lt;b&gt;fall&lt;/b&gt; ends.'); expect(t).not.toMatch(/NaN|null|undefined|%/); expect(t).toContain('It fails when it goes on.');
    expect(text(thesisHtml(T, true, open, { ...A, past: [], paper: [] }, price))).not.toMatch(/NaN/); expect(text(thesisHtml({ ...T, steps: [] }, true, null, null, price))).toContain('All of it at one close');
  });
});
