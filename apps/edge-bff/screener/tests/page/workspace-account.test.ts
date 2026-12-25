/* EXEC-REFINE-23DEC D11 (UD518 A, the user 2026-12-23: "login > ada banyak tab > logout > login lagi > tab yang dibuka saat
   sblm logout ilang semua"; "ya harusnya seperti ini"): the account's copy of the open tabs (shared/workspace-account.ts), beside
   the tabs' model (workspace-tabs.test.ts); D17: the one rule for an alert's chart (shared/alert-open.ts). The shell with a
   real edge-bff is tests/test_account_tabs_browser.py and tests/test_alert_chart_browser.py. */
import { describe, expect, it } from 'vitest';
import { ACCOUNT_BYTES, CHART_HERE, accountPage, accountText, isTabSetting, layoutBack, layoutOpen, readAccount, settingsBack, settingsOf, signature } from '../../../shared/workspace-account.ts';
import { STORAGE } from '../../../shared/edge-session.ts';
import { alertChart, layoutOf } from '../../../shared/alert-open.ts';
import { Workspace, type Tab } from '../../../shared/workspace-tabs.ts';
import { readGrid } from '../../../terminal/src/app/grid/syncState.ts';

const tab = (id: string, page: string, sym: string | null = null, more: Partial<Tab> = {}): Tab => ({ id, page, sym, pinned:false, ...more });
const store = (o: Record<string, string>) => ({ keys:Object.keys(o), get:(k: string) => o[k] ?? null });
const Q = { d:'2026-12-22', c:8000, pd:'2026-12-21', pc:7900 };
const size = (t: string) => new TextEncoder().encode(JSON.stringify(t)).length;

describe('the account\'s copy of the tabs', () => {
  const grid = JSON.stringify({ a:'2v', max:false, tabs:{ ta:{ a:'4', active:1, cells:{ 1:{ s:'TLKM' } }, at:5 }, tother:{ a:'3', at:4 } } });
  const S = store({ 'ml.grid':grid, 'mc.ta.1.ml.ind.v1':'[{"id":"I01"}]', 'mc.ta.1.started':'1', 'mc.tother.1.ml.tf':'W', 'mc.1.ml.tf':'D', 'ml.symbol':'BBCA' });
  const tabs = [tab('ta', 'terminal', 'BBCA', { q:Q }), tab('tb', 'screener', null, { pinned:true }), tab('tc', 'terminal', 'ASII')];

  it('holds the tabs in order, the active one and each Terminal tab\'s own chart settings; another window\'s tabs and Recently opened stay out', () => {
    const set = settingsOf(['ta', 'tb', 'tc'], new Set(['ta', 'tc']), S.keys, S.get);
    expect(set).toEqual({ ta:{ g:{ a:'4', active:1, cells:{ 1:{ s:'TLKM' } } }, c:{ '1.ml.ind.v1':'[{"id":"I01"}]', '1.started':'1' } },
      tc:{ g:{ a:'2v', max:false } } });                       // a tab that wrote no arrangement shows the one written last
    const a = readAccount(accountText(tabs, 'ta', true, set, 1))!;
    expect(a.tabs).toEqual(tabs);
    expect([a.active, a.on, a.at]).toEqual(['ta', true, 1]);
    expect(JSON.stringify(a)).not.toMatch(/tother|recent|"open"/);
  });
  it('comes back as it was: a workspace restored from it holds the same tabs, and the Terminal reads the same settings', () => {
    const text = accountText(tabs, 'tc', true, settingsOf(['ta', 'tb', 'tc'], new Set(['ta', 'tc']), S.keys, S.get), 1), a = readAccount(text)!;
    const back = Object.fromEntries(settingsBack(a, ['ta', 'tb', 'tc'], null, 99));        // a browser signed out: nothing stored
    expect(readGrid(back['ml.grid'], 'ta')).toEqual(readGrid(grid, 'ta'));
    expect(readGrid(back['ml.grid'], 'tc')).toEqual({ a:'2v', max:false });
    expect(back['mc.ta.1.ml.ind.v1']).toBe('[{"id":"I01"}]');
    const w = new Workspace(() => true, p => p === 'terminal');
    expect(w.restore({ v:1, tabs:a.tabs, active:a.active, recent:[] })).toBe(true);
    expect(w.tabs.map(t => [t.id, t.page, t.sym, t.pinned])).toEqual([['tb', 'screener', null, true], ['ta', 'terminal', 'BBCA', false], ['tc', 'terminal', 'ASII', false]]);
    expect(w.active).toBe('tc');
    expect(w.get('ta')!.q).toEqual(Q);
    // the settings of tabs this browser stores already stay, those of a tab left out are not written
    const only = Object.fromEntries(settingsBack(a, ['tc'], JSON.stringify({ a:'1', tabs:{ tz:{ a:'2h', at:1 } } }), 99));
    expect(JSON.parse(only['ml.grid'])).toEqual({ a:'1', tabs:{ tz:{ a:'2h', at:1 }, tc:{ a:'2v', max:false, at:99 } } });
    expect(Object.keys(only)).toEqual(['ml.grid']);
  });
  /* UD538 A (the user 2026-12-24: "1A"): the saved layout the Terminal had open */
  const LAY = `lay_${'a'.repeat(32)}`, OPEN = store({ 'ml.layout.active':JSON.stringify({ id:LAY, name:'Swing', revision:7 }), 'ml.layout.with':'2x.abc', 'ml.layout.autosave':'0',
    'ml.layout.base':'[["ml.tf","D"]]', 'ml.flow.h':'240', 'ml.tf':'W', 'ml.ind.v1':'[]' });
  it('carries the open saved layout: its mark, its fingerprint, Autosave and the settings only this browser keeps; never what the layout holds', () => {
    const lay = layoutOpen(OPEN.get);
    expect(lay).toEqual({ id:LAY, name:'Swing', set:{ 'ml.layout.with':'2x.abc', 'ml.layout.autosave':'0', 'ml.flow.h':'240' } });
    const a = readAccount(accountText(tabs, 'ta', true, {}, 1, lay))!;
    // the revision is not in it (the account says it), and what an older session of this browser knew of a layout goes
    expect(Object.fromEntries(layoutBack(a))).toEqual({ 'ml.layout.active':JSON.stringify({ id:LAY, name:'Swing' }), 'ml.layout.with':'2x.abc', 'ml.layout.autosave':'0',
      'ml.flow.collapsed':null, 'ml.flow.h':'240', 'ml.flow.ratio':null, 'ml.layout.base':null, 'ml.layout.gridbase':null, 'ml.layout.rebase':null });
    // opening another layout or changing its chart is a change of the copy; a save (a new revision) is none
    const t = (l: any) => signature(accountText(tabs, 'ta', true, {}, 1, l));
    expect(t(lay)).not.toBe(t(null));
    expect(t({ ...lay!, set:{ ...lay!.set, 'ml.layout.with':'2x.abd' } })).not.toBe(t(lay));
    expect(t(layoutOpen(k => k === 'ml.layout.active' ? JSON.stringify({ id:LAY, name:'Swing', revision:8 }) : OPEN.get(k)))).toBe(t(lay));
    expect(['ml.layout.active', 'ml.layout.with', 'ml.layout.base', 'ml.tf', null].map(isTabSetting)).toEqual([true, true, false, false, false]);
  });
  it('no layout open closes the browser\'s older one; a copy from before it, or a broken mark, changes nothing', () => {
    expect(layoutOpen(() => null)).toBeNull();
    for (const mark of ['x', '{}', '{"id":"lay_1","name":"a"}', JSON.stringify({ id:LAY })]) expect(layoutOpen(k => k === 'ml.layout.active' ? mark : null)).toBeNull();
    const none = Object.fromEntries(layoutBack(readAccount(accountText(tabs, 'ta', true, {}, 1, null))!));
    expect(none).toEqual({ 'ml.layout.active':null, 'ml.layout.with':null, 'ml.layout.base':null, 'ml.layout.gridbase':null, 'ml.layout.rebase':null });
    for (const lay of [undefined, 5, { id:'../x', name:'a' }]) expect(layoutBack(readAccount(JSON.stringify({ v:1, tabs, lay }))!)).toEqual([]);
  });
  it('the settings it carries beside the mark are the layout settings the registry keeps in this browser only', () => {
    expect(STORAGE.filter(e => e.where === 'Terminal (layout)' && !e.sync).map(e => e.key).sort()).toEqual([...CHART_HERE].sort());
  });
  it('is no text of the account: nothing, another form or a broken one; settings not in the form are not written', () => {
    for (const t of [null, '', 'x', '[]', '{"v":2,"tabs":[]}', '{"v":1}']) expect(readAccount(t)).toBeNull();
    const a = readAccount(JSON.stringify({ v:1, tabs:[tab('ta', 'terminal')], set:{ ta:{ g:'x', c:{ '../ml.symbol':'X', '1.ml.tf':5, '1.ml.vol.on':'1' } }, 'bad id':{ g:{ a:'4' } } } }))!;
    expect(settingsBack(a, ['ta', 'bad id'], null, 1)).toEqual([['mc.ta.1.ml.vol.on', '1']]);
  });
  it('a change is a change of the tabs, their order, the active one or a setting; new figures of a tab are none', () => {
    const t = (tb: Tab[], active: string, set = {}, on = true, at = 1) => signature(accountText(tb, active, on, set, at)), base = t(tabs, 'ta');
    expect(t(tabs.map(x => x.q ? { ...x, q:{ ...x.q, c:8100 } } : x), 'ta')).toBe(base);
    expect(t(tabs, 'ta', {}, false, 2)).toBe(base);
    for (const other of [t(tabs, 'tb'), t([...tabs].reverse(), 'ta'), t(tabs.slice(1), 'ta'), t(tabs, 'ta', { ta:{ c:{ '1.ml.tf':'W' } } })]) expect(other).not.toBe(base);
    expect(signature(null)).toBe('');
  });
  it('is never larger than the account takes: the tabs always stay, the settings nearest the active tab first', () => {
    const many = Array.from({ length:8 }, (_, i) => tab(`t${i}`, 'terminal', 'BBCA')), set = Object.fromEntries(many.map(t => [t.id, { c:{ '1.ml.ind.v1':'x'.repeat(20_000) } }]));
    const text = accountText(many, 't5', true, set, 1), a = readAccount(text)!;
    expect(size(text)).toBeLessThanOrEqual(ACCOUNT_BYTES);
    expect(ACCOUNT_BYTES).toBeLessThan(65_536);
    expect(a.tabs).toHaveLength(8);
    expect(Object.keys(a.set)).toEqual(['t4', 't5']);
  });
  it('the sign-in shows the tabs again on the active tab\'s page, when they were showing and the account opens it', () => {
    const text = accountText(tabs, 'ta', true, {}, 1);
    expect(accountPage(text, () => true)).toEqual({ page:'terminal', sym:'BBCA' });
    expect(accountPage(text, p => p !== 'terminal')).toEqual({ page:'screener', sym:null });      // the page is the account's no more
    expect(accountPage(text, () => false)).toBeNull();
    expect(accountPage(accountText(tabs, 'ta', false, {}, 1), () => true)).toBeNull();               // signed out from the Monitor
    expect(accountPage(null, () => true)).toBeNull();
  });
});

describe('D17: the layout an alert is in', () => {
  const L1 = 'lay_' + '1'.repeat(32), L2 = 'lay_' + '2'.repeat(32);
  it('is its drawing\'s, else its indicator\'s, else none', () => {
    expect(layoutOf([{ kind:'test', src:[{ at:'test.lhs', iid:'a', layout_id:L2 }] }, { kind:'drawing', drawing:{ set_id:'chart', drawing_id:'d', layout_id:L1 } }])).toBe(L1);
    expect(layoutOf([{ kind:'test', test:{}, src:[{ at:'test.rhs', iid:'b' }, { at:'test.lhs', iid:'a', layout_id:L2 }] }])).toBe(L2);
    for (const none of [undefined, null, 'x', [], [{ kind:'test' }], [{ kind:'drawing', drawing:{ set_id:'chart', drawing_id:'d' } }], [{ drawing:{ layout_id:'nope' } }]]) expect(layoutOf(none)).toBeNull();
  });
  it('the request names the alert, its ticker and the Terminal\'s own timeframe; no ticker, no request', () => {
    expect(alertChart({ alert_id:'a_1', ticker:'BBCA', timeframe:'1D', conditions:[{ drawing:{ layout_id:L1 } }] })).toEqual({ alert:'a_1', ticker:'BBCA', tf:'D', layout:L1 });
    expect(alertChart({ alert_id:'a_1', ticker:'BBCA', timeframe:'4h' })).toEqual({ alert:'a_1', ticker:'BBCA', tf:'4h', layout:null });
    expect(alertChart({ ticker:'BBCA', timeframe:'<b>' })).toEqual({ alert:'', ticker:'BBCA', tf:null, layout:null });
    for (const bad of [null, {}, { ticker:'bbca x' }]) expect(alertChart(bad)).toBeNull();
  });
});
