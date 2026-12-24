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
  it('what the answers ask is drawn while the worker computes, and the view waits for that computation too', async () => {
    const v = await load(), log = shown;
    v.besideView(tick(60).then(() => log.push('computed')), true); v.holdView(tick(5).then(() => v.drawOnce('panel', () => log.push('panel'))));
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
    await v.settleView();
    draw(); draw(); expect(n).toBe(0);
    box = true; seen(); expect(n).toBe(1); seen(); expect(n).toBe(1);
    draw(); expect(n).toBe(2);
  });
  it('before the page is shown a part is placed when what stands above it is drawn; one under the window follows the page', async () => {
    const v = await load(), log = shown; let top = 0;
    vi.stubGlobal('window', { innerHeight:800 });
    const el = (at: () => number) => ({ at, getClientRects:() => [1], getBoundingClientRect:() => ({ top:at() }), compareDocumentPosition:(o: any) => o.at() >= at() ? 4 : 2 }) as any;
    const low = v.seenOnly(el(() => top), () => log.push('low')), high = v.seenOnly(el(() => -1), () => { top = 900; log.push('high') });
    low(); v.drawOnce('panel', () => { high(); low() });
    await v.settleView();
    expect(log).toEqual(['high', 'shown']);
    await tick(40); expect(log).toEqual(['high', 'shown', 'low']);
    low(); expect(log.at(-1)).toBe('low'); expect(log.length).toBe(4);
  });
  it('the whole broker history joins the first picture when it is there in time, and follows the page when it is not', async () => {
    let v = await load(); const log = shown;
    v.holdView(tick(5).then(() => v.joinView(() => log.push('history'))));
    await v.settleView(); expect(log).toEqual(['history', 'shown']);
    vi.stubGlobal('document', { ...document, documentElement:{ classList:{ contains:(() => { let on = true; return () => { const was = on; on = on && !log.includes('again'); return was } })(), remove:() => log.push('again') } } });
    v = await load(); log.length = 0;
    v.drawOnce('panel', () => { log.push('panel'); void tick(1).then(() => v.joinView(() => log.push('history'))) }); v.besideView(tick(30), true);
    await v.settleView(); await tick(60);
    expect(log).toEqual(['panel', 'again', 'history']);
  });
  it('what still loads behind a right picture is said only when it takes longer than LATE_MS on the shown page', async () => {
    const v = await load(), log = shown; let loading = true;
    v.sayWhenLate(() => loading, () => log.push('said')); v.sayWhenLate(() => false, () => log.push('never'));
    await v.settleView(); await tick(v.LATE_MS - 200); expect(log).toEqual(['shown']);
    await tick(400); expect(log).toEqual(['shown', 'said']);
  });
  it('a computation of an indicator switched off never keeps the page back, and a seen one at most BESIDE_MS', async () => {
    let v = await load(); const log = shown, t0 = Date.now();
    v.besideView(tick(400).then(() => log.push('off')), false); v.besideView(tick(400).then(() => log.push('on')), true);
    await v.settleView();
    expect(log).toEqual(['shown']); expect(Date.now() - t0).toBeLessThan(v.BESIDE_MS + 150);
  });
});
