/* EXEC-REFINE-17DEC RF19 (the user 2026-12-17: "terminal blm sync across symbol, cek lagi fungsi sync across chart"): Sync
   Symbol and Sync Interval are a state the grid holds, not changes it passes on, and the grid's state is each workspace
   tab's own (src/app/grid/syncState.ts). The six paths of EXEC.md RF19 are each a case here; the browser check is
   verification/terminal_api/terminal_look/multichart_sync_check.mjs. */
import { describe, expect, it } from 'vitest';
import { asksFor, need, readGrid, startOf, tabOf, TABS_KEPT, writeGrid } from '../../src/app/grid/syncState';

const ON = { symbol:true, interval:true }, SYM = { symbol:true, interval:false }, IVL = { symbol:false, interval:true }, OFF = { symbol:false, interval:false };
const lead = { t:'BBRI', tf:'D' };

describe('a chart held to the lead (need)', () => {
  it('Symbol on: a chart on another ticker is asked for the lead\'s; Interval on: for its timeframe; both together', () => {
    expect(need(SYM, lead, { t:'ANTM', tf:'15m' })).toEqual({ t:'BBRI' });
    expect(need(IVL, lead, { t:'ANTM', tf:'15m' })).toEqual({ tf:'D' });
    expect(need(ON, lead, { t:'ANTM', tf:'15m' })).toEqual({ t:'BBRI', tf:'D' });
  });
  it('nothing when the switches are off, when the chart shows the lead already, or before the chart says what it shows', () => {
    expect(need(OFF, lead, { t:'ANTM', tf:'15m' })).toBeNull();
    expect(need(ON, lead, { t:'BBRI', tf:'D' })).toBeNull();
    expect(need(ON, lead, { t:'', tf:'' })).toBeNull();
    expect(need(ON, { t:'', tf:'' }, { t:'ANTM', tf:'1h' })).toBeNull();
  });
  it('a value asked for already is not asked again (its tries are not reset every tick)', () => {
    expect(need(ON, lead, { t:'ANTM', tf:'15m' }, { t:'BBRI', tf:'D' })).toBeNull();
    expect(need(ON, lead, { t:'ANTM', tf:'15m' }, { t:'BBRI' })).toEqual({ tf:'D' });
  });
  it('path 6: a value the chart failed to take for this lead is not asked again (the user was told); a new lead is', () => {
    expect(need(SYM, lead, { t:'ANTM', tf:'D' }, null, { t:'BBRI' })).toBeNull();
    expect(need(SYM, { t:'TLKM', tf:'D' }, { t:'ANTM', tf:'D' }, null, { t:'BBRI' })).toEqual({ t:'TLKM' });
  });
});

describe('every chart of the arrangement (asksFor)', () => {
  const charts = [{ k:0, t:'BBRI', tf:'D' }, { k:1, t:'ANTM', tf:'15m' }, { k:2, t:'BBRI', tf:'1h' }, { k:3, t:'TLKM', tf:'W' }];
  it('path 1, 2, 3: chart 1\'s ticker (the page opened, a ticker chosen there, a layout) reaches charts 2-4', () => {
    expect(asksFor(SYM, lead, charts, {}, {})).toEqual([{ k:1, w:{ t:'BBRI' } }, { k:3, w:{ t:'BBRI' } }]);
    expect(asksFor(IVL, lead, charts, {}, {})).toEqual([{ k:1, w:{ tf:'D' } }, { k:2, w:{ tf:'D' } }, { k:3, w:{ tf:'D' } }]);
  });
  it('a change in chart 2 is the lead: chart 1 is asked last (its ticker reloads the page), then nothing until it has taken it', () => {
    const l2 = { t:'ANTM', tf:'15m' };
    expect(asksFor(SYM, l2, charts, {}, {}).map(a => a.k)).toEqual([2, 3, 0]);
    expect(asksFor(SYM, l2, charts, { 0:{ t:'ANTM' } }, {})).toEqual([]);
  });
  it('path 6: a chart behind a maximised one is held too (the list is the arrangement, not the charts shown)', () => {
    expect(asksFor(SYM, lead, [{ k:0, t:'BBRI', tf:'D' }, { k:1, t:'ANTM', tf:'D' }], {}, {})).toEqual([{ k:1, w:{ t:'BBRI' } }]);
  });
  it('nothing with both switches off', () => expect(asksFor(OFF, lead, charts, {}, {})).toEqual([]));
});

describe('where a chart starts (startOf)', () => {
  it('path 4: a new chart, or one remembered on another ticker, starts on the lead\'s while Symbol is on', () => {
    expect(startOf(SYM, lead, { t:'ANTM', tf:'15m' }, { t:'BBRI', tf:'1h' })).toEqual({ t:'BBRI', tf:'15m' });
    expect(startOf(SYM, lead, {}, { t:'BBRI', tf:'1h' })).toEqual({ t:'BBRI', tf:'1h' });
  });
  it('Interval on: on the lead\'s timeframe; both off: its own, else a new chart\'s default', () => {
    expect(startOf(IVL, lead, { t:'ANTM', tf:'15m' }, { t:'BBRI', tf:'1h' })).toEqual({ t:'ANTM', tf:'D' });
    expect(startOf(OFF, lead, { t:'ANTM', tf:'15m' }, { t:'BBRI', tf:'1h' })).toEqual({ t:'ANTM', tf:'15m' });
    expect(startOf(OFF, lead, { t:null, tf:null }, { t:'BBRI', tf:'W' })).toEqual({ t:'BBRI', tf:'W' });
  });
});

describe('the grid\'s state per workspace tab (path 5)', () => {
  const g = (a: string, s = 'BBRI') => ({ a, active:0, max:false, sync:{ ...SYM, crosshair:false, time:false, range:false }, cells:{ 1:{ s } }, sizes:{} });
  it('two tabs keep their own state: the last tab to write no longer wins', () => {
    let raw = writeGrid(null, 't1', g('2h', 'BBRI'), 1);
    raw = writeGrid(raw, 't2', g('1', 'ANTM'), 2);
    expect(readGrid(raw, 't1')).toEqual(g('2h', 'BBRI'));
    expect(readGrid(raw, 't2')).toEqual(g('1', 'ANTM'));
  });
  it('the Terminal alone, and a tab that wrote nothing yet, open on the state written last (as before)', () => {
    const raw = writeGrid(writeGrid(null, 't1', g('2h'), 1), 't2', g('3h'), 2);
    expect(readGrid(raw, null)).toEqual(g('3h'));
    expect(readGrid(raw, 't9')).toEqual(g('3h'));
  });
  it('a value written before this change (no `tabs`) is read by every tab; the Terminal alone writes no `tabs`', () => {
    const old = JSON.stringify(g('4q'));
    expect(readGrid(old, 't1')).toEqual(g('4q'));
    expect(JSON.parse(writeGrid(old, null, g('2v'), 5))).toEqual(g('2v'));
  });
  it(`the ${TABS_KEPT} tabs written last are kept, the oldest go`, () => {
    let raw: string | null = null;
    for (let i = 1; i <= TABS_KEPT + 3; i++) raw = writeGrid(raw, `t${i}`, g('2h'), i);
    const tabs = Object.keys(JSON.parse(raw!).tabs);
    expect(tabs.length).toBe(TABS_KEPT);
    expect(tabs).not.toContain('t1'); expect(tabs).toContain(`t${TABS_KEPT + 3}`);
  });
  it('unreadable values read as none; a frame\'s tab id is taken only in the shell\'s form', () => {
    expect(readGrid('not json', 't1')).toBeNull(); expect(readGrid('[1]', null)).toBeNull(); expect(readGrid(null, null)).toBeNull();
    const el = (v: string | null) => ({ getAttribute:() => v });
    expect(tabOf(el('t3'))).toBe('t3'); expect(tabOf(el('t1z9'))).toBe('t1z9');
    expect(tabOf(el('__proto__'))).toBeNull(); expect(tabOf(el(''))).toBeNull(); expect(tabOf(el(null))).toBeNull(); expect(tabOf(null)).toBeNull();
  });
});
