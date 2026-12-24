/* ERRORS M1042, EXEC UD559 step 4 (app/firstView.ts): the page is shown once, and what an answer asks to draw while nobody sees
   it is drawn once, in the order asked; on a shown page it is drawn at once. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const tick = (ms = 0) => new Promise(done => setTimeout(done, ms));
let shown: string[];
const load = async () => { vi.resetModules(); return await import('../../src/app/firstView') };
beforeEach(() => {
  shown = [];
  const cls = new Set(['fit', 'view-pending']);
  vi.stubGlobal('document', { documentElement:{ classList:{ contains:(c: string) => cls.has(c), remove:(c: string) => { cls.delete(c); shown.push('shown') } } }, querySelector:() => null });
  vi.stubGlobal('requestAnimationFrame', (fn: () => void) => setTimeout(fn, 1));
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() });

describe('the first view', () => {
  it('a part several answers redraw is drawn once, by its newest redraw, before the page is shown; then at once', async () => {
    const v = await load(), log = shown;
    v.holdView(tick(5).then(() => { v.drawOnce('indicators', () => log.push('indicators 1')); v.drawOnce('panel', () => log.push('panel')); v.drawOnce('indicators', () => log.push('indicators 2')) }));
    await v.settleView();
    expect(log).toEqual(['panel', 'indicators 2', 'shown']);
    v.drawOnce('panel', () => log.push('panel again'));
    expect(log.at(-1)).toBe('panel again');
  });
  it('what a waiting redraw asks, a computation or another part, is there before the page is shown', async () => {
    const v = await load(), log = shown;
    v.drawOnce('indicators', () => { v.holdView(tick(20).then(() => log.push('computed'))); v.drawOnce('panel', () => log.push('panel')) });
    await v.settleView();
    expect(log).toEqual(['panel', 'computed', 'shown']);
  });
  it('a part that throws says so and the others are drawn (M419)', async () => {
    const v = await load(), log = shown; vi.spyOn(console, 'error').mockImplementation(() => {});
    v.drawOnce('panel', () => { throw new Error('no') }, () => log.push('panel failed')); v.drawOnce('indicators', () => log.push('indicators'));
    await v.settleView();
    expect(log).toEqual(['panel failed', 'indicators', 'shown']);
  });
  it('a slow answer never keeps the page back longer than HOLD_MS; it is drawn when it comes', async () => {
    const v = await load(), log = shown, t0 = Date.now();
    v.holdView(tick(v.HOLD_MS + 300).then(() => v.drawOnce('late', () => log.push('late'))));
    await v.settleView();
    expect(log).toEqual(['shown']); expect(Date.now() - t0).toBeLessThan(v.HOLD_MS + 250);
    await tick(400); expect(log).toEqual(['shown', 'late']);
  });
  it('a part is drawn only while it has a box, and when it gets one', async () => {
    const v = await load(); let box = false, seen = () => {}, n = 0;
    vi.stubGlobal('ResizeObserver', class { constructor(fn: () => void) { seen = fn } observe() {} });
    const draw = v.seenOnly({ getClientRects:() => box ? [1] : [] } as any, () => { n++ });
    draw(); draw(); expect(n).toBe(0);
    box = true; seen(); expect(n).toBe(1); seen(); expect(n).toBe(1);
    draw(); expect(n).toBe(2);
  });
});
