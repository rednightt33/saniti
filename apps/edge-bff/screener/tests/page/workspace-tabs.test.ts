/* WORKSPACE-TABS (PLAN.md; the user's decisions of 2026-12-10): the model of the shell's tabs (shared/workspace-tabs.ts,
   built to static/edge-workspace.js) and its search. The shell module has no page of its own, so its pure parts are tested
   here, beside the other shared module the pages read (logos.test.ts); the tabs in the shell are tested in Chromium
   (tests/test_workspace_tabs_browser.py). Pages are named by the shell's rail at run time; the names below are fixtures. */
import { describe, expect, it } from 'vitest';
import { KEPT_LOADED, MAX_TABS, NEW, RECENT_MAX, Workspace, changeOf, dayText, instrumentsOf, priceText, search, validQuote } from '../../../shared/workspace-tabs.ts';

const PAGES = ['terminal', 'screener', 'radar', 'overview', 'backtest', 'watchlist'];
const make = (pages = PAGES) => { let t = 1000; return new Workspace(p => pages.includes(p), p => p === 'terminal', () => ++t) };
const ids = (w: Workspace) => w.tabs.map(t => `${t.page}${t.sym ? ':' + t.sym : ''}${t.pinned ? '*' : ''}`);

describe('decision 1: at most MAX_TABS tabs', () => {
  it('opens up to the limit and refuses the next', () => {
    const w = make();
    for (let i = 0; i < MAX_TABS; i++) expect(w.open('screener')).not.toBeNull();
    expect(w.full).toBe(true);
    expect(w.open('radar')).toBeNull();
    expect(w.tabs).toHaveLength(MAX_TABS);
  });
  it('a duplicate stops at the limit and says how many it made', () => {
    const w = make();
    for (let i = 0; i < MAX_TABS - 1; i++) w.open('radar');
    expect(w.duplicate([w.tabs[0].id, w.tabs[1].id])).toBe(1);
    expect(w.tabs).toHaveLength(MAX_TABS);
  });
  it('a restored workspace keeps no more than the limit, nor an unknown page, a bad ticker or a repeated id', () => {
    const w = make();
    const tabs = Array.from({ length: 12 }, (_, i) => ({ id:`t${i + 1}`, page:'radar', sym:null, pinned:false }));
    tabs.splice(1, 0, { id:'t1', page:'radar', sym:null, pinned:false }, { id:'tz', page:'nowhere', sym:null, pinned:false },
      { id:'ty', page:'terminal', sym:'bbca<script>', pinned:false });
    expect(w.restore({ v:1, tabs, active:'t3', recent:[] })).toBe(true);
    expect(w.tabs).toHaveLength(MAX_TABS);
    expect(w.tabs.every(t => t.page !== 'nowhere')).toBe(true);
    expect(w.tabs.find(t => t.id === 'ty')?.sym).toBeNull();
    expect(new Set(w.tabs.map(t => t.id)).size).toBe(w.tabs.length);
    expect(w.active).toBe('t3');
    expect(w.restore({ v:2, tabs:[] })).toBe(false);
    expect(w.restore('nonsense')).toBe(false);
  });
  it('a new tab id is never one a restored tab holds', () => {
    const w = make();
    w.restore({ v:1, tabs:[{ id:'t5', page:'radar', sym:null, pinned:false }], active:'t5', recent:[] });
    const t = w.open('screener')!;
    expect(t.id).not.toBe('t5');
  });
});

describe('decision 2: the Terminal ticker belongs to its tab', () => {
  it('two Terminal tabs keep two tickers; following one leaves the other', () => {
    const w = make();
    const a = w.open('terminal', 'BBCA')!, b = w.open('terminal', 'TLKM')!;
    expect(w.follow(a.id, 'ASII')).toBe(true);
    expect(w.get(a.id)!.sym).toBe('ASII');
    expect(w.get(b.id)!.sym).toBe('TLKM');
    expect(w.follow(a.id, 'ASII')).toBe(false);               // the same ticker again: nothing to do
    expect(w.follow(a.id, 'not a ticker')).toBe(false);
  });
  it('a page that carries no ticker never keeps one', () => {
    const w = make();
    expect(w.open('screener', 'BBCA')!.sym).toBeNull();
    const s = w.current!;
    expect(w.follow(s.id, 'BBCA')).toBe(false);
  });
});

describe('decision 3: finding the tab of a page asked from another page', () => {
  it('finds the tab with the page and ticker; any ticker when none is asked; the active tab first', () => {
    const w = make();
    const a = w.open('terminal', 'BBCA')!, b = w.open('screener')!, c = w.open('terminal', 'TLKM')!;
    expect(w.find('terminal', 'BBCA')?.id).toBe(a.id);
    expect(w.find('terminal', 'ASII')).toBeNull();
    expect(w.find('terminal', null)?.id).toBe(c.id);          // c is active
    w.activate(b.id);
    expect(w.find('terminal', null)?.id).toBe(a.id);
  });
});

describe('decision 4 (UD202): every open tab keeps its page', () => {
  it('keeps every tab with a page at MAX_TABS, never a new tab', () => {
    expect(KEPT_LOADED).toBe(MAX_TABS);
    const w = make();
    const opened = [...PAGES, ...PAGES].slice(0, MAX_TABS - 1).map(p => w.open(p)!);
    w.open(NEW);
    expect(w.tabs.length).toBe(MAX_TABS);
    w.activate(opened[0].id);
    const kept = w.loaded();
    // the user's case (2026-12-11): a walk through the tabs reaches no resting page, the one used longest ago included
    expect(kept.size).toBe(opened.length);
    expect(opened.every(t => kept.has(t.id))).toBe(true);
    expect([...kept].every(id => w.get(id)!.page !== NEW)).toBe(true);
  });
});

describe('the strip: close, pin, move, select', () => {
  it('closing the active tab shows its neighbour; closing every tab leaves one new tab', () => {
    const w = make();
    const a = w.open('radar')!, b = w.open('screener')!, c = w.open('overview')!;
    w.activate(b.id);
    w.close([b.id]);
    expect(w.active).toBe(c.id);
    w.close([a.id, c.id]);
    expect(w.tabs).toHaveLength(1);
    expect(w.current!.page).toBe(NEW);
  });
  it('pinned tabs come first, keep their order, and a move stays within its group', () => {
    const w = make();
    const a = w.open('radar')!, b = w.open('screener')!, c = w.open('overview')!;
    w.pin([c.id], true);
    expect(ids(w)).toEqual(['overview*', 'radar', 'screener']);
    expect(w.move([a.id], c.id, true)).toBe(false);           // an unpinned tab never goes among the pinned
    expect(w.move([b.id], a.id, true)).toBe(true);
    expect(ids(w)).toEqual(['overview*', 'screener', 'radar']);
    w.open('watchlist');
    expect(w.tabs.findIndex(t => t.page === 'watchlist')).toBeGreaterThan(0);  // a new tab is never among the pinned
  });
  it('Ctrl selects tabs one by one, Shift a range; a command acts on the selection the tab is in', () => {
    const w = make();
    const [a, b, c, d] = ['radar', 'screener', 'overview', 'watchlist'].map(p => w.open(p)!);
    w.activate(a.id);
    w.activate(c.id, 'toggle');
    expect(w.targets(a.id)).toEqual([a.id, c.id]);
    expect(w.targets(b.id)).toEqual([b.id]);
    w.activate(d.id, 'range');
    expect(w.targets(d.id)).toEqual([c.id, d.id]);
    w.activate(c.id, 'toggle');                               // Ctrl on a selected tab leaves the selection
    expect(w.targets(d.id)).toEqual([d.id]);
  });
});

describe('Recently opened (decision 6: this browser only)', () => {
  it('lists each page and ticker once, newest first, at most RECENT_MAX', () => {
    const w = make();
    const t = w.open('terminal', 'BBCA')!;
    for (let i = 0; i < 12; i++) w.follow(t.id, `T${i}`);
    w.follow(t.id, 'T3');
    expect(w.recent).toHaveLength(RECENT_MAX);
    expect(w.recent[0]).toMatchObject({ page:'terminal', sym:'T3' });
    expect(w.recent.filter(r => r.sym === 'T3')).toHaveLength(1);
    w.open(NEW);
    expect(w.recent.some(r => r.page === NEW)).toBe(false);
  });
  it('saves and restores the tabs, the active one and the list', () => {
    const w = make();
    w.open('terminal', 'BBCA'); const s = w.open('screener')!; w.pin([s.id], true);
    const back = make();
    expect(back.restore(JSON.parse(JSON.stringify(w.save())))).toBe(true);
    expect(ids(back)).toEqual(ids(w));
    expect(back.active).toBe(w.active);
    expect(back.recent).toEqual(w.recent);
  });
  it('a page the account no longer offers leaves the restored tabs and the list', () => {
    const w = make();
    w.open('radar'); w.open('screener');
    const fewer = make(PAGES.filter(p => p !== 'radar'));
    fewer.restore(w.save());
    expect(fewer.tabs.map(t => t.page)).toEqual(['screener']);
    expect(fewer.recent.map(r => r.page)).toEqual(['screener']);
  });
});

describe("a new tab's search: the Terminal's rows and matching", () => {
  const insts = instrumentsOf(
    [{ ticker:'BBCA', name:'Bank Central Asia Tbk.', type:'stock', sector:'Financials', instrument:'common' },
     { ticker:'BBCA-W', name:'Waran BBCA', type:'stock', sector:'Undefined', instrument:'warrant' },
     { ticker:'ABBC', name:'Contoh ABBC', type:'stock', sector:'Industrials' },
     { ticker:'COMPOSITE', name:'IDX Composite', type:'index', sector:null },
     { ticker:'XLKQ', name:'Reksa Dana', type:'etf', sector:null, instrument:'Undefined' },
     { ticker:'ZZZZ', name:'Tanpa sektor', type:'stock', sector:'Undefined' }],
    [{ ticker:'FR0100', name:'Obligasi FR0100', country:'ID' }]);
  const pages = [{ key:'terminal', name:'Terminal' }, { key:'radar', name:'Radar' }, { key:'backtest', name:'Backtest' }];

  it("builds the Terminal's sector and market words (terminal/src/data/live.ts sectorOf, typeWord, detail)", () => {
    const by = Object.fromEntries(insts.map(i => [i.ticker, i]));
    expect(by.BBCA).toMatchObject({ sector:'Financials', market:'IDX · Equity' });
    expect(by['BBCA-W']).toMatchObject({ sector:'WARRANT', market:'IDX · WARRANT' });
    expect(by.COMPOSITE).toMatchObject({ sector:'Index', market:'IDX · Index' });
    expect(by.XLKQ).toMatchObject({ sector:'Other', market:'IDX · Etf' });
    expect(by.ZZZZ).toMatchObject({ sector:'Undefined', market:'IDX · Equity' });      // as the Terminal shows it
    expect(by.FR0100).toMatchObject({ sector:'Fixed income', market:'Fixed income', place:'ID' });
  });
  it('puts the exact ticker first, then the tickers it starts, then the rest; a ticker opens the Terminal', () => {
    const hits = search('bbca', pages, insts, 'terminal');
    expect(hits.map(h => h.kind === 'ticker' ? h.inst.ticker : h.page)).toEqual(['BBCA', 'BBCA-W']);
    expect(hits.every(h => h.page === 'terminal')).toBe(true);
    expect(search('bbc', pages, insts, 'terminal').map(h => h.kind === 'ticker' && h.inst.ticker)).toEqual(['BBCA', 'BBCA-W', 'ABBC']);
  });
  it('matches company, sector, market and country as the Terminal does', () => {
    expect(search('central asia', pages, insts, 'terminal').map(h => h.kind === 'ticker' && h.inst.ticker)).toEqual(['BBCA']);
    expect(search('fixed income', pages, insts, 'terminal').map(h => h.kind === 'ticker' && h.inst.ticker)).toEqual(['FR0100']);
  });
  it('finds a page by a word of three letters or more; the Terminal page gives way to tickers', () => {
    expect(search('rad', pages, insts, 'terminal')).toEqual([{ kind:'page', page:'radar' }]);
    expect(search('ra', pages, insts, 'terminal').some(h => h.kind === 'page')).toBe(false);
    expect(search('back', pages, insts, 'terminal')).toEqual([{ kind:'page', page:'backtest' }]);
    expect(search('terminal', pages, [], 'terminal')).toEqual([{ kind:'page', page:'terminal' }]);
    expect(search('   ', pages, insts, 'terminal')).toEqual([]);
  });
  it('shows at most the limit', () => {
    const many = instrumentsOf(Array.from({ length: 30 }, (_, i) => ({ ticker:`AA${i}`, name:'x', type:'stock' })), []);
    expect(search('aa', pages, many, 'terminal')).toHaveLength(8);
  });
});

describe("a Terminal tab's price (UD194, shape C6)", () => {
  const Q = { d:'2026-12-10', c:9875, pd:'2026-12-09', pc:9630 };
  it('keeps the figures the Terminal of the tab sent for its own ticker only', () => {
    const w = make(); const t = w.open('terminal', 'BBCA')!, s = w.open('screener')!;
    expect(w.quote(t.id, 'BBRI', Q)).toBe(false);             // another ticker: a late message of the ticker before
    expect(w.quote(s.id, 'BBCA', Q)).toBe(false);             // a page that carries no ticker
    expect(w.quote(t.id, 'BBCA', Q)).toBe(true);
    expect(w.quote(t.id, 'BBCA', { ...Q })).toBe(false);      // the same figures change nothing
    expect(w.get(t.id)!.q).toEqual(Q);
  });
  it('drops figures that are no quote: a bad date, a date order, a zero or missing close', () => {
    for (const bad of [null, {}, { ...Q, d:'10 Dec' }, { ...Q, pd:Q.d }, { ...Q, c:0 }, { ...Q, pc:NaN }, { ...Q, c:'9875' }]) expect(validQuote(bad)).toBeNull();
    expect(validQuote({ ...Q, extra:1 })).toEqual(Q);
  });
  it('forgets them when the tab moves to another ticker or page; a duplicate copies them', () => {
    const w = make(); const t = w.open('terminal', 'BBCA')!;
    w.quote(t.id, 'BBCA', Q); w.duplicate([t.id]);
    expect(w.tabs[1].q).toEqual(Q); expect(w.tabs[1].q).not.toBe(Q);
    w.follow(t.id, 'BBRI'); expect(w.get(t.id)!.q).toBeUndefined();
    w.quote(t.id, 'BBRI', Q); w.navigate(t.id, 'terminal', 'BBRI'); expect(w.get(t.id)!.q).toEqual(Q);   // the same page and ticker
    w.navigate(t.id, 'screener'); expect(w.get(t.id)!.q).toBeUndefined();
  });
  it('are saved with the tab and restored only when valid and on a tab with a ticker', () => {
    const w = make(); const t = w.open('terminal', 'BBCA')!; w.quote(t.id, 'BBCA', Q);
    const saved = JSON.parse(JSON.stringify(w.save()));
    const back = make(); back.restore(saved); expect(back.tabs[0].q).toEqual(Q);
    saved.tabs[0].q = { ...Q, c:-1 }; const bad = make(); bad.restore(saved); expect('q' in bad.tabs[0]).toBe(false);
    saved.tabs[0] = { ...saved.tabs[0], page:'screener', sym:null, q:Q }; const noSym = make(); noSym.restore(saved); expect('q' in noSym.tabs[0]).toBe(false);
  });
  it('shows the price with commas, the change as an arrow and two decimals, and signed words in the hover', () => {
    expect(priceText(9875)).toBe('9,875'); expect(priceText(7234.5)).toBe('7,234.50'); expect(priceText(58)).toBe('58');
    expect(changeOf(Q)).toEqual({ dir:'up', arrow:'\u25B2 2.54%', abs:'+245', pct:'+2.54%' });
    expect(changeOf({ ...Q, c:9500 })).toEqual({ dir:'down', arrow:'\u25BC 1.35%', abs:'\u2212130', pct:'\u22121.35%' });
    expect(changeOf({ ...Q, c:9630 })).toEqual({ dir:'flat', arrow:'\u2013 0.00%', abs:'0', pct:'0.00%' });
    expect(changeOf({ ...Q, c:9630.2 }).dir).toBe('flat');     // a change that rounds to 0.00% is flat
    expect(dayText('2026-12-10')).toBe('Thu 10 Dec 2026'); expect(dayText('2026-01-05')).toBe('Mon 5 Jan 2026');
  });
});
