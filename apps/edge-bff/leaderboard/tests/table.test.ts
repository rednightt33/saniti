/* EXEC-LEADERBOARD, check C1207 (2026-12-07), the tables' fixes (src/table.ts, src/focus.ts) on their pure parts; the
   browser look check (tests/look/check.mjs K1-K3, L1, R1) runs them in the page at 1440, 1280 and 390 px.
   - F01: a table draws the rows of the part of its box on screen, at a narrow height (the phone's 520 px box) and when the
     box grew with its rows inside a scrolling window (the defect: the first 31 rows only, then every row on a sort);
   - D04, E03, F05: a scroll keeps the rows still in range as the same nodes, so Tab walks every row of every length of
     table with the focused row never drawn anew, and Tab from the last drawn row draws the next first;
   - D01, D02, E04, F09: the column widths: never narrower than a figure or a header, headers wrap before a table
     scrolls sideways, names and sectors shrink only when that makes the table fit;
   - D05: a redraw puts the focus back on the control drawn in place of the focused one. */
import { afterEach, describe, expect, it } from 'vitest';
import { fitCols, rowPlan, tabGrow, viewRows, type Fit } from '../src/table.ts';
import { focusKey, keepFocus } from '../src/focus.ts';
import { vRange } from '../src/model.ts';

const ROW = 40;
/** the rows a table draws for a view: viewRows and paint's margin of 10 */
const drawnAt = (st: number, h: number, top: number, screen: number, n: number): [number, number] => { const [a, b] = viewRows(st, h, top, screen, ROW, n); return [Math.max(0, a - 10), Math.min(n, b + 10)] };

describe('C1207-F01: the rows drawn are those on screen, at a narrow height too', () => {
  it('a 520 px box (the phone layout) that scrolls itself: every row in view is drawn at every scroll, to the last row', () => {
    for (const n of [40, 211, 455, 1706]) {
      const max = Math.max(0, n * ROW - 520);
      for (let st = 0; st <= max; st += 97) {
        const [A, B] = drawnAt(st, 520, 300, 844, n), first = Math.floor(st / ROW), last = Math.min(n, Math.ceil((st + 520) / ROW));
        expect(A).toBeLessThanOrEqual(first); expect(B).toBeGreaterThanOrEqual(last);
        expect(B - A).toBeLessThanOrEqual(13 + 2 * 30 + 2);                   // a window of rows, not the whole table
      }
      expect(drawnAt(max, 520, 300, 844, n)[1]).toBe(n);                       // the end reaches the last row
    }
  });
  it('a box that grew with its rows inside a scrolling window (the defect\'s layout): the rows on screen are drawn, few of them', () => {
    const n = 1706, h = n * ROW;                                               // the box as tall as its rows: it never scrolls itself
    for (let y = 0; y <= h; y += 251) {
      const top = 300 - y, [A, B] = drawnAt(0, h, top, 844, n);
      const first = Math.max(0, Math.floor(-top / ROW)), last = Math.min(n, Math.ceil((844 - top) / ROW));
      if (first < n) { expect(A).toBeLessThanOrEqual(first); expect(B).toBeGreaterThanOrEqual(last) }
      expect(B - A).toBeLessThanOrEqual(Math.ceil(844 / ROW) + 2 * 30 + 2);
    }
    // the defect: the box's own scroll and height alone drew every row (a sort of 1706 rows: about 1 s) and, measured
    // before the rows came, only the first 31 of them
    expect(vRange(0, h, ROW, n)).toEqual([0, n]);
    expect(Math.min(n, vRange(0, 37, ROW, n)[1] + 10)).toBe(31);
  });
  it('a box on screen whole uses its own scroll; one below the screen draws the start of its rows', () => {
    expect(viewRows(400, 441, 200, 900, ROW, 455)).toEqual(vRange(400, 441, ROW, 455));
    expect(viewRows(0, 520, 1200, 900, ROW, 459)).toEqual([0, 20]);
  });
});

describe('C1207-D04, E03, F05: Tab walks every row; the focused row is never drawn anew', () => {
  /** Tab from the first row to the last (or back), the browser scrolling each focused row into view and the table drawing
      its range after each scroll, as table.ts's keydown and paint do */
  function walk(n: number, h: number, back = false) {
    let st = back ? Math.max(0, n * ROW - h) : 0, drawn = drawnAt(st, h, 200, 900, n), f = back ? n - 1 : 0, redrawn = 0;
    const kept = (A: number, B: number) => { const p = rowPlan(drawn[0], drawn[1], A, B); if (p.all) redrawn++; else expect(f >= p.keep[0] && f < p.keep[1]).toBe(true); drawn = [A, B] };
    for (let step = 0; step < n - 1; step++) {
      const g = tabGrow(f, drawn, n, back);                                     // the keydown, before the focus moves
      if (g) kept(g[0], g[1]);
      f += back ? -1 : 1;
      expect(f >= drawn[0] && f < drawn[1]).toBe(true);                         // the next row is there to take the focus
      const top = f * ROW;                                                      // the browser scrolls it into view
      if (top + ROW > st + h) st = top + ROW - h; if (top < st) st = top;
      const [a, b] = viewRows(st, h, 200, 900, ROW, n);                         // the scroll: paint, not forced
      if (!(a >= drawn[0] && b <= drawn[1])) kept(Math.max(0, a - 10), Math.min(n, b + 10));
    }
    return redrawn;
  }
  for (const n of [42, 211, 455, 1706]) for (const h of [441, 520, 678]) {
    it(`${n} rows in a ${h} px box, forward and back`, () => { expect(walk(n, h)).toBe(0); expect(walk(n, h, true)).toBe(0) });
  }
  it('a plan keeps the rows of both ranges and adds only the ends; a new order or no overlap draws all', () => {
    expect(rowPlan(0, 43, 13, 66)).toEqual({ all: false, keep: [13, 43], dropFront: 13, dropBack: 0, addFront: null, addBack: [43, 66] });
    expect(rowPlan(100, 160, 80, 140)).toEqual({ all: false, keep: [100, 140], dropFront: 0, dropBack: 20, addFront: [80, 100], addBack: null });
    expect(rowPlan(0, 43, 13, 66, true).all).toBe(true);
    expect(rowPlan(0, 43, 500, 560).all).toBe(true);
    expect(rowPlan(0, 0, 0, 30).all).toBe(true);
  });
  it('Tab from the last drawn row draws the next rows first; from the table\'s last row nothing (the window\'s Tab cycle wraps)', () => {
    expect(tabGrow(42, [0, 43], 1706, false)).toEqual([0, 63]);
    expect(tabGrow(41, [0, 43], 1706, false)).toBeNull();
    expect(tabGrow(1705, [1680, 1706], 1706, false)).toBeNull();
    expect(tabGrow(30, [30, 80], 1706, true)).toEqual([10, 80]);
    expect(tabGrow(0, [0, 43], 1706, true)).toBeNull();
  });
});

describe('C1207-D01, D02, E04, F09: column widths from the content', () => {
  const col = (o: Partial<Fit> & { body: number; head: number }): Fit => ({ spec: 90, headMin: o.head, ...o });
  it('when the table fits, every column is as wide as its header and its widest figure; nothing wraps', () => {
    const r = fitCols([col({ head: 60, body: 70 }), col({ head: 110, body: 62 }), col({ head: 40, body: 40, hid: true })], 500);
    expect(r.w).toEqual([70, 110, 0]); expect(r.wrap).toEqual([false, false, false]);
  });
  it('a figure is never cut: a 60 px return column holding "+15.8%" (the defect) gets its own width', () => {
    expect(fitCols([col({ spec: 60, head: 49, body: 64 })], 748).w).toEqual([64]);
  });
  it('over the box: the headers wrap, two lines first, the widest gain first, never below a figure or a word', () => {
    const cs = [col({ head: 160, headTwo: 95, headMin: 70, body: 85 }), col({ head: 120, headTwo: 75, headMin: 60, body: 62 }), col({ head: 66, body: 66 })];
    const r = fitCols(cs, 260);
    expect(r.w.reduce((s, x) => s + x, 0)).toBeLessThanOrEqual(260);
    expect(r.wrap).toEqual([true, true, false]);
    cs.forEach((c, i) => { expect(r.w[i]).toBeGreaterThanOrEqual(Math.max(c.body, c.headMin)) });
    const two = fitCols(cs, 236);                                               // two lines are enough: no header goes to its longest word
    expect(two.w[0]).toBeGreaterThanOrEqual(95); expect(two.w[1]).toBeGreaterThanOrEqual(75);
  });
  it('names and sectors shrink (to 3/4) only when that makes the table fit; a table that scrolls anyway keeps them whole', () => {
    const cs = [col({ spec: 156, head: 113, headMin: 61, body: 139, cut: true }), col({ spec: 104, head: 71, headMin: 71, body: 160, cut: true }), col({ head: 300, body: 300 })];
    const fits = fitCols(cs, 520);                                              // 139 + 104 + 300 = 543: 23 px to find
    expect(fits.w.reduce((s, x) => s + x, 0)).toBe(520); expect(fits.w[2]).toBe(300);
    expect(fits.w[0]).toBeGreaterThanOrEqual(117); expect(fits.w[1]).toBeGreaterThanOrEqual(78);
    expect(fitCols(cs, 400).w).toEqual([139, 104, 300]);                      // cannot fit: the names stay, the table scrolls
  });
  it('a hidden sort key is 0 px wide and never wraps', () => {
    const r = fitCols([col({ head: 200, body: 200 }), col({ head: 62, body: 62, hid: true })], 100);
    expect(r.w[1]).toBe(0); expect(r.wrap[1]).toBe(false);
  });
});

/* a few nodes for focus.ts: tag, attributes, parent, focus, connected */
class El {
  attrs: Record<string, string>; parentElement: El | null = null; kids: El[] = []; isConnected = true; disabled = false; focused = false;
  constructor(public tagName: string, attrs: Record<string, string> = {}, public type = '') { this.attrs = attrs }
  add(...k: El[]) { for (const x of k) { x.parentElement = this; this.kids.push(x) } return this }
  hasAttribute(n: string) { return n in this.attrs }
  getAttribute(n: string) { return this.attrs[n] ?? null }
  contains(x: El | null): boolean { for (let e = x; e; e = e.parentElement) if (e === this) return true; return false }
  focus() { this.focused = true; (globalThis as any).document.activeElement = this }
}
describe('C1207-D05: a redraw keeps the focus on the control drawn in its place', () => {
  const saved = (globalThis as any).document;
  afterEach(() => { (globalThis as any).document = saved });
  const bar = () => { const b = new El('BUTTON', { 'data-v': 'D', class: 'on' }), tb = new El('DIV', { class: 'tb' }).add(new El('SPAN').add(new El('DIV', { 'data-f': 'inv', role: 'group' }).add(b))); return { tb, b } };
  it('names a control by its naming attributes and its ancestors\', never by a figure, a tooltip or a typed value', () => {
    const { tb, b } = bar();
    expect(focusKey(b as any, tb as any)).toBe('[data-f="inv"] button[data-v="D"]');
    const row = new El('TR', { 'data-t': 'BBCA', 'data-i': '5', 'data-tip': '<b>x</b>', style: 'height:40px' }), host = new El('DIV').add(new El('TBODY').add(row));
    expect(focusKey(row as any, host as any)).toBe('tr[data-i="5"][data-t="BBCA"]');
    const date = new El('INPUT', { 'data-cust': 'from', value: '2026-11-04' }, 'date'), tick = new El('INPUT', { value: 'AK' }, 'checkbox');
    expect(focusKey(date as any, new El('DIV').add(date) as any)).toBe('input[data-cust="from"]');
    expect(focusKey(tick as any, new El('DIV').add(tick) as any)).toBe('input[value="AK"]');
  });
  it('the filter bar drawn again: the focus goes to the new button of the same group and value (the defect: the page body)', () => {
    const { tb, b } = bar(), nb = new El('BUTTON', { 'data-v': 'D' });
    (globalThis as any).document = { activeElement: b };
    let asked = '';
    (tb as any).querySelector = (k: string) => { asked = k; return nb };
    keepFocus(tb as any, () => { b.isConnected = false });
    expect(asked).toBe('[data-f="inv"] button[data-v="D"]'); expect(nb.focused).toBe(true);
  });
  it('no control in its place, or a disabled one: the fallback takes the focus; a control not replaced keeps it', () => {
    const { tb, b } = bar(), fb = new El('BUTTON'), off = new El('BUTTON'); off.disabled = true;
    (globalThis as any).document = { activeElement: b };
    (tb as any).querySelector = () => off;
    keepFocus(tb as any, () => { b.isConnected = false }, () => fb as any);
    expect(fb.focused).toBe(true);
    const k = bar(), other = new El('BUTTON');
    (globalThis as any).document = { activeElement: k.b };
    (k.tb as any).querySelector = () => other;
    keepFocus(k.tb as any, () => {}, () => other as any);
    expect(other.focused).toBe(false);
  });
});

/* ERRORS M625: the columns are sized from the cells' text as the browser shows it; the "<" of a figure is text, not a tag */
import { htmlText } from '../../shared/html-text.ts';
describe('a cell\'s text for sizing (shared/html-text.ts)', () => {
  it('keeps the "<" of a figure and drops real tags', () => {
    expect(htmlText('<td class="down">−<0.1%</td>')).toBe('−<0.1%');
    expect(htmlText('<td>−&lt;0.1%</td>')).toBe('−<0.1%');
    expect(htmlText('<td><span class="secn">Transportation &amp; Logistic</span></td>')).toBe('Transportation & Logistic');
    expect(htmlText('<td><b>AK</b><!-- x --> <0.001×</td>')).toBe('AK <0.001×');
  });
});
