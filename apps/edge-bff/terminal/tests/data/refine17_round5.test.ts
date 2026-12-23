/* EXEC-REFINE-17DEC round 5 (the user's answers and reports of 2026-12-19), the Terminal's items:
   - RF35: a pick of a period on the chart steps aside every floating surface over the chart (src/ui/aside.ts), derived from
     the mark their constructors set, never from a list of callers; no caller hides anything itself;
   - RF38: a broker picked anywhere becomes the one locked broker of Broker inventory (src/app/invSpot.ts lockOnly);
   - RF34 (UD487 C): the Broker inventory window's default view starts at the first session with a daily close;
   - UD496 B: the Flow Timeline folds by itself under 700 px, never while pinned (src/data/flowFold.ts, per browser);
   - UD491 B: the Terminal's own Statistics opener inside EDGE; M964: Search markets' icon in the middle of its squeezed box.
   The browser steps are look_check11.mjs "round 5". */
// @ts-expect-error: the Terminal's tsconfig has no Node types; vitest runs in Node
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ASIDE_MARK, FLOAT_MARK, overlaps, stepAside, type SurfaceEl } from '../../src/ui/aside';
import { lockKeys, lockOnly, lockSet, lockToggle, onLock } from '../../src/app/invSpot';
import { homeSpan, rightRoom, sessionPrices } from '../../src/data/invWindow';
import { FOLD_BELOW, PIN_KEY, startsFolded } from '../../src/data/flowFold';

const ROOT = new URL('../../', import.meta.url);
const read = (p: string) => readFileSync(new URL(p, ROOT), 'utf8');
const files = (dir: string): string[] => readdirSync(new URL(dir, ROOT)).flatMap((n: string) => statSync(new URL(dir + n, ROOT)).isDirectory() ? files(dir + n + '/') : [dir + n]);

/* ---------------------------------------------------------------- RF35 ---------------------------------------------- */
/** a stand-in element: its box, its attributes, the children a selector names */
function el(box: [number, number, number, number] | null, kids: Record<string, SurfaceEl> = {}, mark = ''): SurfaceEl & { attrs: Map<string, string> } {
  const attrs = new Map<string, string>([[FLOAT_MARK, mark]]);
  const [l, t, w, h] = box || [0, 0, 0, 0];
  return { attrs, getAttribute:n => attrs.get(n) ?? null, hasAttribute:n => attrs.has(n), setAttribute:(n, v) => { attrs.set(n, v) }, removeAttribute:n => { attrs.delete(n) },
    getBoundingClientRect:() => ({ left:l, top:t, right:l + w, bottom:t + h, width:w, height:h }), querySelector:s => kids[s] || null };
}
const CHART = { left:0, top:46, right:1100, bottom:620 };                 // the chart's wrap

describe('RF35: what steps aside for a pick on the chart', () => {
  it('two boxes overlap only by more than a pixel on both axes (side by side, edge to edge, they do not)', () => {
    expect(overlaps(CHART, { left:1100, top:0, right:1440, bottom:900 })).toBe(false);          // the right panel beside the chart
    expect(overlaps(CHART, { left:1099.5, top:0, right:1440, bottom:900 })).toBe(false);        // a subpixel seam
    expect(overlaps(CHART, { left:700, top:200, right:1340, bottom:660 })).toBe(true);          // a pop-out window over it
    expect(overlaps(CHART, { left:200, top:0, right:600, bottom:46 })).toBe(false);             // the toolbar above it
  });
  it('a window over the chart, the dialog inside a full-page host and the drawer step aside; one beside the chart or hidden does not', () => {
    const win = el([700, 200, 640, 460]);                                    // Top brokers over the chart's right half
    const side = el([1100, 46, 340, 700]);                                   // the right panel in its column (not the drawer)
    const hidden = el(null);                                                 // a closed dialog's host (display:none: 0 x 0)
    const dlgBox = el([300, 120, 420, 600]), host = el([0, 0, 1440, 900], { '.idlg':dlgBox }, '.idlg');
    const farHost = el([0, 0, 1440, 900], { '.idlg':el([1150, 100, 280, 500]) }, '.idlg');     // its dialog over the right panel only
    const drawer = el([1080, 46, 360, 854]);                                 // the drawer over the chart's right edge (1100 px)
    const back = stepAside(CHART, [win, side, hidden, host, farHost, drawer]);
    expect([win, side, hidden, host, farHost, drawer].map(s => s.hasAttribute(ASIDE_MARK))).toEqual([true, false, false, true, false, true]);
    back();
    expect([win, side, hidden, host, farHost, drawer].some(s => s.hasAttribute(ASIDE_MARK))).toBe(false);
  });
  it('the way back brings back exactly what that pick moved (a surface already aside is left to the pick that moved it)', () => {
    const a = el([100, 100, 300, 300]), b = el([500, 100, 300, 300]);
    b.setAttribute(ASIDE_MARK, '');
    const back = stepAside(CHART, [a, b]);
    back();
    expect([a.hasAttribute(ASIDE_MARK), b.hasAttribute(ASIDE_MARK)]).toEqual([false, true]);
  });
  it('a host whose box child is gone (its dialog not drawn) is not moved', () => {
    const host = el([0, 0, 1440, 900], {}, '.idlg');
    stepAside(CHART, [host]);
    expect(host.hasAttribute(ASIDE_MARK)).toBe(false);
  });
  it('the picker names no surface: it reads the mark (no window, dialog, calendar, drawer or box class in rangeSelect.ts)', () => {
    const src = read('src/app/rangeSelect.ts').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
    expect(src).toContain('stepAside(');
    expect(src).toMatch(/\[\$\{FLOAT_MARK\}\]/);
    for (const cls of ['.fw', '.idlg', '.rc-pop', 'brokerPanel', '.ind-box', 'rp-drawer', 'fw-dim']) expect(src.includes(cls), cls).toBe(false);
    // Esc is the pick's alone: on the window, in the capture phase, before a stepped-aside dialog's own Esc
    expect(src).toMatch(/addEventListener\('keydown', key, true\)/);
    expect(src).toMatch(/stopImmediatePropagation\(\)/);
  });
  it('no caller of the pick hides or brings back anything itself (the one way: the picker\'s)', () => {
    const calls = files('src/').filter(f => /\.ts$/.test(f) && f !== 'src/app/rangeSelect.ts').flatMap(f => {
      const lines = read(f).split('\n');
      return lines.flatMap((l, i) => l.includes('selectRangeOnChart(') ? [[f, lines.slice(Math.max(0, i - 3), i + 2).join('\n')] as const] : []);
    });
    expect(calls.length).toBeGreaterThanOrEqual(6);           // popout, the panel's Custom, Alt+B, the box, the legend icon, a date field
    for (const [f, near] of calls) expect(/\.hidden\s*=\s*(true|false)|style\.(visibility|display)\s*=/.test(near), `${f}: ${near}`).toBe(false);
  });
  it('each floating surface\'s constructor marks itself: a window and its dim, a floating dialog, the calendar, the drawer, an indicator\'s box', () => {
    const marked = (f: string, near: RegExp) => { const s = read(f); return s.includes('markFloating(') && near.test(s) };
    expect(marked('src/ui/floatwin.ts', /el\.className = 'fw'[\s\S]{0,200}markFloating\(el\)/)).toBe(true);
    expect(marked('src/ui/floatwin.ts', /className = 'fw-dim'[^\n]*markFloating\(dim\)/)).toBe(true);
    expect(marked('src/ui/floatDialog.ts', /markFloating\(host, '\.idlg'\)/)).toBe(true);
    expect(marked('src/ui/calendar.ts', /markFloating\(pop\)/)).toBe(true);
    expect(marked('src/app/broker.ts', /markFloating\(rpAside\)/)).toBe(true);
    expect(marked('src/app/indicators.ts', /className = 'ind-box'[^\n]*\n\s*markFloating\(el\)/)).toBe(true);
    // a stepped-aside surface's own outside rule waits (the press on the chart is the pick's), and the page draws it not
    expect(read('src/ui/floatDialog.ts')).toMatch(/host\.hidden \|\| isAside\(host\)/);
    expect(read('src/ui/calendar.ts')).toMatch(/!pop\.hasAttribute\(ASIDE_MARK\)/);
    expect(read('src/app/broker.ts')).toMatch(/rp-drawer'\) && !isAside\(rpAside\)/);
    expect(read('src/styles/terminal.css')).toMatch(/\[data-aside\],\[data-aside\] \*\{visibility:hidden!important;pointer-events:none!important\}/);
  });
});

/* ---------------------------------------------------------------- RF38 ---------------------------------------------- */
describe('RF38: a picked broker is the one locked broker of Broker inventory', () => {
  it('a pick locks it alone; a second pick of it keeps it (a pick never releases); another pick moves the lock', () => {
    lockSet([]);
    let told = 0; const off = onLock(() => { told++ });
    lockToggle('AK', false); lockToggle('BK', true);                         // the user's own lock: AK and BK (Ctrl+click)
    told = 0;
    lockOnly('YP');
    expect([...lockKeys()]).toEqual(['YP']); expect(told).toBe(1);
    lockOnly('YP');
    expect([...lockKeys()]).toEqual(['YP']); expect(told).toBe(1);           // nothing changed, nobody told
    lockOnly('KZ');
    expect([...lockKeys()]).toEqual(['KZ']);
    off();
  });
  it('a click on the locked chip still releases it (the chip\'s rule, RF11), unlike a pick', () => {
    lockOnly('AK'); lockToggle('AK', false);
    expect(lockKeys().size).toBe(0);
  });
  it('undo of a pick gives back the lock it replaced (lockSet), a window line\'s side keys included', () => {
    lockSet(['AK·F', 'BK']); const was = [...lockKeys()];
    lockOnly('YP'); lockSet(was);
    expect([...lockKeys()].sort()).toEqual(['AK·F', 'BK']);
  });
  it('every pick path goes through brokerShared.pick, which locks (broker.ts); undo restores the lock with the list', () => {
    const src = read('src/app/broker.ts');
    const pick = src.slice(src.indexOf('pick(b, line = false){'), src.indexOf('listen:fn'));
    expect(pick).toMatch(/lockWas = \[\.\.\.lockKeys\(\)\]/);
    expect(pick).toMatch(/lockOnly\(b\); redraw\(\)/);
    expect(pick).toMatch(/if\(codes === before\) lockSet\(lockWas\); else lockOnly\(b\)/);
    // the callers: the panel's sections, the pop-out windows, a legend box's broker, Inst vs Retail
    for (const [f, re] of [['src/app/broker.ts', /brokerShared!?\.pick\(b[,)]/], ['src/app/popout.ts', /S\.pick\(/], ['src/app/indicators.ts', /brokerShared\?\.pick\(/], ['src/app/instRetail.ts', /\.pick\(/]] as const)
      expect(re.test(read(f)), f).toBe(true);
  });
});

/* ---------------------------------------------------------------- RF34 ---------------------------------------------- */
describe('RF34 (UD487 C): the Broker inventory window starts where the daily close starts', () => {
  const N = 2600, bw = 60, pw = 1200;
  it('the close starting later: the view starts at its first session, the room after the last as before (over the sessions shown)', () => {
    const [x0, x1] = homeSpan(N, 490, bw, pw);
    expect(x0).toBe(490);
    expect(x1).toBe(N - 1 + rightRoom(N - 490, bw, pw));
  });
  it('the close there from the first session, or no close at all: the whole range', () => {
    expect(homeSpan(N, 0, bw, pw)).toEqual([0, N - 1 + rightRoom(N, bw, pw)]);
    expect(homeSpan(N, -1, bw, pw)).toEqual([0, N - 1 + rightRoom(N, bw, pw)]);
    expect(homeSpan(N, N + 5, bw, pw)[0]).toBe(0);                          // a first past the data (never read so): the whole range
  });
  it('a stock whose broker data starts after its price: the first broker session has a close, the view starts at 0', () => {
    const bd = ['2021-03-01', '2021-03-02', '2021-03-03', '2021-03-04'];
    const src = { d:['2020-01-02', '2020-01-03', ...bd], c:[100, 101, 102, 103, 104, 105] };
    const p = sessionPrices(bd, src);
    expect(p.first).toBe(0);
    expect(homeSpan(bd.length, p.first, bw, pw)[0]).toBe(0);
  });
  it('broker data from 2016, the daily close from 2018 (ANTM\'s case, made up): the view starts at the first close', () => {
    const bd = Array.from({ length:30 }, (_, k) => `2016-01-${String(k + 1).padStart(2, '0')}`).concat(['2018-01-02', '2018-01-03', '2018-01-04']);
    const p = sessionPrices(bd, { d:['2018-01-02', '2018-01-03', '2018-01-04'], c:[2000, 2010, 2020] });
    expect(p.first).toBe(30);
    expect(homeSpan(bd.length, p.first, bw, pw)[0]).toBe(30);
  });
  it('no year in the code: the start is the data\'s', () => {
    const src = read('src/data/invWindow.ts'), fn = src.slice(src.indexOf('export function homeSpan'), src.indexOf('export const pickView'));
    expect(/20\d\d/.test(fn)).toBe(false);
  });
});

/* ---------------------------------------------------------------- UD496 B ------------------------------------------- */
describe('UD496 B: the Flow Timeline folds by itself under 700 px, never while pinned', () => {
  it('700 px of the frame is the line; the user\'s own choice always wins', () => {
    expect(FOLD_BELOW).toBe(700);
    expect(startsFolded(null, false, true, 657)).toBe(true);                // a 14" laptop's frame with the tabs hidden (RF30)
    expect(startsFolded(null, false, true, 699)).toBe(true);
    expect(startsFolded(null, false, true, 700)).toBe(false);
    expect(startsFolded(null, false, true, 760)).toBe(false);
    expect(startsFolded('0', false, true, 600)).toBe(false);                // the user opened it
    expect(startsFolded('1', false, true, 900)).toBe(true);                 // the user folded it
    expect(startsFolded(null, false, false, 600)).toBe(false);              // a page not fitted to its frame
  });
  it('pinned it never folds by itself; the user\'s own fold still holds', () => {
    expect(startsFolded(null, true, true, 600)).toBe(false);
    expect(startsFolded('1', true, true, 600)).toBe(true);
  });
  it('the pin is the browser\'s (not a layout setting) and registered as such', () => {
    expect(PIN_KEY).toBe('ml.flow.pin');
    expect(read('src/app/layouts.ts')).toMatch(/'ml\.flow\.pin',/);
    expect(read('../shared/edge-session.ts')).toMatch(/\{ key:'ml\.flow\.pin', match:'exact', area:'local', kind:'browser'/);
    expect(read('index.html')).toMatch(/id="flowPin"[^>]*aria-pressed=/);
  });
});

/* ---------------------------------------------------------------- UD491 B, M964 ------------------------------------- */
describe('UD491 B and M964', () => {
  it('the Statistics opener is in the toolbar, shown inside EDGE only, and works the panel\'s own buttons', () => {
    expect(read('index.html')).toMatch(/<header class="tvbar"[^>]*>\s*<!--[\s\S]*?-->\s*<button class="tool-btn st-open" id="statsOpen"[^>]*aria-controls="statsPanel" aria-expanded=/);
    const css = read('src/styles/terminal.css');
    expect(css).toMatch(/\.st-open\{display:none\}/);
    expect(css).toMatch(/html\.edge-rail \.st-open\{display:grid;[^}]*left:5\.5px;top:8px;width:30px;height:30px/);
    expect(read('src/app/stats.ts')).toMatch(/\$\('statsExpand'\) : \$\('statsCollapse'\)\)\.click\(\)/);
  });
  it('Search markets squeezed to its icon draws the icon alone, moved by half the paddings\' difference', () => {
    const css = read('src/styles/terminal.css');
    expect(css).toMatch(/container:mk-search \/ inline-size/);
    /* EXEC-REFINE-23DEC D14: narrower, first the shortcut goes, then "markets"; the icon alone under 90 px, so "Search" is never cut */
    expect(css).toMatch(/@container mk-search \(max-width: 188px\)\{ \.mk-search kbd\{display:none\} \}/);
    expect(css).toMatch(/@container mk-search \(max-width: 138px\)\{ \.mk-search span i\{display:none\} \}/);
    expect(css).toMatch(/@container mk-search \(max-width: 90px\)\{\s*\.mk-search span,\.mk-search kbd\{display:none\}\s*\.mk-search svg\{margin-inline:auto;translate:calc\(\(var\(--mk-pr\) - var\(--mk-pl\)\) \/ 2\) 0\}/);
  });
});
