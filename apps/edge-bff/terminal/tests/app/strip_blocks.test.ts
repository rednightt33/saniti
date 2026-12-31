/* UD665: Net Flow Streak's plot "Blocks": one block per run of a sign (app/stripSeries.ts runsOf) */
import { describe, expect, it } from 'vitest';
import { placed, runsOf, STRIP_PANE_PX } from '../../src/app/stripSeries';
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

describe('the names of the rows of a pane (ERRORS M1858)', () => {
  const wide = (w: string) => w.length * 6, say = (names: [string, number | null][], height = 200, room = () => 80) => placed(names, 10, height, room, wide).map(x => [x.text, x.y]);
  it('stand on the middle of their rows, however low the rows are, never pushed off them', () => {
    expect(say([['A', 20], ['B', 34], ['C', 48]])).toEqual([['A', 20], ['B', 34], ['C', 48]]);
    expect(say([['A', 20], ['B', 24], ['C', 28], ['D', 32]])).toEqual([['A', 20], ['D', 32]]);      // rows of 4 px: the names that have room
  });
  it('are whole within the pane, one that is wider than its room ends in "…", a row without a place has none', () => {
    expect(say([['A', 3], ['B', 100], ['C', 197], ['D', null]])).toEqual([['B', 100]]);
    expect(say([['HAKA/HAKI', 20]], 200, () => 40)).toEqual([['HAKA/…', 20]]); expect(say([['HAKA/HAKI', 20]], 200, () => 3)).toEqual([]);
  });
});
