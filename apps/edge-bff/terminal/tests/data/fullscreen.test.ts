/* ERRORS M679 (the user 2026-12-14: "full size --> refresh atau type new timeframe atau change timeframe lewat menu atas
   --> balik jadi tidak full size"): full screen is kept (ml.full), so the next life (a timeframe switch builds the page
   again) and a reload start in it again; the panels' stored choices stay as they were, so leaving opens what was open.
   A stand-in page: the panel buttons fold and open their panel and store the choice, as stats.ts, broker.ts and flow.ts do.
   EXEC-REFINE-17DEC RF27 (UD484 B, ERRORS M993): the folding is ui/panelHold.ts's, shared with the pane maximised by a
   double-click; the right rail opens its panel inside the state, leaving keeps open what the user opened meanwhile, and a next
   life in the state opens it again. The stand-in's MutationObserver reports a class change after the click, as the page's. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const g = globalThis as any;
const saved: Record<string, any> = {};
/* the page's MutationObserver: a class change is reported after the task that made it, to every observer of that element */
const observers = new Set<{ cb: () => void; els: Set<unknown> }>();
class FakeObserver { els = new Set<unknown>(); constructor(public cb: () => void) { observers.add(this) } observe(el: unknown) { this.els.add(el) } disconnect() { observers.delete(this) } }
class Classes {
  s = new Set<string>(); constructor(private owner?: unknown) {}
  private changed() { const el = this.owner; queueMicrotask(() => observers.forEach(o => { if (o.els.has(el)) o.cb() })) }
  add(c: string) { if (!this.s.has(c)) { this.s.add(c); this.changed() } } remove(c: string) { if (this.s.delete(c)) this.changed() }
  contains(c: string) { return this.s.has(c) } toggle(c: string, on?: boolean) { (on ?? !this.s.has(c)) ? this.add(c) : this.remove(c) } }
const flush = () => new Promise(r => setTimeout(r, 0));
class El extends EventTarget {
  id = ''; className = ''; type = ''; innerHTML = ''; title = ''; classList = new Classes(this); attrs: Record<string, string> = {};
  setAttribute(k: string, v: string) { this.attrs[k] = v } getAttribute(k: string) { return this.attrs[k] ?? null }
  after(el: El) { page.set(el.id, el) }
  click() { this.dispatchEvent(new Event('click')) }
}
let page: Map<string, El>, store: Map<string, string>, ws: El, mainCol: El, root: El;
/** one life: the stored panel choices applied, then the module started (main.ts: prepare, then initFullscreen) */
async function life() {
  page = new Map(); ws = new El(); mainCol = new El(); root = new El(); observers.clear();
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
    querySelector:(s: string) => s === '.main-col' ? mainCol : null, documentElement:root, body:new El() /* a page with broker data (context.ts rightFold) */ });
  vi.resetModules();
  const { initFullscreen } = await import('../../src/ui/fullscreen');
  hold = await import('../../src/ui/panelHold');
  initFullscreen();
}
let hold: typeof import('../../src/ui/panelHold');
const full = () => root.classList.contains('ml-full');
const btn = () => page.get('fullBtn')!;

beforeEach(() => {
  for (const k of ['document', 'localStorage', 'MutationObserver']) saved[k] = g[k];
  g.MutationObserver = FakeObserver;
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

const open = (cls: string, el = ws) => !el.classList.contains(cls);
describe('RF27: the right panel in Full screen and in the maximised pane (ui/panelHold.ts, ERRORS M993)', () => {
  it('a panel opened from the rail in Full screen stays open after leaving, and its stored choice says so (a reload keeps it)', async () => {
    store.set('ml.broker.collapsed', '1');                                // folded before Full screen
    await life(); btn().click();
    page.get('rpExpand')!.click(); await flush();                         // the rail's icon (rail.ts choose: #rpExpand)
    expect([full(), open('right-collapsed')]).toEqual([true, true]);      // opened inside Full screen, still in it
    expect(store.get('ml.broker.collapsed')).toBe('1');                   // while it lasts, the choice before it
    btn().click();
    expect([full(), open('right-collapsed'), store.get('ml.broker.collapsed')]).toEqual([false, true, '0']);
    await life();                                                         // a reload
    expect(open('right-collapsed')).toBe(true);
  });
  it('the next life in Full screen opens again the panel the user opened there; leaving does not open one folded before', async () => {
    store.set('ml.broker.collapsed', '1'); store.set('ml.stats.collapsed', '1');
    await life(); btn().click();
    page.get('rpExpand')!.click(); await flush();
    expect(store.get('ml.full')).toBe('1r');                              // Full screen with the user's right panel
    await life();                                                         // a timeframe switch builds the page again
    expect([full(), open('right-collapsed'), open('left-collapsed'), open('flow-collapsed', mainCol)]).toEqual([true, true, false, false]);
    expect([store.get('ml.broker.collapsed'), store.get('ml.stats.collapsed')]).toEqual(['1', '1']);
    btn().click();
    expect([open('right-collapsed'), open('left-collapsed'), open('flow-collapsed', mainCol)]).toEqual([true, false, true]);
  });
  it('folding the panel again gives Full screen back, and leaving opens what was open before it', async () => {
    await life(); btn().click();                                          // every panel open before
    page.get('rpExpand')!.click(); await flush(); page.get('rpCollapse')!.click(); await flush();
    expect([full(), open('right-collapsed'), store.get('ml.full')]).toEqual([true, false, '1']);
    btn().click();
    expect([open('left-collapsed'), open('right-collapsed'), open('flow-collapsed', mainCol)]).toEqual([true, true, true]);
    expect([store.has('ml.stats.collapsed'), store.has('ml.broker.collapsed'), store.has('ml.flow.collapsed')]).toEqual([false, false, false]);
  });
  it('Full screen and the maximised pane together: the right panel waits until both have ended', async () => {
    await life(); btn().click();
    const kept: string[][] = [];
    hold.hold('max', ['right'], [], m => kept.push(m));                   // a double-click maximised a pane (indicators.ts setMax)
    btn().click();                                                        // Full screen ends, the pane is still maximised
    expect([open('left-collapsed'), open('right-collapsed'), open('flow-collapsed', mainCol)]).toEqual([true, false, true]);
    page.get('rpExpand')!.click(); await flush();                         // the rail in the maximised pane
    expect(kept.at(-1)).toEqual(['right']);                               // its key names the user's panel ("price|r")
    hold.letGo('max');
    expect(open('right-collapsed')).toBe(true);
    expect(store.get('ml.broker.collapsed')).toBe(undefined);             // open before, open now: the choice as it was
  });
  it('the states\' stored values: Full screen "1" and the letters of the user\'s panels; a maximised pane\'s key ends "|r"', async () => {
    const { fullValue } = await import('../../src/ui/fullscreen');
    expect([fullValue(null), fullValue('0')]).toEqual([null, null]);
    expect(fullValue('1')).toEqual({ mine:[] }); expect(fullValue('1rs')).toEqual({ mine:['stats', 'right'] });
    const { mineText, mineFrom } = await import('../../src/ui/panelHold');
    expect(mineText(['right', 'stats'])).toBe('rs'); expect(mineFrom('price|r'.split('|')[1])).toEqual(['right']); expect(mineFrom('')).toEqual([]);
  });
});
