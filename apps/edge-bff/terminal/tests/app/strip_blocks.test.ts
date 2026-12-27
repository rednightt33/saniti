/* UD665: Net Flow Streak's plot "Blocks": one block per run of a sign (app/stripSeries.ts runsOf) */
import { describe, expect, it } from 'vitest';
import { runsOf, STRIP_PANE_PX } from '../../src/app/stripSeries';
import flow from '../../src/data/flowRegistry.json';

const bars = (vals: (number | undefined)[], xs?: number[]) => vals.map((value, i) => ({ x:xs?.[i] ?? i * 6, value }));
const said = (r: ReturnType<typeof runsOf>) => r.map(x => `${x.up ? '+' : '-'}${x.a}..${x.b}`);

describe('the blocks of a streak', () => {
  it('a run of one sign is one block, whatever its values', () => {
    expect(said(runsOf(bars([1, 2, 3, -1, -2, 1, -1]), 0, 7, 6))).toEqual(['+0..2', '-3..4', '+5..5', '-6..6']);
  });
  it('a day without a value, a zero or a missing bar ends it', () => {
    expect(said(runsOf(bars([1, undefined, 2, 0, 3]), 0, 5, 6))).toEqual(['+0..0', '+2..2', '+4..4']);
    expect(said(runsOf(bars([1, 2, 3], [0, 6, 18]), 0, 3, 6))).toEqual(['+0..1', '+2..2']);
  });
  it('a block that starts or ends out of view is whole', () => {
    expect(said(runsOf(bars([-1, 1, 2, 3, 4, 5, -1]), 3, 5, 6))).toEqual(['+1..5']);
    expect(said(runsOf(bars([1, 2, 3]), 0, 99, 6))).toEqual(['+0..2']);
    expect(runsOf([], 0, 5, 6)).toEqual([]);
  });
  it('the pane holds both lanes under its row', () => expect(STRIP_PANE_PX(24, 'blocks')).toBeGreaterThan(STRIP_PANE_PX(24) + 25));
  it('is a choice of its own at the end: the kept choices keep their meaning, the default stays', () => {
    const p = (flow as any).indicators.find((r: any) => r.id === 'FL26').params.find((q: any) => q.key === 'plot');
    expect(p.options.map((o: string[]) => o[0])).toEqual(['hist', 'strip', 'cells', 'line', 'blocks']); expect(p.default).toBe('hist');
  });
});
