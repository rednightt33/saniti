/* EXEC-TERMINAL-MULTICHART (lab): the arrangements as data (UD237, UD240: at most 4 charts, chart 1 top left) and the
   "Change interval" box's reading of what is typed (the user 2026-12-14: "kalau saya type 15 ... timeframe langsung
   switch ke 15 mins"). The browser check is verification/terminal_api/terminal_look/multichart_check.mjs. */
import { describe, expect, it } from 'vitest';
import { ARRANGEMENTS, MAX_CHARTS, cellsOf, count, icon } from '../../src/app/grid/arrange';
import { parseInterval, TF_LIST } from '../../src/app/grid/interval';
import { arrangementOf, gridOf, openGrid } from '../../src/app/grid/layoutGrid';
import { arrangement } from '../../src/app/grid/arrange';
import { CHARTS_KEY, MULTICHART, PENDING, lockOf, lockedArrangement, rightsOf, shownArrangement } from '../../src/app/grid/rights';

describe('arrangements', () => {
  it('13 of them, 1 to 4 charts, chart 1 at the top left of each', () => {
    expect(ARRANGEMENTS.length).toBe(13);
    expect(ARRANGEMENTS.map(count).sort()).toEqual([1, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4]);
    expect(Math.max(...ARRANGEMENTS.map(count))).toBe(MAX_CHARTS);
    expect(ARRANGEMENTS.every(a => a.m[0][0] === 0)).toBe(true);
  });
  for (const [W, H] of [[1039, 554], [520, 300], [1755, 781]]) it(`their charts tile ${W} × ${H}: no overlap, only the 1 px dividers left`, () => {
    for (const a of ARRANGEMENTS) {
      const cs = cellsOf(a, W, H), R = a.m.length, C = a.m[0].length, owner = new Int8Array(W * H).fill(-1);
      let overlap = 0;
      for (const c of cs) for (let y = c.y; y < c.y + c.h; y++) for (let x = c.x; x < c.x + c.w; x++) { if (owner[y * W + x] >= 0) overlap++; owner[y * W + x] = c.k }
      let free = 0; for (let i = 0; i < owner.length; i++) if (owner[i] < 0) free++;
      const inside = cs.every(c => c.x >= 0 && c.y >= 0 && c.x + c.w <= W && c.y + c.h <= H && Number.isInteger(c.w) && Number.isInteger(c.h));
      expect({ id:a.id, ks:cs.map(c => c.k), overlap, inside, dividersOnly:free <= (C - 1) * H + (R - 1) * W }).toEqual({ id:a.id, ks:[...Array(count(a)).keys()], overlap:0, inside:true, dividersOnly:true });
    }
  });
  it('the icon is 22 × 16, one frame, one line between two charts (UD238 option 1)', () => {
    for (const a of ARRANGEMENTS) { const s = icon(a); expect(s).toContain('width="22" height="16"'); expect(s.match(/<rect/g)!.length).toBe(1) }
    expect(icon(ARRANGEMENTS[0])).not.toContain('<path');
    expect((icon(ARRANGEMENTS.find(a => a.id === '4q')!).match(/[VH]/g) || []).length).toBe(4);
  });
});
describe('Change interval', () => {
  it('reads minutes, hours, days, weeks and months as the Terminal\'s timeframes', () => {
    expect(parseInterval('15')).toEqual({ tf:'15m', hint:'15 minutes' });
    expect(parseInterval('5')).toEqual({ tf:'5m', hint:'5 minutes' });
    expect(parseInterval('60')).toEqual({ tf:'1h', hint:'1 hour' });
    expect(parseInterval('240')).toEqual({ tf:'4h', hint:'4 hours' });
    expect(parseInterval('4h')).toEqual({ tf:'4h', hint:'4 hours' });
    expect(parseInterval('1d')).toEqual({ tf:'D', hint:'1 day' });
    expect(parseInterval('W')).toEqual({ tf:'W', hint:'1 week' });
    expect(parseInterval('1M')).toEqual({ tf:'M', hint:'1 month' });
    expect(Object.values({ a:'15', b:'60', c:'1d' }).every(v => TF_LIST.includes(parseInterval(v).tf!))).toBe(true);
  });
  it('says what it has no timeframe for', () => {
    expect(parseInterval('30')).toEqual({ hint:'30 minutes · not available' });
    expect(parseInterval('2h')).toEqual({ hint:'2 hours · not available' });
    expect(parseInterval('3d').tf).toBeUndefined();
    expect(parseInterval('x').tf).toBeUndefined();
    expect(parseInterval('')).toEqual({ hint:'' });
  });
});

/* step 1.5: the grid's part of a saved layout (src/app/grid/layoutGrid.ts; the server's shape: apps/edge-bff/app/layouts.py
   checked_grid, tests/test_layouts.py) */
describe('the grid in a saved layout', () => {
  const SYNC = { symbol:false, interval:true, crosshair:false, time:false, range:false };
  const T = ['BBRI', 'BBCA', 'IHSG', 'FR0100'];
  const state = (k: number) => ({ 'ml.tf':['D', '1h', '15m', 'W'][k] });
  const of = (id: string, max = false) => gridOf({ a:arrangement(id)!, max, sync:SYNC, ticker:k => T[k], state });
  it('every arrangement id starts with its number of charts (the server reads the number from it)', () => {
    expect(ARRANGEMENTS.filter(a => !new RegExp(`^${count(a)}[a-z]{0,3}$`).test(a.id)).map(a => a.id)).toEqual([]);
  });
  it('one chart has no grid; more charts hold the arrangement, Maximise, the switches, every ticker and the settings of charts 2-4', () => {
    expect(of('1')).toBeNull();
    expect(of('3l', true)).toEqual({ v:1, a:'3l', max:true, sync:SYNC,
      cells:{ '0':{ s:'BBRI' }, '1':{ s:'BBCA', state:{ 'ml.tf':'1h' } }, '2':{ s:'IHSG', state:{ 'ml.tf':'15m' } } } });
  });
  it('a ticker not known yet is left out, never sent as an empty text', () => {
    const g = gridOf({ a:arrangement('2h')!, max:false, sync:SYNC, ticker:() => '', state });
    expect(g!.cells).toEqual({ '0':{}, '1':{ state:{ 'ml.tf':'1h' } } });
  });
  it('opening a layout gives back what was saved', () => {
    const o = openGrid(of('4q', true), { ...SYNC, interval:false });
    expect({ a:o.a.id, max:o.max, sync:o.sync }).toEqual({ a:'4q', max:true, sync:SYNC });
    expect(o.tickers).toEqual({ 0:'BBRI', 1:'BBCA', 2:'IHSG', 3:'FR0100' });
    expect(o.states).toEqual({ 1:{ 'ml.tf':'1h' }, 2:{ 'ml.tf':'15m' }, 3:{ 'ml.tf':'W' } });
  });
  it('a layout of one chart opens as one chart with every switch off', () => {
    const o = openGrid(null, { ...SYNC, crosshair:true });
    expect({ a:o.a.id, max:o.max, sync:o.sync, tickers:o.tickers, states:o.states })
      .toEqual({ a:'1', max:false, sync:{ symbol:false, interval:false, crosshair:false, time:false, range:false }, tickers:{}, states:{} });
  });
  it('a switch the layout does not hold is off, one this page does not know is dropped, a chart without settings opens with none', () => {
    const o = openGrid({ v:1, a:'2v', sync:{ crosshair:true, drawings:true }, cells:{ '1':{ s:'bad ticker' } } }, SYNC);
    expect(o.sync).toEqual({ symbol:false, interval:false, crosshair:true, time:false, range:false });
    expect([o.tickers, o.states]).toEqual([{}, { 1:{} }]);
  });
  it('an arrangement this build does not know opens with as many charts, at most 4: no chart of the layout is dropped', () => {
    const g = (a: string) => ({ v:1 as const, a, cells:{} });
    expect([arrangementOf(g('3zz')), arrangementOf(g('2x')), arrangementOf(g('9z')), arrangementOf(g('x')), arrangementOf(null)].map(count)).toEqual([3, 2, 4, 1, 1]);
    expect(arrangementOf(g('4t')).id).toBe('4t');
  });
});

/* UD247 (the user 2026-12-14: "2A"): the borders between charts dragged, kept with the arrangement and in a saved layout */
import { bordersOf, cellsOf as cellsOf2, dragShares, MIN_TRACK_PX, shares, tracks } from '../../src/app/grid/arrange';
import { gridOf as gridOf2, openGrid as openGrid2, sizesOf } from '../../src/app/grid/layoutGrid';
import { arrangement as arr2 } from '../../src/app/grid/arrange';
describe('the borders between charts (UD247)', () => {
  it('equal shares draw the tracks as before (the last takes the rest)', () => {
    expect(tracks(1000, 2)).toEqual([[0, 499], [500, 500]]);
    expect(tracks(1000, 3)).toEqual([[0, 332], [333, 332], [666, 334]]);
    expect(tracks(1000, 3, [1 / 3, 1 / 3, 1 / 3])).toEqual(tracks(1000, 3));
  });
  it('a drag moves one border; the two charts beside it change, the others keep theirs, none under the minimum', () => {
    const f = dragShares(undefined, 3, 1002, 0, 200);                  // the border between columns 1 and 2 to 200 px
    const t = tracks(1002, 3, f);
    expect(t[0][1]).toBe(200); expect(t[2][1]).toBe(tracks(1002, 3)[2][1]);
    expect(f.reduce((a, x) => a + x, 0)).toBeCloseTo(1, 9);
    const g = dragShares(undefined, 2, 1001, 0, 5);                    // dragged past the left edge
    expect(tracks(1001, 2, g)[0][1]).toBe(MIN_TRACK_PX);
  });
  it('shares that do not fit the arrangement fall back to equal ones', () => {
    expect(shares([0.7, 0.3], 3)).toEqual([1 / 3, 1 / 3, 1 / 3]);
    expect(shares([0.7, 0.4], 2)).toEqual([0.5, 0.5]);
  });
  it('the borders of an arrangement follow its matrix: 3l has a full column border and a row border on the right only', () => {
    const b = bordersOf(arr2('3l')!, 1001, 601);
    expect(b.filter(x => x.axis === 'c').map(x => [x.x, x.h])).toEqual([[500, 301], [500, 300]]);
    expect(b.filter(x => x.axis === 'r').map(x => [x.x, x.y, x.w])).toEqual([[501, 300, 500]]);
    const cells = cellsOf2(arr2('3l')!, 1001, 601, { c:[0.3, 0.7] });
    expect(cells[0].w).toBe(Math.floor(1000 * 0.3)); expect(cells[1].x).toBe(cells[0].w + 1);
  });
  it('a layout keeps the dragged shares (rounded, adding up to 1) and opens with them; equal ones are not kept', () => {
    const a = arr2('2h')!;
    expect(sizesOf(a, { c:[0.30780346, 0.69219654] })).toEqual({ c:[0.3078, 0.6922] });
    expect(sizesOf(a, { c:[0.5, 0.5] })).toBeNull();
    const g = gridOf2({ a, max:false, sync:{}, ticker:() => 'BBRI', state:() => ({}), sizes:{ c:[0.25, 0.75] } })!;
    expect(g.sizes).toEqual({ c:[0.25, 0.75] });
    expect(openGrid2(g, {}).sizes).toEqual({ c:[0.25, 0.75] });
    expect(gridOf2({ a, max:false, sync:{}, ticker:() => 'BBRI', state:() => ({}) })!.sizes).toBeUndefined();
  });
});

/* EXEC-SYNC-15DES SY6 (the user 2026-12-16: "boleh", "A"): the grid by right, read from the account's access and never
   from a plan's name (app/grid/rights.ts). The browser check is multichart_rights_check.mjs. */
describe('the grid by right', () => {
  const acc = (capabilities: string[], limits: Record<string, unknown> = {}) => ({ capabilities, limits }) as any;
  it('no access sent (a server before the rights) and the admin\'s `*` hold four charts', () => {
    expect(rightsOf(null)).toEqual({ known:true, on:true, max:MAX_CHARTS });
    expect(rightsOf(acc(['*']))).toEqual({ known:true, on:true, max:MAX_CHARTS });
    expect(rightsOf(acc(['*'], { [CHARTS_KEY]:2 })).max).toBe(MAX_CHARTS);
  });
  it('without terminal.multichart: one chart, whatever number the plan names', () => {
    expect(rightsOf(acc(['terminal.view']))).toEqual({ known:true, on:false, max:1 });
    expect(rightsOf(acc(['terminal.view'], { [CHARTS_KEY]:4 }))).toEqual({ known:true, on:false, max:1 });
  });
  it('with it: the plan\'s number, held between 1 and the page\'s own four; no usable number is four', () => {
    const of = (n: unknown) => rightsOf(acc([MULTICHART], n === undefined ? {} : { [CHARTS_KEY]:n })).max;
    expect([of(4), of(2), of(1), of(9), of(0), of(-3), of(2.9), of(undefined), of('3'), of(NaN), of(null)]).toEqual([4, 2, 1, 4, 1, 1, 2, 4, 4, 4, 4]);
  });
  it('before the answer the page opens what is stored (ERRORS M703) and says the right is not known yet', () => {
    expect(PENDING).toEqual({ known:false, on:true, max:MAX_CHARTS });
  });
  it('an arrangement above the number is shown as one chart and is locked in the picker; the others are not', () => {
    const two = rightsOf(acc([MULTICHART], { [CHARTS_KEY]:2 }));
    for (const a of ARRANGEMENTS) {
      expect(lockedArrangement(a, two)).toBe(count(a) > 2);
      expect(shownArrangement(a, two)).toBe(count(a) > 2 ? ARRANGEMENTS[0] : a);
    }
    const none = rightsOf(acc([]));
    expect(ARRANGEMENTS.filter(a => !lockedArrangement(a, none))).toEqual([ARRANGEMENTS[0]]);
  });
  it('the box asked for names the right that is missing: the feature itself, or the number of charts', () => {
    expect(lockOf(rightsOf(acc([]))).id).toBe(MULTICHART);
    expect(lockOf(rightsOf(acc([MULTICHART], { [CHARTS_KEY]:2 }))).id).toBe(CHARTS_KEY);
  });
});

/* The check of 2026-12-23 (EXEC-REFINE-23DEC D17): an alert opened in a layout of several charts took chart 1's place and the next save wrote it
   over the layout; and a new workspace tab opened the layout's chart 2 on a new chart's defaults, saved the same way */
import { chartWith, tabTicker } from '../../../shared/alert-open';
import { layoutCell } from '../../src/app/grid/layoutGrid';
describe('an alert in a layout of several charts, and a new tab on it', () => {
  const g: any = { v:1, a:'2v', max:false, sync:{}, cells:{ 0:{ s:'TLKM' }, 1:{ s:'BBRI', state:{ 'ml.tf':'D' } }, 2:{ s:'ASII' } } };
  it('the first chart that shows the ticker shows the alert; none, or one chart: null', () => {
    expect(chartWith(g, 'BBRI')).toBe(1); expect(chartWith(g, 'TLKM')).toBe(0);
    expect(chartWith(g, 'ASII')).toBeNull();                               // a third cell of an arrangement of two is not on screen
    expect(chartWith(g, 'BBCA')).toBeNull(); expect(chartWith(null, 'BBRI')).toBeNull();
    expect(chartWith({ ...g, a:'1' }, 'BBRI')).toBeNull();
  });
  it('the tab an alert opens in: the layout\'s chart 1 when another chart of the open layout shows the ticker, else the alert\'s', () => {
    const L = 'lay_' + 'a'.repeat(32), ask = (ticker: string, layout: string | null = L) => ({ alert:'x', ticker, tf:'W', layout });
    const get = (grid: any, id = L) => (k: string) => k === 'ml.layout.active' ? JSON.stringify({ id, name:'Swing', revision:1 }) : k === 'ml.layout.gridbase' && grid ? JSON.stringify(grid) : null;
    expect(tabTicker(ask('BBRI'), get(g))).toBe('TLKM'); expect(tabTicker(ask('TLKM'), get(g))).toBe('TLKM');
    expect(tabTicker(ask('BBCA'), get(g))).toBe('BBCA'); expect(tabTicker(ask('BBRI'), get(null))).toBe('BBRI');
    expect(tabTicker(ask('BBRI'), get(g, 'lay_' + 'b'.repeat(32)))).toBe('BBRI'); expect(tabTicker(ask('BBRI', null), get(g))).toBe('BBRI');
    expect(tabTicker(ask('BBRI'), () => 'no json')).toBe('BBRI');
  });
  it('a chart\'s settings are read from the open layout\'s saved grid; anything else is none', () => {
    expect(layoutCell(JSON.stringify(g), 1)).toEqual({ 'ml.tf':'D' });
    expect(layoutCell(JSON.stringify(g), 0)).toBeNull(); expect(layoutCell(null, 1)).toBeNull(); expect(layoutCell('no json', 1)).toBeNull();
  });
});
