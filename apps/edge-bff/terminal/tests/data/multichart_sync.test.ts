/* EXEC-REFINE-17DEC RF19 (the user 2026-12-17: "terminal blm sync across symbol, cek lagi fungsi sync across chart"): Sync
   Symbol and Sync Interval are a state the grid holds, not changes it passes on, and the grid's state is each workspace
   tab's own (src/app/grid/syncState.ts). The six paths of EXEC.md RF19 are each a case here; the browser check is
   verification/terminal_api/terminal_look/multichart_sync_check.mjs. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { asksFor, CELL_SPACE, cellSpace, droppedTabs, fromOf, handOverGrid, hasTab, need, readGrid, seedPlan, STARTED, startOf, tabOf, tabSpace, TABS_KEPT, writeGrid } from '../../src/app/grid/syncState';
import { dropTabSpaces, handOver, seedCell } from '../../src/app/grid/cell';
import { applyState, snapshotOf } from '../../src/app/layouts';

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

/* UD424 B (the user 2026-12-17, the table of UD421-UD432): the settings of charts 2-4 are each workspace tab's own
   (`mc.<tab>.<k>.`); the Terminal alone keeps the shared `mc.<k>.`; a tab's first read starts from the shared space (the
   keys a user already has are moved over, never lost); a tab's spaces go with its ml.grid entry. */
describe('UD424 B: the settings of charts 2-4 per workspace tab', () => {
  /* a browser's localStorage: the keys are the object's own (Object.keys(localStorage) as in a browser) */
  class Store { getItem(k: string) { return Object.prototype.hasOwnProperty.call(this, k) ? (this as any)[k] : null }
    setItem(k: string, v: string) { (this as any)[k] = String(v) } removeItem(k: string) { delete (this as any)[k] } }
  const ls = (init: Record<string, string> = {}) => { const st = new Store(); for (const [k, v] of Object.entries(init)) st.setItem(k, v); vi.stubGlobal('localStorage', st); return st };
  const own = (st: Store) => Object.fromEntries(Object.keys(st).sort().map(k => [k, st.getItem(k)]));
  afterEach(() => { vi.unstubAllGlobals() });
  /* what a user has before this change: charts 2 and 3 set up in the shared space */
  const SHARED = { 'mc.1.ml.ind.v1':'[{"def":"RSI"}]', 'mc.1.ml.tf':'1h', 'mc.1.ml.chart.style':'line', 'mc.2.ml.tf':'W', 'ml.symbol':'BBRI', 'ml.tf':'D' };

  it('the key of chart k: `mc.<tab>.<k>.` in a workspace tab, `mc.<k>.` with the Terminal alone (or a tab id not in the shell\'s form)', () => {
    expect([1, 2, 3].map(k => cellSpace(k))).toEqual(['mc.1.', 'mc.2.', 'mc.3.']);
    expect([1, 2, 3].map(k => cellSpace(k, 't3'))).toEqual(['mc.t3.1.', 'mc.t3.2.', 'mc.t3.3.']);
    expect(cellSpace(1, 't1z9')).toBe('mc.t1z9.1.');
    for (const bad of [null, '', 'x1', 'T1', '__proto__', 't1.2']) expect(cellSpace(2, bad)).toBe('mc.2.');
    expect(tabSpace('t3')).toBe('mc.t3.'); expect(CELL_SPACE).toBe('mc.');
    /* no space is the start of another: a tab's never reads the shared one, nor another tab's (t1 and t12) */
    const spaces = [1, 2, 3].flatMap(k => [cellSpace(k), cellSpace(k, 't1'), cellSpace(k, 't12'), cellSpace(k, 't2')]);
    for (const a of spaces) for (const b of spaces) if (a !== b) expect(b.startsWith(a), `${a} ${b}`).toBe(false);
    expect(tabSpace('t12').startsWith(tabSpace('t1'))).toBe(false);
  });

  it('a tab\'s first read of chart k starts from the shared settings and marks the space; a second read changes nothing', () => {
    const keys = Object.keys(SHARED), get = (k: string) => (SHARED as any)[k] ?? null;
    expect(seedPlan(keys, get, 't1', 1)).toEqual([['mc.t1.1.ml.ind.v1', '[{"def":"RSI"}]'], ['mc.t1.1.ml.tf', '1h'], ['mc.t1.1.ml.chart.style', 'line'], ['mc.t1.1.' + STARTED, '1']]);
    expect(seedPlan(keys, get, 't1', 2)).toEqual([['mc.t1.2.ml.tf', 'W'], ['mc.t1.2.' + STARTED, '1']]);
    expect(seedPlan(keys, get, 't1', 3)).toEqual([['mc.t1.3.' + STARTED, '1']]);           // nothing shared: started empty
    expect(seedPlan([...keys, 'mc.t1.1.' + STARTED], get, 't1', 1)).toEqual([]);
    expect(seedPlan(keys, get, null, 1)).toEqual([]);                                       // the Terminal alone: its space is the shared one
    expect(seedPlan(keys, get, 'nope', 1)).toEqual([]);
  });

  it('a setting the tab holds already wins over the shared one; another tab\'s space is never copied', () => {
    const data: Record<string, string> = { ...SHARED, 'mc.t1.1.ml.tf':'15m', 'mc.t2.1.ml.ind.v1':'[{"def":"MACD"}]' };
    const plan = Object.fromEntries(seedPlan(Object.keys(data), k => data[k] ?? null, 't1', 1));
    expect(plan['mc.t1.1.ml.tf']).toBeUndefined();
    expect(plan['mc.t1.1.ml.ind.v1']).toBe('[{"def":"RSI"}]');
    expect(Object.keys(plan).some(k => k.includes('MACD') || (plan[k] || '').includes('MACD'))).toBe(false);
  });

  it('two tabs hold different chart 2 settings; the shared space and the Terminal alone keep theirs (in a stand-in storage)', () => {
    const st = ls(SHARED);
    seedCell('t1', 1); seedCell('t2', 1); seedCell(null, 1);
    st.setItem(cellSpace(1, 't1') + 'ml.ind.v1', '[{"def":"MACD"}]');                     // chart 2 changed in tab t1
    st.setItem(cellSpace(1, 't2') + 'ml.tf', 'W');                                         // chart 2 changed in tab t2
    seedCell('t1', 1); seedCell('t2', 1);                                                  // read again (a reload): nothing copied over them
    const snap = (sp: string) => snapshotOf(k => st.getItem(sp + k));
    expect(snap(cellSpace(1, 't1'))).toEqual({ 'ml.ind.v1':'[{"def":"MACD"}]', 'ml.tf':'1h', 'ml.chart.style':'line' });
    expect(snap(cellSpace(1, 't2'))).toEqual({ 'ml.ind.v1':'[{"def":"RSI"}]', 'ml.tf':'W', 'ml.chart.style':'line' });
    expect(snap(cellSpace(1))).toEqual({ 'ml.ind.v1':'[{"def":"RSI"}]', 'ml.tf':'1h', 'ml.chart.style':'line' });
    expect(st.getItem('ml.symbol')).toBe('BBRI');                                          // chart 1's settings untouched
  });

  it('a saved layout opened in a tab: its charts\' settings go to that tab only, and a setting it resets is not filled again from the shared space', () => {
    const st = ls(SHARED);
    seedCell('t1', 1); seedCell('t2', 1);                                                  // the grid reads a space before it writes a layout into it
    applyState({ 'ml.tf':'W' }, (k, v) => st.setItem(cellSpace(1, 't1') + k, v), k => st.removeItem(cellSpace(1, 't1') + k));
    seedCell('t1', 1);                                                                     // the page reloads on the layout
    expect(snapshotOf(k => st.getItem(cellSpace(1, 't1') + k))).toEqual({ 'ml.tf':'W' });  // indicators and chart type back to defaults, kept so
    expect(snapshotOf(k => st.getItem(cellSpace(1, 't2') + k))).toEqual({ 'ml.ind.v1':'[{"def":"RSI"}]', 'ml.tf':'1h', 'ml.chart.style':'line' });
    expect(snapshotOf(k => st.getItem(cellSpace(1) + k))).toEqual({ 'ml.ind.v1':'[{"def":"RSI"}]', 'ml.tf':'1h', 'ml.chart.style':'line' });
  });

  it(`a tab's spaces go with its ml.grid entry (the ${TABS_KEPT} tabs written last); the others and the shared space stay`, () => {
    const g = { a:'2h', active:0, max:false, sync:{}, cells:{}, sizes:{} };
    let raw: string | null = null;
    for (let i = 1; i <= TABS_KEPT; i++) raw = writeGrid(raw, `t${i}`, g, i);
    const next = writeGrid(raw, 't9', g, TABS_KEPT + 1);
    expect(droppedTabs(raw, next)).toEqual(['t1']);
    expect(droppedTabs(next, writeGrid(next, 't5', g, TABS_KEPT + 2))).toEqual([]);      // a kept tab written again drops none
    expect(droppedTabs(null, next)).toEqual([]); expect(droppedTabs('not json', next)).toEqual([]);
    const st = ls({ ...SHARED, 'mc.t1.1.ml.tf':'W', 'mc.t1.1.started':'1', 'mc.t12.1.ml.tf':'D', 'mc.t2.3.ml.tf':'1h' });
    dropTabSpaces(droppedTabs(raw, next));
    expect(Object.keys(own(st)).filter(k => k.startsWith('mc.'))).toEqual(['mc.1.ml.chart.style', 'mc.1.ml.ind.v1', 'mc.1.ml.tf', 'mc.2.ml.tf', 'mc.t12.1.ml.tf', 'mc.t2.3.ml.tf']);
  });

  it('storage off: seeding and dropping do nothing and do not throw', () => {
    vi.stubGlobal('localStorage', { getItem() { throw new Error('off') }, setItem() { throw new Error('off') }, removeItem() { throw new Error('off') } });
    expect(() => { seedCell('t1', 1); dropTabSpaces(['t1']) }).not.toThrow();
  });
});

/* UD439 B (the user 2026-12-18, "B"): a duplicated workspace tab starts from its source tab's own charts 2-4 and
   arrangement, not from the shared settings; from then on each tab keeps its own. The shell names the source on the copy's
   frame (`data-from`, shared/workspace-tabs.ts) until the copy's page has loaded; the copy's first page takes everything at
   once (cell.ts handOver). Browser check: multichart_sync_check.mjs path 8. */
describe('UD439 B: a duplicated tab starts from its source tab', () => {
  class Store { getItem(k: string) { return Object.prototype.hasOwnProperty.call(this, k) ? (this as any)[k] : null }
    setItem(k: string, v: string) { (this as any)[k] = String(v) } removeItem(k: string) { delete (this as any)[k] } }
  const ls = (init: Record<string, string> = {}) => { const st = new Store(); for (const [k, v] of Object.entries(init)) st.setItem(k, v); vi.stubGlobal('localStorage', st); return st };
  afterEach(() => { vi.unstubAllGlobals() });
  const el = (attrs: Record<string, string>) => ({ getAttribute:(n: string) => attrs[n] ?? null });
  /* the shared settings a user had, and tab t1 whose chart 2 is on 1H with RSI (started) and whose chart 3 it never showed */
  const g = (a: string, s2 = 'IHSG') => ({ a, active:1, max:false, sync:{ symbol:false, interval:false }, cells:{ 1:{ s:s2 } }, sizes:{} });
  const BEFORE = { 'mc.1.ml.tf':'W', 'mc.1.ml.chart.style':'line', 'mc.2.ml.tf':'D',
    'mc.t1.1.ml.tf':'1h', 'mc.t1.1.ml.ind.v1':'[{"def":"RSI"}]', 'mc.t1.1.started':'1',
    'ml.grid':JSON.stringify({ ...g('2h', 'BBRI'), tabs:{ t1:{ ...g('3h'), at:5 } } }) };

  it('the frame names the source only for a workspace tab, a valid id and another tab', () => {
    expect(fromOf(el({ 'data-tab':'tab9', 'data-from':'t1' }), 't1abcdefg')).toBe('t1');
    expect(fromOf(el({ 'data-from':'t1abcdefg' }), 't9')).toBe('t1abcdefg');
    expect(fromOf(el({ 'data-from':'t1' }), null)).toBeNull();                    // the Terminal alone: no copy
    expect(fromOf(el({ 'data-from':'t1' }), 't1')).toBeNull();                    // itself
    for (const bad of ['', 'T1', '__proto__', 't1.2', 't123456789']) expect(fromOf(el({ 'data-from':bad }), 't9')).toBeNull();
    expect(fromOf(el({}), 't9')).toBeNull(); expect(fromOf(null, 't9')).toBeNull();
  });

  it('chart k of the copy starts from the source\'s space when the source started it, else from the shared one; own settings win', () => {
    const keys = Object.keys(BEFORE), get = (k: string) => (BEFORE as any)[k] ?? null;
    expect(seedPlan(keys, get, 't9', 1, 't1')).toEqual([['mc.t9.1.ml.tf', '1h'], ['mc.t9.1.ml.ind.v1', '[{"def":"RSI"}]'], ['mc.t9.1.' + STARTED, '1']]);
    expect(seedPlan(keys, get, 't9', 2, 't1')).toEqual([['mc.t9.2.ml.tf', 'D'], ['mc.t9.2.' + STARTED, '1']]);   // t1 never showed chart 3: the shared, as t1 would
    expect(seedPlan(keys, get, 't9', 1, null)).toEqual([['mc.t9.1.ml.tf', 'W'], ['mc.t9.1.ml.chart.style', 'line'], ['mc.t9.1.' + STARTED, '1']]);  // no copy: as before
    expect(seedPlan([...keys, 'mc.t9.1.ml.tf'], k => k === 'mc.t9.1.ml.tf' ? '15m' : get(k), 't9', 1, 't1').find(([k]) => k === 'mc.t9.1.ml.tf')).toBeUndefined();
    expect(seedPlan([...keys, 'mc.t9.1.' + STARTED], get, 't9', 1, 't1')).toEqual([]);                    // started: never again
    expect(seedPlan(keys, get, 't9', 1, 't9')).toEqual(seedPlan(keys, get, 't9', 1, null));               // itself: the shared
  });

  it('the copy takes the source\'s arrangement as its own entry; nothing when it has one, or the source has none', () => {
    const raw = BEFORE['ml.grid'];
    const next = handOverGrid(raw, 't9', 't1', 9)!;
    expect(readGrid(next, 't9')).toEqual(g('3h'));
    expect(JSON.parse(next).tabs.t9.at).toBe(9);
    expect(readGrid(next, 't1')).toEqual(g('3h'));                                   // the source's own unchanged
    expect(handOverGrid(next, 't9', 't1', 10)).toBeNull();                           // the copy's own now: never again
    expect(handOverGrid(raw, 't9', 't7', 9)).toBeNull();                             // a source with no entry: none
    expect(handOverGrid(null, 't9', 't1', 9)).toBeNull(); expect(handOverGrid('nope', 't9', 't1', 9)).toBeNull();
    expect(handOverGrid(raw, 't9', null, 9)).toBeNull(); expect(handOverGrid(raw, null, 't1', 9)).toBeNull(); expect(handOverGrid(raw, 't1', 't1', 9)).toBeNull();
  });

  it('a tab takes the arrangement it opened on as its own entry (its source then has one to give); the top stays the state written last', () => {
    const raw = BEFORE['ml.grid'];
    expect(hasTab(raw, 't1')).toBe(true); expect(hasTab(raw, 't2')).toBe(false); expect(hasTab(null, 't1')).toBe(false);
    expect(hasTab('{"tabs":{"t2":[1]}}', 't2')).toBe(false); expect(hasTab(raw, null)).toBe(false);
    const next = writeGrid(raw, 't2', g('2h', 'BBRI'), 9, false);
    expect(readGrid(next, 't2')).toEqual(g('2h', 'BBRI'));
    expect(readGrid(next, null)).toEqual(readGrid(raw, null));                       // the top unchanged
    expect(readGrid(next, 't1')).toEqual(g('3h'));
    expect(readGrid(writeGrid(raw, 't2', g('4q'), 9), null)).toEqual(g('4q'));         // a change writes the top too, as before
    expect(readGrid(writeGrid(null, 't2', g('4q'), 9, false), null)).toBeNull();      // nothing written before: no top made
    /* another tab writes its arrangement afterwards: t2 keeps the one it opened on, and a copy of t2 takes that one */
    const later = writeGrid(next, 't3', g('4q'), 10);
    expect(readGrid(later, 't2')).toEqual(g('2h', 'BBRI'));
    expect(readGrid(handOverGrid(later, 't9', 't2', 11)!, 't9')).toEqual(g('2h', 'BBRI'));
  });

  it('the copy\'s first page takes everything at once; afterwards each tab keeps its own; the shared settings are untouched', () => {
    const st = ls(BEFORE);
    handOver('t9', 't1', 'ml.grid');
    expect(st.getItem('mc.t9.1.ml.tf')).toBe('1h'); expect(st.getItem('mc.t9.1.ml.ind.v1')).toBe('[{"def":"RSI"}]');
    expect(st.getItem('mc.t9.2.ml.tf')).toBe('D');
    expect([1, 2, 3].every(k => st.getItem(`mc.t9.${k}.started`) === '1')).toBe(true);   // all three now, not when first shown
    expect(readGrid(st.getItem('ml.grid'), 't9')).toEqual(g('3h'));
    /* later: the source changes chart 2 and its chart 3; the copy changes its chart 2 */
    st.setItem('mc.t1.1.ml.tf', 'D'); st.setItem('mc.t1.2.ml.tf', '4h'); st.setItem('mc.t1.2.started', '1'); st.setItem('mc.t9.1.ml.tf', 'W');
    handOver('t9', 't1', 'ml.grid'); seedCell('t9', 2, 't1');                            // a reload of the copy (the shell has forgotten the source, or not)
    expect(st.getItem('mc.t9.1.ml.tf')).toBe('W'); expect(st.getItem('mc.t9.2.ml.tf')).toBe('D');
    expect(st.getItem('mc.t1.1.ml.tf')).toBe('D');
    expect(st.getItem('mc.1.ml.tf')).toBe('W'); expect(st.getItem('mc.1.ml.chart.style')).toBe('line');
  });

  it('the source let go by the copy\'s write (the oldest of the kept tabs) is copied first, then dropped as any tab ml.grid lets go', () => {
    let raw: string | null = null;
    for (let i = 1; i <= TABS_KEPT; i++) raw = writeGrid(raw, `t${i}`, g(i === 1 ? '3h' : '2h'), i);
    const st = ls({ 'mc.t1.1.ml.tf':'1h', 'mc.t1.1.started':'1', 'ml.grid':raw! });
    handOver('t9', 't1', 'ml.grid');
    expect(st.getItem('mc.t9.1.ml.tf')).toBe('1h');
    expect(readGrid(st.getItem('ml.grid'), 't9')).toEqual(g('3h'));
    expect(Object.keys(JSON.parse(st.getItem('ml.grid')!).tabs)).not.toContain('t1');
    expect(st.getItem('mc.t1.1.ml.tf')).toBeNull();
  });

  it('nothing outside a copy: the Terminal alone, a tab that is no copy, storage off', () => {
    const st = ls(BEFORE);
    handOver(null, 't1', 'ml.grid'); handOver('t9', null, 'ml.grid');
    expect(Object.keys(st).filter(k => k.startsWith('mc.t9.'))).toEqual([]);
    expect(st.getItem('ml.grid')).toBe(BEFORE['ml.grid']);
    vi.stubGlobal('localStorage', { getItem() { throw new Error('off') }, setItem() { throw new Error('off') }, removeItem() { throw new Error('off') } });
    expect(() => handOver('t9', 't1', 'ml.grid')).not.toThrow();
  });
});
