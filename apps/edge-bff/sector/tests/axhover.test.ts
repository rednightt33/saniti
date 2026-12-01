/* EXEC-SELECT-HOVER W3 (UD110 A): the axis chips take the tick labels' anchors (the user's note "Axis Label / Hover Label"):
   the Y chip's right edge on the left labels' right edge (its left edge on a right axis's labels), its centre on the value;
   the X chip centred on the point's x and on the x labels' row; held inside only at the chart's edges. */
import { describe, expect, it } from 'vitest';
import { CHIP_H, CHIP_PX, OUT, SNAP, chipRects, rowMid, scatterAt, type AxGeo } from '../src/axhover.ts';

const g: AxGeo = { L: 60, R: 400, T: 10, B: 200, W: 420, xMid: rowMid(230), yEdge: 54, yEdgeR: 406 };

describe('chipRects', () => {
  it('puts the Y chip on the left labels\' right edge, centred on the value', () => {
    const { yr } = chipRects(g, { x: 200, y: 120, xText: 'Tue 20 Oct', yText: '+6.8%' }, 60, 30);
    expect(yr).not.toBeNull();
    expect((yr!.x + yr!.w)).toBe(54);                       // the right edge = the tick labels' right edge (L − 6)
    expect(yr!.y + yr!.h / 2).toBe(120);                     // the centre = the value's y
    expect(yr!.h).toBe(CHIP_H);
    expect(yr!.w).toBe(30 + 2 * CHIP_PX);
  });
  it('puts the Y chip of a right axis on the right labels\' left edge', () => {
    const { yr } = chipRects({ ...g, W: 460 }, { x: 200, y: 80, xText: 'x', yText: '6,561', side: 'r' }, 10, 28);
    expect(yr!.x).toBe(406);
    expect(yr!.y + yr!.h / 2).toBe(80);
  });
  it('centres the X chip on the point and on the x labels\' row', () => {
    const { xr } = chipRects(g, { x: 200, y: 120, xText: 'Tue 20 Oct', yText: null }, 60, 0);
    expect(xr.x + xr.w / 2).toBe(200);
    expect(xr.y + xr.h / 2).toBe(rowMid(230));
  });
  it('holds the X chip inside the chart at its edges, and the Y chip only past the narrowest card padding', () => {
    expect(chipRects(g, { x: 5, y: null, xText: 'a', yText: null }, 60, 0).xr.x).toBe(0);
    expect(chipRects(g, { x: 418, y: null, xText: 'a', yText: null }, 60, 0).xr.x).toBe(420 - 72);
    const narrow = { ...g, yEdge: 40 };
    expect(chipRects(narrow, { x: 100, y: 50, xText: 'a', yText: '+20.8%' }, 10, 34).yr!.x).toBe(40 - 46);   // reaches past the svg: keeps its anchor
    expect(chipRects(narrow, { x: 100, y: 50, xText: 'a', yText: '1,234,567.8' }, 10, 70).yr!.x).toBe(-OUT);
  });
  it('gives no Y chip without a value', () => {
    expect(chipRects(g, { x: 100, y: null, xText: 'a', yText: null }, 10, 0).yr).toBeNull();
  });
});

describe('scatterAt (W3b: the chips follow the mouse inside the plot, snap near a dot)', () => {
  const g: AxGeo = { L: 50, R: 450, T: 10, B: 310, W: 470, xMid: 328, yEdge: 44 };
  const sc = { X: (v: number) => 250 + v * 10, Y: (v: number) => 160 - v * 10, fx: (v: number) => v.toFixed(1), fy: (v: number) => v.toFixed(1) };
  const dots = [{ p: { x: 300, y: 110, xText: '+5.0%', yText: '+5.0%' }, r: 4 }];
  it('outside the plot: nothing', () => { expect(scatterAt(g, sc, 20, 100, dots)).toBeNull(); expect(scatterAt(g, sc, 200, 330, dots)).toBeNull() });
  it('in empty space: the pointer itself, with the values the scales read back there', () => {
    const a = scatterAt(g, sc, 150, 200, dots)!;
    expect(a.dot).toBe(-1); expect(a.p).toMatchObject({ x: 150, y: 200, xText: '-10.0', yText: '-4.0' });
  });
  it('within SNAP px of a dot\'s edge: that dot', () => {
    expect(scatterAt(g, sc, 300 + 4 + SNAP - 1, 110, dots)!.p.xText).toBe('+5.0%');
    expect(scatterAt(g, sc, 300 + 4 + SNAP + 2, 110, dots)!.dot).toBe(-1);
  });
});
