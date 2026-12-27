// ERRORS M636 (A3-4), closed at the release of the bubbles (EXEC-LIVE-PARITY stage 3): a mark judged against the candles before it says so while there
// are too few of them, beside the value; read from every Flow definition that draws a bubble, not from an id.
import { beforeAll, describe, expect, it } from 'vitest';
import { initFlowIndicators } from '../../src/app/flowIndicators';

const N = 30, DATES = Array.from({ length:N }, (_, k) => new Date(Date.UTC(2026, 0, 5 + 7 * k)).toISOString().slice(0, 10));
const ctx: any = {
  M:{ intraday:null, tf:'W', volume:DATES.map(() => ({ value:1 })), index:false, broker:{ dates:DATES }, mode:'live' },
  dates:DATES, closes:DATES.map((_, k) => 1000 + k), idxByTime:new Map(DATES.map((d, k) => [d, k])),
  chart:{ timeScale:() => ({ getVisibleLogicalRange:() => ({ from:0, to:N - 1 }), subscribeVisibleLogicalRangeChange() {} }) },
  flowRows:null, brokerEnd:N - 1, SYMBOL:'TST', invHL:new Set(), BOARDS:[], INVESTORS:[],
  brokerShared:{ ready:() => true, autoPick:() => [], invSel:new Set(), pick() {} },
};
const G = globalThis as any;
let bubbles: any[] = [];
beforeAll(() => { G.document ??= { addEventListener() {} }; G.window ??= { addEventListener() {} };
  bubbles = initFlowIndicators(ctx).filter((d: any) => d.outsOf(Object.fromEntries(d.inputs.map((f: any) => [f.key, f.def]))).some((o: any) => o.r === 'bubble')) });

describe('a bubble that cannot be judged yet', () => {
  it('says how many candles it compares with and how many there are; a judged one, or a candle without a value, says nothing', () => {
    expect(bubbles.length).toBeGreaterThan(0);
    for (const d of bubbles) {
      const net = Array.from({ length:N }, (_, k) => k === 3 ? null : 100 * k), p = { lookback:120 };
      expect(d.quiet(20, { net, shown:net.map(() => null) }, p)).toBe('No bubble yet: a big week is told against 120 weeks before it (19 so far)');
      expect(d.quiet(20, { net, shown:net.map(() => 0) }, p)).toBe('');
      expect(d.quiet(3, { net, shown:net.map(() => null) }, p)).toBe('');
    }
  });
  it('every other Flow indicator has nothing to add', () => {
    for (const d of initFlowIndicators(ctx)) if (!bubbles.some(b => b.id === d.id)) expect(d.quiet(5, { value:[1, 2, 3, 4, 5, 6], shown:[null, null, null, null, null, null] }, {})).toBe('');
  });
});
