/* EXEC-ALPHA-GROUP (the user 2026-12-06): FL53's "Colour bars above" colours every FA bar above the line the user picks
   (Average or Percentile line) in the Style tab's second colour; Off colours none. The pick is a display choice: the
   registry's `paletteFrom: { param }` names the parameter whose value is the output that chooses each bar's colour
   (src/data/palette.ts), the outputs never change with it. */
import { describe, expect, it } from 'vitest';
import { paletteSource } from '../../src/data/palette';
import { drawnColors } from '../../src/data/drawnColors';
import { computeFlow, flowRows, type FlowContext } from '../../src/calc/flow';
import '../../src/lab/index';
// @ts-expect-error: the Terminal's tsconfig has no Node types; vitest runs in Node
import { readFileSync } from 'node:fs';

/* the registry file itself: the page tests run the public build, whose registry leaves the lab entries (FL53) out */
const FLOW = JSON.parse(readFileSync(new URL('../../src/data/flowRegistry.json', import.meta.url), 'utf8'));

const disp = { above_avg:[0, 1, null, 1], above_pctl:[1, 0, 0, null], spike:[0, 1] };
const pal = { palette:['#8f8f8f', '#ffa500'] };

describe('a palette chosen by a parameter', () => {
  it('reads the output the parameter names; a value that names none, or no palette, colours nothing', () => {
    const o = { ...pal, paletteFrom:{ param:'bar_color' } };
    expect(paletteSource(o, { bar_color:'above_avg' }, disp)).toBe(disp.above_avg);
    expect(paletteSource(o, { bar_color:'above_pctl' }, disp)).toBe(disp.above_pctl);
    expect(paletteSource(o, { bar_color:'none' }, disp)).toBeNull();
    expect(paletteSource(o, {}, disp)).toBeNull();
    expect(paletteSource({ paletteFrom:{ param:'bar_color' } }, { bar_color:'above_avg' }, disp)).toBeNull();
  });
  it('keeps a fixed output as before (FL54: the spike, Alpha KAMA)', () => {
    expect(paletteSource({ ...pal, paletteFrom:'spike' }, {}, disp)).toBe(disp.spike);
    expect(paletteSource({ ...pal, paletteFrom:'gone' }, {}, disp)).toBeNull();
  });
  it('offers both bar colours while bars are coloured, the first alone when Off', () => {
    const inst = (bar: string): any => ({ def:{ multi:true }, params:{ bar_color:bar }, disp,
      parts:[{ o:{ k:'fa', ...pal, paletteFrom:{ param:'bar_color' } }, kind:'hist' }],
      style:{ out:{ fa:{ on:true, color:'#8f8f8f', color2:'#ff0000' } } } });
    const all = { inst:true, part:() => true };
    expect(drawnColors(inst('above_pctl'), all)).toEqual(['#8f8f8f', '#ff0000']);
    expect(drawnColors(inst('none'), all)).toEqual(['#8f8f8f']);
  });
});

describe('FL53 in the registry', () => {
  const fl53 = FLOW.indicators.find((r: any) => r.id === 'FL53');
  it("offers Off, Average and Percentile line, default Off, and each choice names one of FL53's outputs", () => {
    const p = fl53.params.find((q: any) => q.key === 'bar_color');
    expect(p.kind).toBe('select');
    expect(p.default).toBe('none');
    expect(p.options.map((o: string[]) => o[1])).toEqual(['Off', 'Average', 'Percentile line']);
    for (const [v] of p.options.slice(1)) expect(fl53.outputs).toContain(v);
    expect(fl53.draw.fa.paletteFrom).toEqual({ param:'bar_color' });
    expect(fl53.draw.fa.paletteLabels).toHaveLength(2);
  });
  it('changes no value: the outputs are the same whatever the choice', () => {
    const D = ['2026-01-05', '2026-01-06', '2026-01-07'], at = new Map(D.map((d, k) => [d, k]));
    const rows = D.map((d, k) => ({ d, b:'AA', i:'Domestic', m:'Regular', bv:0, sv:0, bl:10 * (k + 1), sl:0, bf:k + 1, sf:0 }));
    const ctx: FlowContext = { rows:flowRows(rows, D.length, d => at.get(d) ?? -1), dates:D, close:D.map(() => 100), volume:D.map(() => 1000), insider:[], classification:{} };
    const base = { multiplier:1, avg:2, pct_window:2, pct:50 };
    const off = computeFlow('FL53', ctx, { ...base, bar_color:'none' });
    for (const v of ['above_avg', 'above_pctl']) expect(computeFlow('FL53', ctx, { ...base, bar_color:v })).toEqual(off);
  });
});
