/* EXEC-REFINE-17DEC RF26 (UD463 A, the user 2026-12-18: "ok" to the settings dialogs as floating windows: no grey layer, moved
   by the title, the chart hoverable and zoomable while one is open, Ok, Cancel and Esc as now; the indicator, compared-asset
   and alert dialogs). One mechanism (src/ui/floatDialog.ts, app/draggable.ts keep 'all'); the browser check is look_check11
   "RF26" (a dialog dragged with the chart hovered, zoomed and dragged behind it). Here: the clamp that keeps the whole dialog in
   the window, what counts as a press outside, and that every dialog on the grey layer (.idlg-back) became one of them. */
// @ts-expect-error: the Terminal's tsconfig has no Node types; vitest runs in Node
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { clampShift } from '../../src/app/draggable';
import { CLICK_PX, isOutside } from '../../src/ui/floatDialog';

const ROOT = new URL('../../', import.meta.url);
const read = (p: string) => readFileSync(new URL(p, ROOT), 'utf8');
const files = (dir: string): string[] => readdirSync(new URL(dir, ROOT)).flatMap((n: string) => statSync(new URL(dir + n, ROOT)).isDirectory() ? files(dir + n + '/') : [dir + n]);

describe('RF26: the whole dialog stays in the window (draggable keep "all")', () => {
  const W = 1440, H = 900, w = 420, h = 720, left = (W - w) / 2, top = (H - h) / 2;      // a dialog centred by its layer
  it('a drag past any edge stops with the dialog whole inside', () => {
    expect(clampShift(2000, 2000, left, top, w, h, W, H, 'all')).toEqual([W - left - w, H - top - h]);
    expect(clampShift(-2000, -2000, left, top, w, h, W, H, 'all')).toEqual([-left, -top]);
    expect(clampShift(100, -20, left, top, w, h, W, H, 'all')).toEqual([100, -20]);   // inside: as dragged
  });
  it('after the window shrinks (or the dialog grows) it is pulled back in; one larger than the window keeps its title in view', () => {
    const [x, y] = clampShift(500, 90, left, top, w, h, 900, 760, 'all');      // moved right and down, then the window narrowed
    expect([left + x + w, top + y + h]).toEqual([900, 760]);
    expect(clampShift(500, 90, left, top, w, h, 400, 500, 'all')).toEqual([-left, -top]);
  });
  it('the other boxes moved by a header (the Indicators menu) keep their rule: 80 px of the header across, 40 px down', () => {
    expect(clampShift(2000, 2000, 100, 100, 300, 400, W, H)).toEqual([W - 80 - 100, H - 40 - 100]);
    expect(clampShift(-2000, -2000, 100, 100, 300, 400, W, H)).toEqual([80 - 100 - 300, -100]);
  });
});

/* a stand-in page: elements with parents, the document's body and root, z-index from a table */
const saved: Record<string, any> = {}, g = globalThis as any;
afterEach(() => { for (const [k, v] of Object.entries(saved)) g[k] = v });
function page() {
  const Z = new Map<any, string>();
  const doc: any = {}; const mk = (parent: any, z = 'auto') => { const el: any = { parentElement:parent, ownerDocument:doc, contains(t: any) { for (let n = t; n; n = n.parentElement) if (n === el) return true; return false } }; Z.set(el, z); return el };
  doc.documentElement = mk(null); doc.body = mk(doc.documentElement);
  saved.getComputedStyle = g.getComputedStyle; g.getComputedStyle = (el: any) => ({ zIndex:Z.get(el) ?? 'auto' });
  return { doc, mk };
}
describe('RF26: a press outside the dialog is a press on the page under it', () => {
  it('the chart, the toolbar, a right-panel window and the page itself are outside; the dialog and the layers above it are not', () => {
    const { doc, mk } = page();
    const host = mk(doc.body, '100'), dlg = mk(host), field = mk(dlg);
    const shell = mk(doc.body), canvas = mk(mk(mk(shell)));                   // the Terminal's page (main.shell > ... > canvas)
    const win = mk(doc.body, '55'), winBody = mk(win);                         // a floating window of the right panel (z 50-59)
    const list = mk(doc.body, '120'), opt = mk(list);                          // the dialog's open list (.cs-pop, .al-pop)
    const search = mk(doc.body, '110');                                        // its ticker search (.gp-backdrop)
    expect([isOutside(host, field), isOutside(host, dlg)]).toEqual([false, false]);
    expect([isOutside(host, canvas), isOutside(host, winBody), isOutside(host, doc.body), isOutside(host, doc.documentElement)]).toEqual([true, true, true, true]);
    expect([isOutside(host, opt), isOutside(host, search), isOutside(host, null)]).toEqual([false, false, false]);
  });
  it('a click is a press and a release in place: farther than a few pixels it is a drag of the chart', () => { expect(CLICK_PX).toBe(4) });
});

describe('RF26: every dialog on the old grey layer floats, none is aria-modal', () => {
  const src = files('src/').filter(f => /\.ts$/.test(f) && !f.startsWith('src/calc/')).map(f => [f, read(f)] as const);
  it('each place that makes an .idlg-back dialog makes it a floating dialog and ends it on close', () => {
    const makers = src.filter(([, t]) => /className = 'idlg-back/.test(t)).map(([f]) => f).sort();
    expect(makers).toEqual(['src/app/alertDialog.ts', 'src/app/assets.ts', 'src/app/indicators.ts']);
    for (const [f, t] of src.filter(([f]) => makers.includes(f))) {
      expect(t, f).toMatch(/floatDialog\(back, \{/);
      expect(t, f).toMatch(/unfloat\(\)/);
      expect(t, f).not.toMatch(/class="idlg[^"]*" role="dialog" aria-modal/);
      expect(t, f).not.toMatch(/e\.target === back|t === back/);              // no click on a grey layer is read any more
    }
  });
  it('the floating layer lets the pointer through and gives the dialog an edge; the modal boxes keep their grey layer', () => {
    const css = read('src/styles/terminal.css');
    expect(css).toMatch(/\.idlg-back\.idlg-float\{background:none;pointer-events:none\}/);
    expect(css).toMatch(/\.idlg-back\.idlg-float > \.idlg\{pointer-events:auto;box-shadow:0 0 0 1px var\(--border\),var\(--shadow-lg\)\}/);
    expect(read('src/ui/dialogs.ts')).toMatch(/role="dialog" aria-modal="true"/);   // a name or a confirmation stays modal
  });
});
