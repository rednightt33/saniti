// UD186 (the user 2026-12-10): the reference line of the listed Flow indicators (data/refLine.ts), against values by hand:
// the Average of the last n values and the rolling Percentile, each reading the candle and the ones before it only.
import { describe, expect, it } from 'vitest';
import { CONTRAST, CONTRAST_GREY, addRefLines, percentileOfLast, refOf, refOutputs } from '../../src/data/refLine';
import { REF_TESTS, computeFlow, flowRows, pastBand, refKeysOf, refRead, type FlowContext } from '../../src/calc/flow';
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
    // UD188: at or below its line, and before the line exists, a value is not above it; without a value, nothing
    const h: any = { v:[1, 5, null, 3, 1] }; addRefLines(h, { ref:'avg', ref_avg:2 }, ['v']);
    expect(h.v_hit).toEqual([0, 1, null, 0, 0]);
    const o: any = { buy:[1, 2, 3, 4, 10], sell:[4, 3, 2, 1, 1] };
    addRefLines(o, { ref:'avg', ref_avg:2 }, ['buy', 'sell']);
    expect(o.buy_ref).toEqual([null, 1.5, 2.5, 3.5, 7]);
    expect(o.buy_hit).toEqual([0, 1, 1, 1, 1]);
    expect(o.sell_hit).toEqual([0, 0, 0, 0, 0]);
    const p: any = { buy:[1, 2, 3, 4, 1000] }; addRefLines(p, { ref:'pctl', ref_window:3, ref_pct:90 }, ['buy']);
    const q: any = { buy:[1, 2, 3, 4, 10] }; addRefLines(q, { ref:'pctl', ref_window:3, ref_pct:90 }, ['buy']);
    expect(p.buy_ref.slice(0, 4)).toEqual(q.buy_ref.slice(0, 4));
    const none: any = { buy:[1, 2] }; addRefLines(none, { ref:'off' }, ['buy']); expect(Object.keys(none)).toEqual(['buy']);
  });
  it('ERRORS M1413: a value equal to its average is neither above nor below it (the average keeps a rounding)', () => {
    const x = [0.1, 0.2, 0.3, ...Array(8).fill(0)], r = refRead(x, { kind:'avg', n:3, q:0 });
    expect(r.line.slice(-3).some(v => v !== 0)).toBe(true);                        // the rounding this test is about is there
    expect([r.above.slice(-3), r.below.slice(-3)]).toEqual([[0, 0, 0], [0, 0, 0]]);
    const up = refRead([1, 1, 1, 2], { kind:'avg', n:3, q:0 }); expect([up.above[3], up.below[3]]).toEqual([1, 0]);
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
    // the five Trade Flow indicators came with one of their own (EXEC-TRADE-FLOW-IND, UD637), off by default too
    const later = FLOW_REG.indicators.filter(r => (r as any).needs === 'trade_flow').map(r => r.id);
    for (const id of later) expect(by[id].params.find((q: any) => q.key === 'ref')?.default, id).toBe('off');
    expect(FLOW_REG.indicators.filter(r => r.params.some(q => q.key === 'ref')).map(r => r.id).sort()).toEqual([...BAR_Y, ...BAR_N, ...later].sort());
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
  it('UD188: the contrast is Block Money\'s: grey below the line, orange above, on Bar Y, Bar N and lines alike', () => {
    const p = { ref:'pctl', ref_pct:75, ref_window:10, ref_color:true };
    for (const [o, ink] of [[{ k:'value', r:'histogram' }, true], [{ k:'value', r:'histogram' }, false], [{ k:'value', r:'line' }, false]] as [any, boolean][]) {
      const x = refOutputs([o], { refKeys:['value'], p, ink, fmt })[0];
      expect([x.contrast, x.paletteFrom, x.palette, x.paletteLabels, !!x.paletteFixed]).toEqual([true, 'value_hit', [CONTRAST_GREY, CONTRAST], ['Below the line', 'Above the line'], false]);
    }
    expect(refOutputs([{ k:'value', r:'line' }], { refKeys:['value'], p:{ ...p, ref_color:false }, ink:false, fmt })[0].paletteFrom).toBeUndefined();
  });
  it('UD188: over FL34\'s STD band the contrast takes the bars too (the band colours give way)', () => {
    const band = ['#089981', '#f23645', '#9fd5cb', '#f8b2b8'];
    const v = refOutputs([{ k:'value', r:'histogram', paletteFrom:'band', palette:band, bandFade:true }, { k:'band', r:'state' }], { refKeys:['value'], p:{ ref:'avg', ref_avg:2, ref_color:true }, ink:false, fmt }).find(x => x.k === 'value');
    expect([v.paletteFrom, v.palette, v.bandFade]).toEqual(['value_hit', [CONTRAST_GREY, CONTRAST], undefined]);
    const off = refOutputs([{ k:'value', r:'histogram', paletteFrom:'band', palette:band, bandFade:true }], { refKeys:['value'], p:{ ref:'avg', ref_avg:2 }, ink:false, fmt })[0];
    expect([off.paletteFrom, off.bandFade]).toEqual(['band', true]);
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

/* EXEC-FL-SD-REF (the user 2026-12-15): the third choice, Standard deviation: two lines at the mean ± k SD (population) of
   the n values BEFORE the candle (the candle itself not counted: "tidak"), defaults 1 SD over 120 sessions (UD282: "Pakai 1
   SD 120 sesi"), the contrast on both sides ("atas bawah"); and the outputs the Screener and the Backtest test */
describe('the Standard deviation reference line', () => {
  const pop = (v: number[]) => { const m = v.reduce((a, b) => a + b, 0) / v.length; return [m, Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length)] };
  it('the choice: k and the look-back from the settings, 1 SD over 120 sessions by default, bad numbers take them', () => {
    expect(refOf({ ref:'sd', ref_sd:1.5, ref_sd_len:60 })).toEqual({ kind:'sd', n:60, q:0, k:1.5 });
    expect(refOf({ ref:'sd' })).toEqual({ kind:'sd', n:120, q:0, k:1 });
    expect(refOf({ ref:'sd', ref_sd:-2, ref_sd_len:'x' })).toEqual({ kind:'sd', n:120, q:0, k:1 });
    for (const id of FLOW_REG.indicators.filter(r => r.params.some(q => q.key === 'ref')).map(r => r.id)) {
      const by = Object.fromEntries(FLOW_REG.indicators.find(r => r.id === id)!.params.map(q => [q.key, q as any]));
      expect(by.ref.options.map((o: any) => o[0]), id).toEqual(['off', 'avg', 'pctl', 'sd']);
      expect([by.ref_sd.default, by.ref_sd_len.default, by.ref_sd.when, by.ref_sd_len.when], id).toEqual([1, 120, { ref:['sd'] }, { ref:['sd'] }]);
      // the choice and its numbers reach the Screener and the Backtest; the Plot and the contrast colour only draw
      for (const k of ['ref', 'ref_avg', 'ref_pct', 'ref_window', 'ref_sd', 'ref_sd_len']) expect(by[k].terminal_only, `${id} ${k}`).toBeUndefined();
      expect(by.ref_color.terminal_only, id).toBe(true);
      expect(by.ref_color.when, id).toEqual({ ref:['avg', 'pctl', 'sd'] });
    }
  });
  it('the band reads the n values before the candle, never the candle itself; the first n candles have none', () => {
    const x = [1, 2, 3, 4, 100, 3];
    const r = refRead(x, { kind:'sd', n:4, q:0, k:1 }), [m, sd] = pop([1, 2, 3, 4]);
    expect(r.line.slice(0, 4)).toEqual([null, null, null, null]);
    expect(r.line[4]).toBeCloseTo(m + sd, 12); expect(r.lower![4]).toBeCloseTo(m - sd, 12);
    // the candle (100) is not in its own band: the band of t = 5 holds it, t = 4's does not
    const [m5, sd5] = pop([2, 3, 4, 100]);
    expect(r.line[5]).toBeCloseTo(m5 + sd5, 12);
    expect([r.above[4], r.below[4], r.out![4]]).toEqual([1, 0, 1]);
    expect([r.above[5], r.below[5], r.out![5]]).toEqual([0, 0, 0]);
    expect(r.above.slice(0, 4)).toEqual([null, null, null, null]);
  });
  it('k widens the band; a gap starts the look-back again; a later value never moves an earlier band', () => {
    const x = [5, 7, 6, 8, 9, 4, 7, 30, null, 1, 2, 3, 2];
    const one = refRead(x, { kind:'sd', n:3, q:0, k:1 }), two = refRead(x, { kind:'sd', n:3, q:0, k:2 });
    for (let t = 3; t < 8; t++) { const [m, sd] = pop(x.slice(t - 3, t) as number[]);
      expect(one.line[t]).toBeCloseTo(m + sd, 12); expect(two.line[t]).toBeCloseTo(m + 2 * sd, 12); expect(two.lower![t]).toBeCloseTo(m - 2 * sd, 12) }
    // a candle without a value still has the band of the three before it (nothing to test there); after the gap the
    // look-back waits for three values again
    expect(one.line[8]).toBeCloseTo(pop([4, 7, 30])[0] + pop([4, 7, 30])[1], 12); expect(one.above[8]).toBeNull();
    expect(one.line.slice(9, 12)).toEqual([null, null, null]);
    expect(one.line[12]).not.toBeNull();
    const later = refRead([...x.slice(0, 12), 1e6], { kind:'sd', n:3, q:0, k:1 });
    expect(later.line.slice(0, 12)).toEqual(one.line.slice(0, 12));
    // FL34's own band is the same formula at k = 1 (its outputs did not change)
    expect(pastBand(x, 3).upper).toEqual(one.line);
  });
  it('both sides: above the upper line, below the lower line, and outside on either side; a constant series is inside', () => {
    const x = [10, 12, 11, 13, 40, -20, 12, null];
    const r = refRead(x, { kind:'sd', n:4, q:0, k:1 });
    expect([r.above[4], r.below[4], r.out![4]]).toEqual([1, 0, 1]);
    // t = 5 reads 12, 11, 13, 40: -20 is far below
    expect([r.above[5], r.below[5], r.out![5]]).toEqual([0, 1, 1]);
    expect([r.above[7], r.below[7], r.out![7]]).toEqual([null, null, null]);
    const flat = refRead([3, 3, 3, 3, 3], { kind:'sd', n:3, q:0, k:1 });
    expect([flat.out![3], flat.out![4]]).toEqual([0, 0]);
    // the Terminal's contrast: 1 outside (either side), 0 inside and before the band, null without a value
    const o: any = { value:x }; addRefLines(o, { ref:'sd', ref_sd:1, ref_sd_len:4 }, ['value']);
    expect(o.value_hit).toEqual([0, 0, 0, 0, 1, 1, 0, null]);
    expect(o.value_ref[4]).toBeCloseTo(r.line[4]!, 12); expect(o.value_lo[4]).toBeCloseTo(r.lower![4]!, 12);
  });
  it('Average and Percentile read as before (the candle included) and give the same above and below', () => {
    const x = [1, 2, 3, 4, 10, null, 2];
    const a = refRead(x, { kind:'avg', n:2, q:0 });
    expect(a.line).toEqual([null, 1.5, 2.5, 3.5, 7, null, null]);
    expect(a.above).toEqual([null, 1, 1, 1, 1, null, null]); expect(a.below).toEqual([null, 0, 0, 0, 0, null, null]);
    expect(a.out).toBeNull();
    const o: any = { x }; addRefLines(o, { ref:'avg', ref_avg:2 }, ['x']);
    expect(o.x_hit).toEqual(x.map((v, t) => v === null ? null : a.above[t] ?? 0));   // the Terminal's contrast is the same test
  });
  it('the legend: "+1 SD (120)" and "−1 SD (120)" in one colour; the lower line always there, hidden until the band is chosen', () => {
    const fmt = (v: number) => String(v), one = [{ k:'value', r:'histogram' }];
    const on = refOutputs(one, { refKeys:['value'], p:{ ref:'sd', ref_sd:1, ref_sd_len:120, ref_color:true }, ink:true, fmt, band:true });
    const k = Object.fromEntries(on.map(x => [x.k, x]));
    expect([k.value_ref.label, k.value_lo.label, k.value_lo.bandOf, k.value_ref.hidden, k.value_lo.hidden]).toEqual(['+1 SD (120)', '−1 SD (120)', 'value_ref', false, false]);
    expect([k.value.paletteFrom, k.value.paletteLabels, k.value_hit.label]).toEqual(['value_hit', ['Inside the band', 'Outside the band'], 'Outside the band']);
    expect(refOutputs(one, { refKeys:['value'], p:{ ref:'sd', ref_sd:2.5, ref_sd_len:60 }, ink:true, fmt, band:true }).find(x => x.k === 'value_ref').label).toBe('+2.5 SD (60)');
    const avg = refOutputs(one, { refKeys:['value'], p:{ ref:'avg', ref_avg:20 }, ink:true, fmt, band:true });
    expect(avg.find(x => x.k === 'value_lo').hidden).toBe(true);
    expect(refOutputs(one, { refKeys:['value'], p:{ ref:'avg', ref_avg:20 }, ink:true, fmt }).some(x => x.k === 'value_lo')).toBe(false);
    // a new choice rebuilds the series (the lines' labels and the lower line's visibility)
    expect(plotKeyOf(avg)).not.toBe(plotKeyOf(on));
  });
  it('computeFlow answers the tests of each series against the chosen line (the Screener\'s and the Backtest\'s), none while it is off', () => {
    const D = Array.from({ length:30 }, (_, k) => new Date(Date.UTC(2026, 0, 5 + k)).toISOString().slice(0, 10));
    const rows = D.flatMap((d, k) => [{ d, b:'AA', i:'Domestic', m:'Regular', bv:1e6 * (1 + (k % 4)), sv:5e5, bl:10 + (k % 4), sl:5, bf:1, sf:1 },
      { d, b:'BB', i:'Foreign', m:'Regular', bv:3e5, sv:9e5 + 1e5 * (k % 3), bl:3, sl:9 + (k % 3), bf:1, sf:1 }]);
    const at = new Map(D.map((d, k) => [d, k]));
    const c: FlowContext = { rows:flowRows(rows, D.length, d => at.get(d) ?? -1), dates:D, close:D.map(() => 100), volume:D.map(() => 1e3), insider:[], classification:{} };
    expect(refKeysOf('FL07')).toEqual(['value']); expect(refKeysOf('FL01')).toEqual(['buy', 'sell']); expect(refKeysOf('FL23')).toEqual([]);
    expect(Object.keys(computeFlow('FL07', c, {})).sort()).toEqual(['value']);
    for (const [p, tests] of [[{ ref:'avg', ref_avg:5 }, ['above', 'below']], [{ ref:'pctl', ref_pct:80, ref_window:5 }, ['above', 'below']],
      [{ ref:'sd', ref_sd:1, ref_sd_len:6 }, [...REF_TESTS]]] as [any, string[]][]) {
      const o = computeFlow('FL07', c, p), r = refRead(o.value, refOf(p)!);
      expect(Object.keys(o).sort(), p.ref).toEqual(['value', ...tests.map(t => 'value_' + t)].sort());
      expect(o.value_above).toEqual(r.above); expect(o.value_below).toEqual(r.below);
      if (p.ref === 'sd') expect(o.value_out).toEqual(r.out);
    }
    // a sided indicator: each side its own tests
    expect(Object.keys(computeFlow('FL03', c, { side:'both', ref:'sd' })).filter(k => k.includes('_')).sort()).toEqual(['buy_above', 'buy_below', 'buy_out', 'sell_above', 'sell_below', 'sell_out']);
  });
});
