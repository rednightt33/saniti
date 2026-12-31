/* EXEC-TERMINAL-SESSION-TOGGLE item 2 (user 2026-11-24, "toggle between timeline masih laggy"; UD50): a timeframe is built
   in place (main.ts switchTo). One build of the page is a life (src/app/life.ts): what it registered on window,
   document, <body> and <html>, the observers and intervals it started and the charts it made go when it ends; a listener
   with a signal of its own (a page-long one, shared/edge-session.ts) stays; a timeout is left to run (a pending save is
   still sent); an animation frame of an ended life runs with its error kept quiet; module resets run at every end.
   Node has EventTarget and AbortController; the page's globals are stand-ins. */
// @ts-expect-error node builtins have no types in this project (the test runs in node)
import { readdirSync, readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const g = globalThis as any;
const saved: Record<string, any> = {};
/* <body> and <html>: an event target with attributes and a class list (the parts restorePage reads and writes) */
class FakeEl extends EventTarget {
  innerHTML = '';
  private at = new Map<string, string>();
  get attributes() { return [...this.at].map(([name, value]) => ({ name, value })) }
  getAttributeNames() { return [...this.at.keys()] }
  getAttribute(n: string) { return this.at.has(n) ? this.at.get(n)! : null }
  setAttribute(n: string, v: string) { this.at.set(n, String(v)) }
  removeAttribute(n: string) { this.at.delete(n) }
  get classList() {
    const names = () => (this.getAttribute('class') || '').split(/\s+/).filter(Boolean);
    return { contains:(c: string) => names().includes(c), add:(c: string) => { if (!names().includes(c)) this.setAttribute('class', [...names(), c].join(' ')) },
             remove:(c: string) => this.setAttribute('class', names().filter(x => x !== c).join(' ')) };
  }
}
const frames: ((t: number) => void)[] = [];
beforeAll(() => {
  for (const k of ['window', 'document', 'ResizeObserver', 'MutationObserver']) saved[k] = g[k];
  const win: any = new EventTarget();
  win.setInterval = (fn: any, ms: number) => setInterval(fn, ms) as any;
  win.clearInterval = (id: any) => clearInterval(id);
  win.requestAnimationFrame = (fn: (t: number) => void) => { frames.push(fn); return frames.length };
  const doc: any = new EventTarget();
  doc.body = new FakeEl(); doc.documentElement = new FakeEl();
  class Obs { on = true; disconnect() { this.on = false } }
  g.window = win; g.document = doc; g.ResizeObserver = Obs; g.MutationObserver = Obs;
  win.ResizeObserver = Obs; win.MutationObserver = Obs;
});
afterAll(() => { for (const [k, v] of Object.entries(saved)) g[k] = v });

describe('a build of the page is a life', () => {
  it('takes down what it registered and keeps the page-long listeners, the timeouts and other targets', async () => {
    const life = await import('../../src/app/life');
    life.trackLives();
    const seen: string[] = [];
    window.addEventListener('resize', () => seen.push('win'));
    document.addEventListener('keydown', () => seen.push('doc'), true);
    document.body.addEventListener('click', () => seen.push('body'));
    window.addEventListener.call(undefined as any, 'message', () => seen.push('bare'));   // a bare call in a module: no `this`
    window.addEventListener('storage', () => seen.push('page-long'), { signal:new AbortController().signal });
    const other = new EventTarget(); other.addEventListener('x', () => seen.push('other'));
    const ro = new (window as any).ResizeObserver(() => {}), mo = new (window as any).MutationObserver(() => {});
    let ticks = 0; const iv = window.setInterval(() => { ticks++ }, 5);
    let removed = 0; life.ownChart({ remove:() => { removed++ } });
    let resets = 0; life.onEveryDispose(() => { resets++ });
    let once = 0; life.onDispose(() => { once++ });
    let timedOut = false; setTimeout(() => { timedOut = true }, 20);
    const fire = () => { for (const [t, e] of [[window, 'resize'], [document, 'keydown'], [document.body, 'click'], [window, 'message'], [window, 'storage'], [other, 'x']] as const) (t as EventTarget).dispatchEvent(new Event(e)) };
    fire();
    expect(seen).toEqual(['win', 'doc', 'body', 'bare', 'page-long', 'other']);
    const id = life.lifeId();
    life.disposeLife();
    expect(life.lifeId()).toBe(id + 1);
    seen.length = 0; fire();
    expect(seen).toEqual(['page-long', 'other']);                   // the life's listeners went; the page-long one and an element's stay
    expect([ro.on, mo.on]).toEqual([false, false]);
    expect(removed).toBe(1);
    expect([resets, once]).toEqual([1, 1]);
    const at = ticks; await new Promise(r => setTimeout(r, 30));
    expect(ticks).toBe(at);                                          // the interval stopped
    expect(timedOut).toBe(true);                                     // a timeout ran (a pending save is still sent)
    window.clearInterval(iv);
    life.disposeLife();
    expect([resets, once]).toEqual([2, 1]);                          // a module reset runs at every end; onDispose once
  });

  /* ERRORS M1090: the grid (app/grid) outlives chart 1's builds; its watch on a chart frame's pop-ups ended with the first
     timeframe or ticker built in place, so a pop-up opened there afterwards was not seen */
  /* ERRORS M1093: EDGE's shell listens on the Terminal's frame; the first switch in place ended all of it: the tabs' button of the
     right rail was gone, the edges no longer showed the menu, the tabs' shortcuts were dead */
  it('leaves what another window listens for on this page (EDGE\'s shell on its frame)', async () => {
    const life = await import('../../src/app/life'); life.trackLives();
    // @ts-expect-error: the Terminal's tsconfig has no Node types; vitest runs in Node
    const { runInNewContext } = await import('node:vm');
    const seen: string[] = [], shell = runInNewContext('say => () => say()') as (say: () => void) => () => void;
    document.addEventListener('edge-room-pins', shell(() => seen.push('shell'))); window.addEventListener('keydown', shell(() => seen.push('shell key')), true);
    document.addEventListener('edge-room-pins', () => seen.push('page'));
    const fire = () => { document.dispatchEvent(new Event('edge-room-pins')); window.dispatchEvent(new Event('keydown')) };
    fire(); expect(seen).toEqual(['shell', 'page', 'shell key']);
    life.disposeLife(); seen.length = 0; fire(); expect(seen).toEqual(['shell', 'shell key']);
  });

  it('leaves an observer of the page\'s own on (pageLong), and the grid makes no other kind', async () => {
    const life = await import('../../src/app/life');
    const own = life.pageLong(new window.MutationObserver(() => {})) as any, lifes = new window.MutationObserver(() => {}) as any;
    life.disposeLife();
    expect([own.on, lifes.on]).toEqual([true, false]);
    // @ts-expect-error: the Terminal's tsconfig has no Node types; vitest runs in Node
    const { readdirSync, readFileSync } = await import('node:fs');
    const dir = new URL('../../src/app/grid/', import.meta.url);
    let made = 0;
    for (const f of readdirSync(dir).filter((n: string) => n.endsWith('.ts')))
      for (const m of readFileSync(new URL(f, dir), 'utf8').matchAll(/(.{0,9})new (?:Mutation|Resize|Intersection)Observer\(/g)) { made++; expect(m[1], f).toMatch(/pageLong\($/) }
    expect(made).toBeGreaterThan(0);
  });

  /* ERRORS M1091: each build of the page stayed in memory (41 MB a timeframe switch on the user's layout), because something it
     made had joined a list that lives as long as the page. In the browser: ticker_switch_check.mjs path 8 */
  it('ends the drawing tools a life made, before their charts', async () => {
    const life = await import('../../src/app/life'), ended: string[] = [];
    life.ownChart({ remove: () => ended.push('chart') }); life.ownTool({ destroy: () => ended.push('tool') });
    life.ownTool({ destroy: () => { throw new Error('destroyed with its pane') } });
    life.disposeLife(); expect(ended).toEqual(['tool', 'chart']);
    life.disposeLife(); expect(ended).toEqual(['tool', 'chart']);
  });

  it('leaves a list that outlives a build when the build ends (a tool\'s own, a hook\'s, a feed\'s)', async () => {
    // @ts-ignore node's own module (the test run is node; the Terminal has no node types)
    const { readdirSync, readFileSync, statSync } = await import('node:fs');
    // @ts-ignore
    const { join } = await import('node:path'), { fileURLToPath } = await import('node:url');
    const src = fileURLToPath(new URL('../../src', import.meta.url)), files: string[] = [];
    const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.ts$/.test(f)) files.push(p) } }; walk(src);
    let tools = 0, joined = 0;
    for (const f of files) for (const line of readFileSync(f, 'utf8').split('\n')) {
      for (const m of line.matchAll(/(.{0,8})new LibAny\.DrawingManager\(/g)) { tools++; expect(m[1], `${f}: a drawing tool not ended with its page (life.ts ownTool)`).toMatch(/ownTool\($/) }
      // a call that answers with "leave the list": inside a function (indented) its answer is kept, to be called at the end
      if (/(?:^|[\s.;(])(?:onReset|onCleared|onVersion|onSignedOut|drawingScope\.onChange|liveFeed\.on(?:Bars|State))\(/.test(line) && !/^\s*(?:export |import |\/\/|\*|on\w+\(fn)/.test(line)) {
        joined++; if (/^\s/.test(line)) expect(line, `${f}: joins a list of the page and never leaves it`).toMatch(/(?:const|let) \w+ = |onDispose\(/);
      }
    }
    expect(tools).toBe(1);                      // every drawing layer is made in one place (drawings.ts manager)
    expect(joined).toBeGreaterThan(3);
  });

  it('runs an animation frame of an ended life with its error kept quiet', async () => {
    const life = await import('../../src/app/life');
    let ran = 0;
    window.requestAnimationFrame(() => { ran++; throw new Error('chart is gone') });
    window.requestAnimationFrame(() => { ran++ });
    life.disposeLife();
    expect(() => frames.forEach(f => f(0))).not.toThrow();
    expect(ran).toBe(2);
    frames.length = 0;
    window.requestAnimationFrame(() => { throw new Error('a frame of the live build') });
    expect(() => frames[0](0)).toThrow('a frame of the live build');  // the current life's errors are not hidden
  });

  /* ERRORS M563 re-check: full screen on during a switch left html.ml-full (the Flow Timeline and the footer hidden, the
     button not pressed); every attribute a life put on <html> or <body> goes, as a reload leaves the page, whatever
     module wrote it, and only the embedding (edge-rail) is carried */
  it('puts <body> and <html> back as the page shipped them, carrying only the classes named', async () => {
    const life = await import('../../src/app/life');
    const root = document.documentElement as unknown as FakeEl, body = document.body as unknown as FakeEl;
    root.setAttribute('lang', 'en'); root.setAttribute('class', 'fit'); body.innerHTML = '<main>shipped</main>';
    life.shipPage();
    expect(life.pageShipped()).toBe(true);
    root.classList.add('edge-rail');                                   // boot: ?in=edge, or EDGE's hello (stats.ts)
    root.classList.add('ml-full'); root.classList.add('ind-filters-off'); root.classList.add('ind-narrow');
    root.setAttribute('style', '--ax-l: 120px; --ax-r: 64px;'); root.setAttribute('data-x', '1'); root.setAttribute('lang', 'id');
    root.classList.remove('fit');
    body.setAttribute('class', 'fi-mode locked-broker'); body.setAttribute('style', 'cursor: grab'); body.innerHTML = '<main>built</main>';
    life.restorePage(['edge-rail', 'not-on']);
    expect(Object.fromEntries(root.attributes.map(a => [a.name, a.value]))).toEqual({ lang:'en', class:'fit edge-rail' });
    expect(body.attributes).toEqual([]);
    expect(body.innerHTML).toBe('<main>shipped</main>');
    life.restorePage();                                                // nothing carried: exactly as shipped
    expect(Object.fromEntries(root.attributes.map(a => [a.name, a.value]))).toEqual({ lang:'en', class:'fit' });
  });

  it('is what a switch of timeframe or ticker builds on: <body> and <html> put back between the old build and the new one', async () => {
    // @ts-expect-error: the Terminal's tsconfig has no Node types; vitest runs in Node
    const { readFileSync } = await import('node:fs');
    const main = readFileSync(new URL('../../src/main.ts', import.meta.url), 'utf8');
    const sw = main.slice(main.indexOf('async function switchTo'));
    expect(main).toMatch(/trackLives\(\);\s*shipPage\(\);/);                    // kept before boot changes <html> (edge-rail)
    expect(sw).toMatch(/disposeLife\(\); liveCtx = null;\s*restorePage\(EMBEDDING\);/);
    expect(sw).not.toMatch(/document\.body\.(innerHTML|className)\s*=/);       // not <body> alone (the defect)
    expect(main).toMatch(/const EMBEDDING = \['edge-rail','ml-cell'\];/);
  });

  /* the class of the defect: a state on <html> a new part adds is decided here, rebuilt by the new life (put back as
     shipped, then set again by the part that owns it, as after a reload) or carried (EMBEDDING: learned at the page's
     load, which a switch does not have) */
  it('decides every state the page puts on <html>: rebuilt by the new life, or carried', async () => {
    // @ts-expect-error: the Terminal's tsconfig has no Node types; vitest runs in Node
    const { readdirSync, readFileSync, statSync } = await import('node:fs');
    // @ts-expect-error: the Terminal's tsconfig has no Node types; vitest runs in Node
    const { join } = await import('node:path');
    const src = new URL('../../src/', import.meta.url).pathname, found = new Set<string>();
    const walk = (d: string) => readdirSync(d).forEach(f => { const p = join(d, f); if (statSync(p).isDirectory()) walk(p);
      else if (/\.ts$/.test(f)) for (const m of readFileSync(p, 'utf8').matchAll(/documentElement\.(?:classList\.(?:add|remove|toggle)|style\.setProperty|setAttribute|dataset\.)\(?'([\w-]+)'/g)) found.add(m[1]) });
    walk(src);
    // the shared modules the Terminal loads that put a state on <html> (the smooth navigation's drag cursor)
    for (const m of readFileSync(join(src, '../../shared/smooth-nav.ts'), 'utf8').matchAll(/documentElement\.(?:classList\.(?:add|remove|toggle)|style\.setProperty|setAttribute|dataset\.)\(?'([\w-]+)'/g)) found.add(m[1]);
    const REBUILT: Record<string, string> = {
      'ml-full': 'full screen (ui/fullscreen.ts): set again from ml.full at every start (ERRORS M679), its panels stored as they were',
      'ind-filters-off': 'the indicator filters (drawings.ts): set again from ml.ind.filters at every start',
      'ind-narrow': 'the narrow legend (indicators.ts narrowCheck): measured again at every start',
      '--ax-l': 'the axis widths (flow.ts syncAxisWidths): set again at the first range change', '--ax-r': 'as --ax-l', '--lab-l': 'as --ax-l',
      'view-pending': 'shipped on <html> (ERRORS M1080): the page is not shown until the build has settled (app/firstView.ts); a build in place shows it in the same task',
      'view-failed': 'the first load failed (main.ts failed): the ticker and the timeframes shown with the message; a page that never built has no build in place',
      'fit': 'shipped on <html>; the fixture build alone removes it, and it never switches',
      'nav-grab': 'the cursor of a chart drag (shared/smooth-nav.ts, with nav-ns, nav-ew, nav-box-on): on for a held button only, off at its release',
      'mc-drag-v': 'the cursor of a drag of a border between charts (app/grid/coordinator.ts, with mc-drag-h; UD247): on for a held button only, off at its release',
      '--mc-w': "chart 1's cell width in a multi-chart Terminal (app/grid/coordinator.ts place, ERRORS M767): set again by the new life's grid (startGrid starts with an empty key, so its first place() writes it)"
    };
    const CARRIED = ['edge-rail', 'ml-cell'];         // ml-cell: a chart frame of a multi-chart Terminal (EXEC-TERMINAL-MULTICHART)
    expect([...found].sort()).toEqual([...Object.keys(REBUILT), ...CARRIED].sort());
    const main = readFileSync(join(src, 'main.ts'), 'utf8');
    expect(main).toContain(`const EMBEDDING = ${JSON.stringify(CARRIED).replace(/"/g, "'")};`);
    /* EXEC-TERMINAL-REFINE R25 (UD292): a page-long module's attribute on <html> (shared/focus-modality.ts, loaded before
       trackLives) is kept by restorePage (life.ts PAGE_ATTRS), as its listeners outlive every life */
    const life = await import('../../src/app/life');
    const fm = readFileSync(join(src, '../../shared/focus-modality.ts'), 'utf8');
    const attr = 'data-' + /MODALITY = '([\w-]+)'/.exec(fm)![1];
    expect(fm).toMatch(/root\.dataset\[MODALITY\]/);
    /* EXEC-MOBILE-LOOK stage 3: and who draws the page's head (shared/phone-head.ts, called once by app/phone.ts) */
    expect(readFileSync(join(src, '../../shared/phone-head.ts'), 'utf8')).toContain('root.dataset.head = ');
    expect(life.PAGE_ATTRS).toEqual([attr, 'data-head']);
    expect(main.indexOf("import '../../shared/focus-modality.ts';")).toBeGreaterThan(-1);
    expect(main.indexOf("import '../../shared/focus-modality.ts';")).toBeLessThan(main.indexOf('trackLives();'));
  });

  it('keeps the kind of the last input over a switch (R25: the keyboard ring stays keyboard-only)', async () => {
    const life = await import('../../src/app/life');
    const root = document.documentElement as unknown as FakeEl;
    for (const n of root.getAttributeNames()) root.removeAttribute(n);
    root.setAttribute('class', 'fit'); life.shipPage();
    root.setAttribute('data-modality', 'pointer'); root.setAttribute('data-x', '1');
    life.restorePage();
    expect(Object.fromEntries(root.attributes.map(a => [a.name, a.value]))).toEqual({ class:'fit', 'data-modality':'pointer' });
    root.removeAttribute('data-modality'); life.restorePage();         // none yet: none after
    expect(root.getAttribute('data-modality')).toBe(null);
  });
});

/* ERRORS M1193: a module that keeps an element of the page (a menu, a list made once) kept the one of the page that had ended: after
   a change of ticker or timeframe the element was not in the page, its listeners were gone, and nothing opened. Read from the
   code, so a new module is held to it too */
describe('a module that keeps an element of the page', () => {
  /** kept on purpose, with the reason */
  const OWN: Record<string, string> = { 'app/grid/index.ts':'a <style> in <head>, which the end of a life leaves', 'app/firstView.ts':'emptied when the first view settles',
    'app/perf.ts':'made again when it is no longer in the page (isConnected)' };
  it('lets it go when a life ends (onEveryDispose)', () => {
    const root = new URL('../../src/', import.meta.url), holds: string[] = [], bad: string[] = [];
    for (const f of (readdirSync(root, { recursive:true }) as string[]).filter(f => f.endsWith('.ts'))) { const src = readFileSync(new URL(f, root), 'utf8');
      const line = src.split('\n').find(l => /^(export )?(let|const) /.test(l) && /\b(HTML\w*Element|SVG\w*Element|Element)\b/.test(l) && !/=\s*(async\s*)?(<[^=]*>)?\([^)]*\)[^=]*=>|=\s*(async\s+)?\w+\s*=>/.test(l.replace(/\(\([^)]*\) => void\)/g, 'fn').replace(/\(\) => void/g, 'fn')));
      if (!line) continue; holds.push(f); if (!OWN[f] && !/^onEveryDispose\(/m.test(src)) bad.push(`${f}: ${line.trim().slice(0, 120)}`) }
    expect(holds).toEqual(expect.arrayContaining(['ui/boxMenu.ts', 'ui/brokerAdd.ts', 'app/cpHide.ts', 'app/alertPick.ts', 'ui/dialogs.ts', 'ui/floatwin.ts']));
    expect(bad).toEqual([]); expect(Object.keys(OWN).filter(f => !holds.includes(f))).toEqual([]);
  });
});
