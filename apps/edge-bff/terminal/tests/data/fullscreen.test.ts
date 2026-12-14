/* ERRORS M679 (the user 2026-12-14: "full size --> refresh atau type new timeframe atau change timeframe lewat menu atas
   --> balik jadi tidak full size"): full screen is kept (ml.full), so the next life (a timeframe switch builds the page
   again) and a reload start in it again; the panels' stored choices stay as they were, so leaving opens what was open.
   A stand-in page: the panel buttons fold and open their panel and store the choice, as stats.ts, broker.ts and flow.ts do. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const g = globalThis as any;
const saved: Record<string, any> = {};
class Classes { s = new Set<string>(); add(c: string) { this.s.add(c) } remove(c: string) { this.s.delete(c) } contains(c: string) { return this.s.has(c) } toggle(c: string, on?: boolean) { (on ?? !this.s.has(c)) ? this.s.add(c) : this.s.delete(c) } }
class El extends EventTarget {
  id = ''; className = ''; type = ''; innerHTML = ''; title = ''; classList = new Classes(); attrs: Record<string, string> = {};
  setAttribute(k: string, v: string) { this.attrs[k] = v } getAttribute(k: string) { return this.attrs[k] ?? null }
  after(el: El) { page.set(el.id, el) }
  click() { this.dispatchEvent(new Event('click')) }
}
let page: Map<string, El>, store: Map<string, string>, ws: El, mainCol: El, root: El;
/** one life: the stored panel choices applied, then the module started (main.ts: prepare, then initFullscreen) */
async function life() {
  page = new Map(); ws = new El(); mainCol = new El(); root = new El();
  const panel = (id: string, el: El, cls: string, key: string, open?: string) => {
    const b = new El(); b.id = id; page.set(id, b);
    b.addEventListener('click', () => { const folded = !el.classList.contains(cls); el.classList.toggle(cls, folded); store.set(key, folded ? '1' : '0') });
    if (open) { const o = new El(); o.id = open; page.set(open, o); o.addEventListener('click', () => { el.classList.remove(cls); store.set(key, '0') }) }
  };
  panel('statsCollapse', ws, 'left-collapsed', 'ml.stats.collapsed', 'statsExpand');
  panel('rpCollapse', ws, 'right-collapsed', 'ml.broker.collapsed', 'rpExpand');
  panel('flowCollapse', mainCol, 'flow-collapsed', 'ml.flow.collapsed');
  // the stored choices (prepare)
  ws.classList.toggle('left-collapsed', store.get('ml.stats.collapsed') === '1');
  ws.classList.toggle('right-collapsed', store.get('ml.broker.collapsed') === '1');
  mainCol.classList.toggle('flow-collapsed', store.get('ml.flow.collapsed') === '1');
  const search = new El(); search.id = 'symSearch'; page.set('symSearch', search); ws.id = 'workspace'; page.set('workspace', ws);
  g.document = Object.assign(new EventTarget(), { getElementById:(id: string) => page.get(id) ?? null, createElement:() => new El(),
    querySelector:(s: string) => s === '.main-col' ? mainCol : null, documentElement:root });
  vi.resetModules();
  const { initFullscreen } = await import('../../src/ui/fullscreen');
  initFullscreen();
}
const full = () => root.classList.contains('ml-full');
const btn = () => page.get('fullBtn')!;

beforeEach(() => {
  for (const k of ['document', 'localStorage']) saved[k] = g[k];
  store = new Map();
  g.localStorage = { getItem:(k: string) => store.get(k) ?? null, setItem:(k: string, v: string) => store.set(k, String(v)), removeItem:(k: string) => store.delete(k) };
});
afterEach(() => { for (const [k, v] of Object.entries(saved)) g[k] = v });

describe('full screen (ui/fullscreen.ts, ERRORS M679)', () => {
  it('stays on in the next life and after a reload, with every panel folded', async () => {
    store.set('ml.stats.collapsed', '1');                                  // Statistics folded by the user, the rest open
    await life();
    btn().click();
    expect(full()).toBe(true);
    expect([ws.classList.contains('right-collapsed'), mainCol.classList.contains('flow-collapsed')]).toEqual([true, true]);
    await life();                                                         // a timeframe switch, or a reload
    expect(full()).toBe(true);
    expect(btn().getAttribute('aria-pressed')).toBe('true');
    expect([ws.classList.contains('left-collapsed'), ws.classList.contains('right-collapsed'), mainCol.classList.contains('flow-collapsed')]).toEqual([true, true, true]);
  });
  it('keeps the stored panel choices, so leaving opens what was open before', async () => {
    store.set('ml.stats.collapsed', '1');
    await life(); btn().click();
    expect([store.get('ml.stats.collapsed'), store.has('ml.broker.collapsed'), store.has('ml.flow.collapsed')]).toEqual(['1', false, false]);   // as before: never stored
    await life();
    btn().click();                                                        // leave
    expect(full()).toBe(false);
    expect(store.has('ml.full')).toBe(false);
    expect([ws.classList.contains('left-collapsed'), ws.classList.contains('right-collapsed'), mainCol.classList.contains('flow-collapsed')]).toEqual([true, false, false]);
    await life();
    expect(full()).toBe(false);                                           // off stays off
  });
});
