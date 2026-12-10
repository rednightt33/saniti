// UD186 (the user 2026-12-10): the reference line of the listed Flow indicators (data/refLine.ts), against values by hand:
// the Average of the last n values and the rolling Percentile, each reading the candle and the ones before it only.
import { describe, expect, it } from 'vitest';
import { CONTRAST, addRefLines, aboveLine, mixPalettes, percentileOfLast, refOf, refOutputs } from '../../src/data/refLine';
import { plotKeyOf } from '../../src/data/plotKey';
import { FLOW_REG } from '../../src/app/flowIndicators';

describe('reference line', () => {
  it('the choice: off, Average n, Percentile q over n; bad numbers take the defaults', () => {
    expect(refOf({ ref:'off' })).toBeNull();
    expect(refOf({})).toBeNull();
    expect(refOf({ ref:'avg', ref_avg:10 })).toEqual({ kind:'avg', n:10, q:0 });
    expect(refOf({ ref:'pctl', ref_window:40, ref_pct:90 })).toEqual({ kind:'pctl', n:40, q:90 });
    expect(refOf({ ref:'pctl', ref_window:'x', ref_pct:150 })).toEqual({ kind:'pctl', n:40, q:90 });
  });
  it('the percentile of the last n values, linear between ranks, only where all n exist', () => {
    const x = [1, 2, 3, 4, null, 5, 6, 7];
    // t = 2 reads 1, 2, 3: the 50th percentile 2, the 90th 2 + 0.8 * 1 = 2.8
    expect(percentileOfLast(x, 3, 50)[2]).toBe(2);
    expect(percentileOfLast(x, 3, 90)[2]).toBeCloseTo(2.8, 9);
    expect(percentileOfLast(x, 3, 50).slice(0, 2)).toEqual([null, null]);
    // the gap at t = 4 starts it again: t = 7 is the first with 3 values after it
    expect(percentileOfLast(x, 3, 50).slice(4, 8)).toEqual([null, null, null, 6]);
  });
  it('above the line, and the lines added to each drawn series; a later value never moves an earlier line', () => {
    expect(aboveLine([1, 5, null, 3], [2, 2, 2, null])).toEqual([0, 1, null, null]);
    const o: any = { buy:[1, 2, 3, 4, 10], sell:[4, 3, 2, 1, 1] };
    addRefLines(o, { ref:'avg', ref_avg:2 }, ['buy', 'sell']);
    expect(o.buy_ref).toEqual([null, 1.5, 2.5, 3.5, 7]);
    expect(o.buy_hit).toEqual([null, 1, 1, 1, 1]);
    expect(o.sell_hit).toEqual([null, 0, 0, 0, 0]);
    const p: any = { buy:[1, 2, 3, 4, 1000] }; addRefLines(p, { ref:'pctl', ref_window:3, ref_pct:90 }, ['buy']);
    const q: any = { buy:[1, 2, 3, 4, 10] }; addRefLines(q, { ref:'pctl', ref_window:3, ref_pct:90 }, ['buy']);
    expect(p.buy_ref.slice(0, 4)).toEqual(q.buy_ref.slice(0, 4));
    const none: any = { buy:[1, 2] }; addRefLines(none, { ref:'off' }, ['buy']); expect(Object.keys(none)).toEqual(['buy']);
  });
  // CHK1210-A4-8: the window kept sorted as it moves gives the very numbers of a sort at every candle
  it('the moving percentile equals a fresh sort at every candle (gaps, ties, every n and q)', () => {
    const slow = (x: (number | null)[], n: number, q: number) => { const out: (number | null)[] = Array(x.length).fill(null); let run = 0;
      for (let t = 0; t < x.length; t++) { run = x[t] === null ? 0 : run + 1; if (run < n) continue;
        const w = (x.slice(t - n + 1, t + 1) as number[]).sort((a, b) => a - b), h = (n - 1) * q / 100, lo = Math.floor(h);
        out[t] = lo + 1 < n ? w[lo] + (h - lo) * (w[lo + 1] - w[lo]) : w[lo] } return out };
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 60; k++) {
      const x = Array.from({ length:300 }, () => rnd() < 0.03 ? null : Math.round(rnd() * 50 - 20) / (rnd() < .5 ? 1 : 7));
      for (const [n, q] of [[1, 50], [2, 90], [5, 75], [40, 90], [40, 1], [250, 99]]) expect(percentileOfLast(x, n, q)).toEqual(slow(x, n, q));
    }
  });
});

/* CHK1210-A4-9 (check round 2026-12-10): the user's table of 2026-12-10 (UD186) and how its outputs are drawn */
describe('the 28 indicators of UD186', () => {
  const BAR_Y = ['FL07', 'FL04', 'FL01', 'FL02', 'FL03', 'FL06', 'FL08', 'FL32', 'FL40', 'FL13', 'FL15', 'FL16', 'FL38', 'FL24', 'FL48', 'FL37', 'FL47', 'FL46'];
  const BAR_N = ['FL33', 'FL10', 'FL14', 'FL25', 'FL11', 'FL21', 'FL41', 'FL22', 'FL28', 'FL34'];
  const by = Object.fromEntries(FLOW_REG.indicators.map(r => [r.id, r as any]));
  it('Bar Y opens as bars in its line\'s colour; Bar N as it was; all 28 have a reference line, off by default', () => {
    for (const id of BAR_Y) { const r = by[id]; expect(r.bar_ink, id).toBe(true); expect(r.params.find((q: any) => q.key === 'plot')?.default, id).toBe('hist') }
    for (const id of BAR_N) expect(by[id].bar_ink, id).toBeFalsy();
    for (const id of [...BAR_Y, ...BAR_N]) expect(by[id].params.find((q: any) => q.key === 'ref')?.default, id).toBe('off');
    expect(FLOW_REG.indicators.filter(r => r.params.some(q => q.key === 'ref')).map(r => r.id).sort()).toEqual([...BAR_Y, ...BAR_N].sort());
    expect(FLOW_REG.indicators.filter(r => (r as any).bar_ink).map(r => r.id).sort()).toEqual([...BAR_Y].sort());
  });
  const fmt = (v: number) => v.toFixed(1), bars = [{ k:'buy', r:'histogram' }, { k:'sell', r:'histogram' }];
  it('a Sell bar points down with its figures positive; the reference line and its state beside each series', () => {
    const o = refOutputs(bars, { refKeys:['buy', 'sell'], p:{ ref:'avg', ref_avg:7 }, ink:true, fmt });
    const k = Object.fromEntries(o.map(x => [x.k, x]));
    expect(k.buy.lineInk && !k.buy.mirror && k.sell.mirror && k.sell.lineInk).toBe(true);
    expect(k.sell.fmt(-12.34)).toBe('12.3');
    expect([k.buy_ref.label, k.sell_ref.label, k.sell_ref.mirror, k.buy_ref.hidden]).toEqual(['Average 7 buy', 'Average 7 sell', true, false]);
    expect(k.buy_hit.r).toBe('state');
    // Bar N (no bar_ink): nothing mirrored, nothing inked
    const n = refOutputs(bars, { refKeys:['buy', 'sell'], p:{ ref:'off' }, ink:false, fmt });
    expect(n.some(x => x.mirror || x.lineInk)).toBe(false);
    expect(n.find(x => x.k === 'buy_ref').hidden).toBe(true);
  });
  it('the contrast: Bar Y line colour then orange, Bar N its colours then orange, a line grey then orange', () => {
    const p = { ref:'pctl', ref_pct:75, ref_window:10, ref_color:true };
    const y = refOutputs([{ k:'value', r:'histogram' }], { refKeys:['value'], p, ink:true, fmt })[0];
    expect([y.paletteFrom, y.palette[1], y.paletteLabels]).toEqual(['value_hit', CONTRAST, ['Bars', 'Above the line']]);
    const n = refOutputs([{ k:'value', r:'histogram' }], { refKeys:['value'], p, ink:false, fmt })[0];
    expect([n.palette, n.paletteFixed]).toEqual([['', CONTRAST], true]);
    const l = refOutputs([{ k:'value', r:'line' }], { refKeys:['value'], p, ink:false, fmt })[0];
    expect(l.palette).toEqual(['#8f8f8f', CONTRAST]);
    expect(refOutputs([{ k:'value', r:'line' }], { refKeys:['value'], p:{ ...p, ref_color:false }, ink:false, fmt })[0].paletteFrom).toBeUndefined();
  });
  it('CHK1210-A4-1: a contrast over a palette (FL34 STD band) keeps the band colours and marks the candles above in orange', () => {
    const band = ['#089981', '#f23645', '#9fd5cb', '#f8b2b8'];
    const outs = refOutputs([{ k:'value', r:'histogram', paletteFrom:'band', palette:band }, { k:'band', r:'state' }], { refKeys:['value'], p:{ ref:'avg', ref_avg:2, ref_color:true }, ink:false, fmt });
    const v = outs.find(x => x.k === 'value');
    expect([v.paletteFrom, v.palette.length, v.palette[4]]).toEqual(['value_mix', 5, CONTRAST]);
    const o: any = { value:[1, 1, 5, 1], band:[2, 0, 0, null] }; addRefLines(o, { ref:'avg', ref_avg:2 }, ['value']); mixPalettes(o, outs);
    expect(o.value_mix).toEqual([2, 0, 4, null]);   // t = 1 at its line (1, not above): its band; t = 2 above (5 > 3): orange; t = 3 no band: no colour
  });
  it('CHK1210-A4-2: a new label rebuilds the series (Average 20 to Average 7, or to a Percentile)', () => {
    const key = (p: any) => plotKeyOf(refOutputs(bars, { refKeys:['buy', 'sell'], p, ink:true, fmt }));
    expect(key({ ref:'avg', ref_avg:20 })).not.toBe(key({ ref:'avg', ref_avg:7 }));
    expect(key({ ref:'avg', ref_avg:20 })).not.toBe(key({ ref:'pctl', ref_pct:90, ref_window:40 }));
    expect(key({ ref:'avg', ref_avg:20 })).toBe(key({ ref:'avg', ref_avg:20, ref_color:false }));
  });
  it('CHK1210-A4-5: FL14\'s old 10-day average line is replaced by the reference line, Average 10', () => {
    const q = by.FL14.params.find((x: any) => x.key === 'ref');
    expect(q.replaces).toEqual({ from:'avg', value:'avg' });
    expect(by.FL14.params.find((x: any) => x.key === 'ref_avg').default).toBe(10);
    expect(by.FL14.params.some((x: any) => x.key === 'avg')).toBe(false);
  });
});
