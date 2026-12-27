// UD457 (the user 2026-12-18: "setiap garis di tabel diberi tombol nyala/mati, dan posisinya mati saat indikator
// ditambahkan. Warna batang yang membaca garis itu tetap bekerja walau garisnya disembunyikan") and UD456 A ("saat FL34
// ditambahkan, Display langsung STD band"): read from the Terminal's own Flow definitions (app/flowIndicators.ts), every
// indicator of the registry, not a list of ids.
import { beforeAll, describe, expect, it } from 'vitest';
import { drawnOuts, initFlowIndicators } from '../../src/app/flowIndicators';

const N = 30, DATES = Array.from({ length:N }, (_, k) => new Date(Date.UTC(2026, 0, 5 + k)).toISOString().slice(0, 10));
const ctx: any = {
  M:{ intraday:null, tf:'D', volume:DATES.map(() => ({ value:1 })), index:false, broker:{ dates:DATES }, mode:'live' },
  dates:DATES, closes:DATES.map((_, k) => 1000 + k), idxByTime:new Map(DATES.map((d, k) => [d, k])),
  chart:{ timeScale:() => ({ getVisibleLogicalRange:() => ({ from:0, to:N - 1 }), subscribeVisibleLogicalRangeChange() {} }) },
  flowRows:null, brokerEnd:N - 1, SYMBOL:'TST', invHL:new Set(), BOARDS:[], INVESTORS:[],
  brokerShared:{ ready:() => true, autoPick:() => [], invSel:new Set(), pick() {} },
};
const G = globalThis as any;
let DEFS: any[] = [];
const defaultsOf = (d: any) => Object.fromEntries(d.inputs.filter((f: any) => f.kind !== 'fixed' && f.kind !== 'button').map((f: any) => [f.key, f.def]));
beforeAll(() => { G.document ??= { addEventListener() {} }; G.window ??= { addEventListener() {} }; DEFS = initFlowIndicators(ctx) });
/** the outputs a new instance draws, as the Style tab lists them (state outputs are never drawn) */
const outs = (d: any) => d.outsOf(defaultsOf(d)).filter((o: any) => o.role !== 'internal_state_not_plot' && o.r !== 'state');
/** a line drawn by a display choice (FL34's ±1 SD band, shown with "STD band") belongs to that choice, not to this rule */
const byDisplay = (o: any) => o.k === 'upper' || o.k === 'lower';

describe('UD457: a line beside an indicator\'s bars is off when the indicator is added', () => {
  it('every Flow indicator that draws bars adds its other lines off (each keeps its switch in the Style tab)', () => {
    const checked: string[] = [];
    for (const d of DEFS) {
      const o = outs(d); if (!o.some((x: any) => x.r === 'histogram')) continue;
      const lines = o.filter((x: any) => x.r === 'line' && !x.hidden && !byDisplay(x));
      // FL58's Slow line has its own switch among the settings, on by the user's choice (UD637, 2026-12-24: "Setelan oke.")
      for (const l of lines) { expect([d.id, l.k, l.vis]).toEqual([d.id, l.k, `${d.id}.${l.k}` === 'FL58.slow']); checked.push(`${d.id}.${l.k}`) }
    }
    // the released ones the user's list named are among those read (a rule over the registry, not these ids)
    for (const k of ['FL11.change', 'FL34.change', 'FL53.average', 'FL54.average']) expect(checked).toContain(k);
  });
  it('a line-only indicator keeps its line on (its line is the indicator: FL55, FL56)', () => {
    for (const d of DEFS) {
      const o = outs(d); if (o.some((x: any) => x.r === 'histogram') || !o.some((x: any) => x.r === 'line' && !x.hidden)) continue;
      expect([d.id, o.some((x: any) => x.r === 'line' && !x.hidden && x.vis)]).toEqual([d.id, true]);
    }
  });
  it('an indicator drawn by its registry entry (drawnOuts: FL53, FL54 of the lab build): lines beside bars off, a line-only one on, states never drawn', () => {
    // made-up entries in the shape of the registry's `draw` (FL53: FA bars, an Average and a Percentile line, two states)
    const barsAndLines = drawnOuts(['fa', 'average', 'pctl', 'above_avg'], { fa:{ r:'histogram', paletteFrom:{ param:'bar_color' } },
      average:{ r:'line' }, pctl:{ r:'line' }, above_avg:{ r:'state' } }, 'line');
    expect(barsAndLines.map(o => [o.k, o.vis])).toEqual([['fa', true], ['average', false], ['pctl', false], ['above_avg', false]]);
    expect(barsAndLines.find(o => o.k === 'above_avg')!.role).toBe('internal_state_not_plot');
    // the bars keep their colour rule (it reads the state, not the drawn line)
    expect((barsAndLines[0] as any).paletteFrom).toEqual({ param:'bar_color' });
    // FL55's shape: a line and its zero line, no bars: both drawn
    expect(drawnOuts(['value', 'zero'], { value:{ r:'line' }, zero:{ r:'line', w:1 } }, 'line').map(o => [o.k, o.vis])).toEqual([['value', true], ['zero', true]]);
  });
});

describe('UD456 A: FL34 is added with Display "STD band"', () => {
  it('its default display is the band: the ±1 SD lines drawn and the bars coloured by it', () => {
    const d = DEFS.find(x => x.id === 'FL34'), p = defaultsOf(d), o = d.outsOf(p);
    expect(p.display).toBe('std');
    expect(o.filter((x: any) => byDisplay(x)).map((x: any) => [x.k, !!x.hidden])).toEqual([['upper', false], ['lower', false]]);
    expect(o.find((x: any) => x.k === 'value').bandFade).toBe(true);
    // the change line beside its bars starts off (UD457)
    expect(o.find((x: any) => x.k === 'change').vis).toBe(false);
    // and the title names the change's distance only while its line is drawn (the legend passes what is shown)
    const lagged = { ...p, lag:'1' };
    expect(d.title(lagged, (k: string) => k !== 'change')).not.toMatch(/change vs/);
    expect(d.title(lagged, () => true)).toMatch(/change vs 1D ago/);
  });
});
