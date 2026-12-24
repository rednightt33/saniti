import { describe, expect, it } from 'vitest';
import { chosenOf, oneStep, removeChosen } from '../../src/app/drawChoice';
import { zoomFactor, zoomRange } from '../../../shared/smooth-nav';

const mgr = (ids: string[], sel: string[] = []) => { let list = [...ids], s = [...sel]; return { selection:() => s, select:(x: string[]) => { s = x }, get:(id: string) => list.includes(id) ? { id } : undefined,
  remove:(id: string) => { list = list.filter(x => x !== id); s = s.filter(x => x !== id) }, clear:() => { list = []; s = [] }, drawings:() => list.map(id => ({ id })) } as any };

/* The check of 2026-12-23 (ERRORS M1021): a box over the price chart, a pane and the Flow chose drawings on each, and the trash,
   the menus and Undo knew only one of them */
describe('drawings chosen on several surfaces are one choice', () => {
  it('counts and removes what is chosen everywhere; nothing chosen: all of them', () => {
    const a = mgr(['p1', 'p2', 'p3'], ['p1', 'p2']), b = mgr(['r1'], ['r1']), c = mgr(['f1', 'f2'], ['f2']);
    expect(chosenOf([a, b, c]).map(x => x.id)).toEqual(['p1', 'p2', 'r1', 'f2']);
    removeChosen([a, b, c]); expect([a, b, c].map(m => m.drawings().map((d: any) => d.id))).toEqual([['p3'], [], ['f1']]);
    removeChosen([a, b, c]); expect([a, b, c].flatMap(m => m.drawings())).toEqual([]);
  });
  it('the steps of one gesture are one step of the history; the next gesture is its own', () => {
    const hist: any[] = [], log: string[] = []; let run: (() => void)[] = [];
    const h = oneStep<{ undo(): void; redo(): void }>({ push:e => { hist.push(e) } }, fn => { run.push(fn) });
    for (const k of ['price', 'pane', 'flow']) h.push({ undo:() => log.push('-' + k), redo:() => log.push('+' + k) });
    expect(hist.length).toBe(0); run.splice(0).forEach(f => f()); expect(hist.length).toBe(1);
    hist[0].undo(); expect(log.splice(0)).toEqual(['-flow', '-pane', '-price']); hist[0].redo(); expect(log.splice(0)).toEqual(['+price', '+pane', '+flow']);
    h.push({ undo:() => log.push('-one'), redo:() => {} }); run.splice(0).forEach(f => f()); expect(hist.length).toBe(2); hist[1].undo(); expect(log).toEqual(['-one']);
  });
});

describe('a wheel past the widest zoom does nothing', () => {
  it('the view stays where it is instead of sliding to the first bars, and the point under the pointer stays', () => {
    const wide = { from:-900, to:2100 };                               // 3,000 bars, the widest
    expect(zoomFactor(3000, 1.6, 3000)).toBe(1); expect(zoomRange(wide, .55, zoomFactor(3000, 1.6, 3000))).toEqual(wide);
    const near = zoomRange({ from:0, to:2500 }, .55, zoomFactor(2500, 1.6, 3000)); expect(near.to - near.from).toBeCloseTo(3000, 9); expect(near.from + .55 * 3000).toBeCloseTo(1375, 9);
    expect(zoomFactor(5, .1, 3000) * 5).toBeGreaterThanOrEqual(2); expect(zoomFactor(100, .5, 3000)).toBe(.5);
  });
});
