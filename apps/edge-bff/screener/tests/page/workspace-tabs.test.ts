/* WORKSPACE-TABS (PLAN.md; the user's decisions of 2026-12-10): the model of the shell's tabs (shared/workspace-tabs.ts,
   built to static/edge-workspace.js) and its search. The shell module has no page of its own, so its pure parts are tested
   here, beside the other shared module the pages read (logos.test.ts); the tabs in the shell are tested in Chromium
   (tests/test_workspace_tabs_browser.py). Pages are named by the shell's rail at run time; the names below are fixtures. */
import { describe, expect, it } from 'vitest';
import { ID_CHARS, KEPT_LOADED, MAX_TABS, NEW, RECENT_MAX, TAB_ID, Workspace, changeOf, dayText, priceText, randomTabId, search, validFace, validQuote,
  OPEN_BEAT, OPEN_TTL, OPEN_WINDOWS, WIN_ID, WS_KEY, copyPairs, copyText, openTabs, withOpen } from '../../../shared/workspace-tabs.ts';
import { instrumentsOf } from '../../../shared/instruments.ts';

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
    expect(by.ZZZZ).toMatchObject({ sector:'Other', market:'IDX · Equity' });      // never "Undefined" (UD715 b, terminal/tests/data/instruments.test.ts)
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

/* UD440 B (the user 2026-12-18, "B"): a tab's id is unique across the browser's windows. The Terminal keeps a tab's chart
   arrangement and its charts 2-4 by the tab's id (terminal/src/app/grid/syncState.ts); the ids were a count per window
   ('t' + 1, 2, 3 from the highest id restored), so two windows gave their new tabs the same ids, and a closed last tab's id
   came back after a reload. */
describe('UD440 B: tab ids unique across windows', () => {
  it('a new id is t and ID_CHARS random letters or digits, in the form every saved workspace holds', () => {
    const w = make();
    for (let i = 0; i < MAX_TABS; i++) w.open('radar');
    for (const t of w.tabs) { expect(t.id).toMatch(TAB_ID); expect(t.id).toHaveLength(1 + ID_CHARS) }
    expect(randomTabId(n => Uint8Array.from({ length:n }, (_, i) => i))).toBe('t01234567');
    expect(randomTabId(n => new Uint8Array(n).fill(255))).toBe('t' + '3'.repeat(ID_CHARS));   // 255 % 36
    expect(randomTabId(n => new Uint8Array(n).fill(35))).toBe('t' + 'z'.repeat(ID_CHARS));
  });
  it('two windows open at once, each opening its own tabs, never give two tabs one id (both restored the same workspace)', () => {
    const before = make(); before.open('terminal', 'BBCA'); before.open('screener');
    const saved = JSON.parse(JSON.stringify(before.save()));
    const a = make(), b = make(); a.restore(saved); b.restore(saved);
    const restored = new Set(a.tabs.map(t => t.id));
    for (let i = 0; i < MAX_TABS - 2; i++) { a.open('terminal', 'BBRI'); b.open('terminal', 'TLKM') }
    const newA = a.tabs.filter(t => !restored.has(t.id)).map(t => t.id), newB = b.tabs.filter(t => !restored.has(t.id)).map(t => t.id);
    expect(newA).toHaveLength(MAX_TABS - 2); expect(newB).toHaveLength(MAX_TABS - 2);
    expect(newA.filter(id => newB.includes(id))).toEqual([]);
    /* and a duplicate made in each window */
    a.close([a.tabs.at(-1)!.id]); b.close([b.tabs.at(-1)!.id]);
    a.duplicate([a.tabs[0].id]); b.duplicate([b.tabs[0].id]);
    expect(a.current!.id).not.toBe(b.current!.id);
  });
  it('a closed tab\'s id is not given to a new tab after a reload (it would open on the closed tab\'s settings)', () => {
    const w = make(); w.open('terminal', 'BBCA'); w.open('terminal', 'BBRI'); const last = w.open('terminal', 'TLKM')!;
    w.close([last.id]);
    const back = make(); back.restore(JSON.parse(JSON.stringify(w.save())));
    const ids2 = Array.from({ length:5 }, () => { const t = back.open('terminal', 'ASII')!; const id = t.id; back.close([id]); return id });
    expect(ids2).not.toContain(last.id);
  });
  it('a workspace saved with the old ids (t1, t2, tz) restores them as they are, and a new id never takes one of them', () => {
    const w = make();
    expect(w.restore({ v:1, tabs:[{ id:'t1', page:'terminal', sym:'BBCA', pinned:false }, { id:'t2', page:'radar', sym:null, pinned:false },
      { id:'tz', page:'screener', sym:null, pinned:true }], active:'t2', recent:[] })).toBe(true);
    expect(w.tabs.map(t => t.id).sort()).toEqual(['t1', 't2', 'tz']);
    expect(w.active).toBe('t2');
    const held = ['t1', 't2', 'tz'];
    /* a source of ids that gives a held one first: the model takes the next */
    const given = ['t1', 'tz', 't3'];
    const v = new Workspace(p => PAGES.includes(p), p => p === 'terminal', () => 0, () => given.shift()!);
    v.restore({ v:1, tabs:held.map(id => ({ id, page:'radar', sym:null, pinned:false })), active:'t1', recent:[] });
    expect(v.open('screener')!.id).toBe('t3');
    /* a source that only gives held or malformed ids: the browser's own random ids */
    const bad = new Workspace(p => PAGES.includes(p), p => p === 'terminal', () => 0, () => 'T-1');
    expect(bad.open('screener')!.id).toMatch(TAB_ID);
  });
});

/* UD439 B (the user 2026-12-18, "B"): a duplicated tab starts from its source tab's own settings. The model names the
   source on the copy (`from`) until the copy's page has loaded once; the frame carries it as data-from, and the Terminal
   takes the source's charts 2-4 and arrangement (terminal/tests/data/multichart_sync.test.ts, the browser check
   verification/terminal_api/terminal_look/multichart_sync_check.mjs path 8). */
describe('UD439 B: a copy names its source until its page has loaded', () => {
  it('a duplicate names the tab it copies; a copy of a copy not yet loaded names the first source; a loaded one names itself', () => {
    const w = make(); const a = w.open('terminal', 'BBCA')!;
    expect(a.from).toBeUndefined();
    w.duplicate([a.id]); const c = w.current!;
    expect(c.id).not.toBe(a.id); expect(c.from).toBe(a.id);
    w.duplicate([c.id]); const cc = w.current!;
    expect(cc.from).toBe(a.id);                                   // c has no settings of its own yet: a's
    expect(w.started(c.id)).toBe(true); expect(w.get(c.id)!.from).toBeUndefined();
    expect(w.started(c.id)).toBe(false);                          // once
    w.duplicate([c.id]); expect(w.current!.from).toBe(c.id);      // c has loaded: its own settings
    expect(w.started(a.id)).toBe(false);                          // a tab that is no copy
  });
  it('several tabs duplicated at once: each copy names its own source', () => {
    const w = make(); const a = w.open('terminal', 'BBCA')!, b = w.open('terminal', 'BBRI')!;
    w.activate(a.id); w.activate(b.id, 'toggle');
    expect(w.duplicate(w.targets(a.id))).toBe(2);
    expect(w.tabs.map(t => [t.sym, t.from ? w.get(t.from)!.sym : null])).toEqual([['BBCA', null], ['BBCA', 'BBCA'], ['BBRI', null], ['BBRI', 'BBRI']]);
  });
  it('kept by a reload until the copy\'s page has loaded; a bad or self source is dropped', () => {
    const w = make(); const a = w.open('terminal', 'BBCA')!; w.duplicate([a.id]); const c = w.current!;
    const saved = JSON.parse(JSON.stringify(w.save()));
    const back = make(); back.restore(saved); expect(back.get(c.id)!.from).toBe(a.id);
    for (const bad of ['', 'T1', '__proto__', 7, c.id]) {
      const s2 = JSON.parse(JSON.stringify(saved)); s2.tabs.find((t: any) => t.id === c.id).from = bad;
      const x = make(); x.restore(s2); expect('from' in x.get(c.id)!).toBe(false);
    }
  });
  it('a copy moved to another page is no copy any more; a ticker change keeps it', () => {
    const w = make(); const a = w.open('terminal', 'BBCA')!; w.duplicate([a.id]); const c = w.current!;
    w.follow(c.id, 'BBRI'); expect(w.get(c.id)!.from).toBe(a.id);
    w.navigate(c.id, 'terminal', 'TLKM'); expect(w.get(c.id)!.from).toBe(a.id);
    w.navigate(c.id, 'screener'); expect(w.get(c.id)!.from).toBeUndefined();
  });
});

/* UD444 C (the user 2026-12-18, "Usul saya: C."): every tab still open in any EDGE window of this browser keeps its
   settings. A page cannot see the other windows, so each window's shell writes its open tabs in the saved value, under
   `open` (shared/workspace-open.ts); the Terminal keeps the entries of those tabs and lets the closed tabs' go first
   (terminal/tests/data/multichart_sync.test.ts, the browser check multichart_sync_check.mjs path 9). */
describe('UD444 C: each window\'s open tabs in the saved value', () => {
  const T0 = 1_800_000_000_000;
  const twelve = Array.from({ length:12 }, (_, i) => 't' + String(i).padStart(8, 'a'));
  it('a window writes its own list; the other windows\' lists stay while they count; its own goes when it closes', () => {
    let open = withOpen(null, 'waaaaaaaa', twelve.slice(0, 6), T0);
    open = withOpen(open, 'wbbbbbbbb', twelve.slice(6), T0 + 5);
    expect(Object.keys(open).sort()).toEqual(['waaaaaaaa', 'wbbbbbbbb']);
    expect(open.waaaaaaaa).toEqual({ t:twelve.slice(0, 6), at:T0 });
    const raw = JSON.stringify({ v:1, tabs:[], active:null, recent:[], open });
    expect([...openTabs(raw, T0 + OPEN_BEAT)].sort()).toEqual([...twelve].sort());   // 12 tabs over two windows: all open
    open = withOpen(open, 'waaaaaaaa', null, T0 + 10);                                // window A closes (pagehide)
    expect(Object.keys(open)).toEqual(['wbbbbbbbb']);
    expect([...openTabs(JSON.stringify({ v:1, open }), T0 + 20)].sort()).toEqual(twelve.slice(6).sort());
  });
  it(`a window that ended without removing its list (a crash, a kill) stops counting ${OPEN_TTL / 3_600_000} hours after its last write, and the next write drops it`, () => {
    const open = { waaaaaaaa:{ t:twelve.slice(0, 6), at:T0 }, wbbbbbbbb:{ t:twelve.slice(6), at:T0 + OPEN_TTL } };
    expect(openTabs(JSON.stringify({ v:1, open }), T0 + OPEN_TTL).size).toBe(12);            // still counting
    expect([...openTabs(JSON.stringify({ v:1, open }), T0 + OPEN_TTL + 1)].sort()).toEqual(twelve.slice(6).sort());
    expect(Object.keys(withOpen(open, 'wcccccccc', ['t1'], T0 + OPEN_TTL + 1)).sort()).toEqual(['wbbbbbbbb', 'wcccccccc']);
    /* an open window rewrites its list every OPEN_BEAT, so it never reaches the bound */
    let alive: ReturnType<typeof withOpen> = {};
    for (let t = T0; t <= T0 + 3 * OPEN_TTL; t += OPEN_BEAT * 30) alive = withOpen(alive, 'waaaaaaaa', ['t1'], t);
    expect(openTabs(JSON.stringify({ v:1, open:alive }), T0 + 3 * OPEN_TTL + OPEN_BEAT)).toEqual(new Set(['t1']));
  });
  it(`at most ${OPEN_WINDOWS} windows' lists are kept, the newest; anything not in the form is dropped`, () => {
    let open: ReturnType<typeof withOpen> = {};
    for (let i = 0; i < OPEN_WINDOWS + 5; i++) open = withOpen(open, 'w' + String(i).padStart(8, '0'), ['t' + i], T0 + i);
    expect(Object.keys(open)).toHaveLength(OPEN_WINDOWS);
    expect(Object.keys(open)).not.toContain('w00000000');
    expect(Object.keys(open)).toContain('w' + String(OPEN_WINDOWS + 4).padStart(8, '0'));
    const bad = { 'w-1':{ t:['t1'], at:T0 }, waaaaaaaa:{ t:'t1', at:T0 }, wbbbbbbbb:[1], wcccccccc:{ t:['t1', 'T2', 7, '__proto__'], at:T0 }, wdddddddd:{ t:['t3'], at:'now' } };
    expect(withOpen(bad, 'weeeeeeee', ['t4', 'bad'], T0)).toEqual({ wcccccccc:{ t:['t1'], at:T0 }, weeeeeeee:{ t:['t4'], at:T0 } });
    expect(openTabs(JSON.stringify({ open:bad }), T0)).toEqual(new Set(['t1']));
    for (const raw of [null, '', 'nope', '[]', '{"open":[1]}', '{"v":1}']) expect(openTabs(raw, T0).size).toBe(0);
    expect(WIN_ID.test('w' + randomTabId().slice(1))).toBe(true);
    expect(WS_KEY).toBe('edge-workspace-tabs');
  });
  it('the saved value with the lists still restores (the lists are not tabs)', () => {
    const w = make(); const a = w.open('terminal', 'BBCA')!;
    const saved = { ...w.save(), open:withOpen(null, 'waaaaaaaa', [a.id], T0) };
    const back = make(); expect(back.restore(JSON.parse(JSON.stringify(saved)))).toBe(true);
    expect(back.tabs.map(t => t.id)).toEqual([a.id]); expect('open' in back.save()).toBe(false);
  });
});

/* UD446 B (the user 2026-12-18, "Usul saya: B, karena itulah arti "duplikat" yang biasa"): a copy takes its source's
   settings as they are at the moment of Duplicate, the copies that do not open at once too. The shell hands the waiting
   copies to a loaded page of their kind at once ("copy:source" pairs; the Terminal takes them, terminal/tests/data/
   multichart_sync.test.ts), and offers those still waiting to the next page of their kind that starts. */
describe('UD446 B: the copies waiting for their source\'s settings', () => {
  it('three tabs duplicated together: three copies wait, each naming its own source; the sources\' loaded pages are asked first', () => {
    const w = make(); const a = w.open('terminal', 'BBCA')!, b = w.open('terminal', 'BBRI')!, c = w.open('terminal', 'TLKM')!, s = w.open('screener')!;
    w.activate(a.id); w.activate(b.id, 'toggle'); w.activate(c.id, 'toggle');
    expect(w.duplicate(w.targets(a.id))).toBe(3);
    expect(w.waiting().map(t => w.get(t.from!)!.sym)).toEqual(['BBCA', 'BBRI', 'TLKM']);
    expect(w.waiting('screener')).toEqual([]);
    expect(copyPairs(copyText(w.waiting('terminal').map(t => [t.id, t.from!])))).toEqual(w.waiting('terminal').map(t => [t.id, t.from]));
    /* the hosts: the loaded tabs of the copies' page, the sources first (here b's page loaded, a's not), never another page */
    const other = w.open('terminal', 'ASII')!;
    expect(w.hostsFor('terminal', [other.id, b.id, s.id])).toEqual([b.id, other.id]);
    expect(w.hostsFor('terminal', [s.id])).toEqual([]);
    /* a page took them: each copy is its own tab, and a copy of it names it */
    for (const t of w.waiting()) w.started(t.id);
    expect(w.waiting()).toEqual([]);
    const copyOfA = w.tabs[w.index(a.id) + 1]; w.close([other.id]);                    // room for one more (MAX_TABS)
    expect(w.duplicate([copyOfA.id])).toBe(1); expect(w.current!.from).toBe(copyOfA.id);
  });
  it('a reload keeps the copies still waiting (a page takes them when it starts)', () => {
    const w = make(); const a = w.open('terminal', 'BBCA')!, b = w.open('terminal', 'BBRI')!;
    w.activate(a.id); w.activate(b.id, 'toggle'); w.duplicate(w.targets(a.id));
    const back = make(); back.restore(JSON.parse(JSON.stringify(w.save())));
    expect(back.waiting().map(t => t.from)).toEqual([a.id, b.id]);
  });
  it('the pairs: two tab ids, two different tabs, each copy once; anything else is left out', () => {
    expect(copyPairs('t1:t2  tabc:t1')).toEqual([['t1', 't2'], ['tabc', 't1']]);
    expect(copyPairs('t1:t1 t1:t2:t3 T1:t2 t1: :t2 t3:t4 t3:t5')).toEqual([['t3', 't4']]);
    for (const bad of [null, undefined, 7, {}, ['t1:t2']]) expect(copyPairs(bad)).toEqual([]);
    expect(copyText([['t1', 't2'], ['t3', 't4']])).toBe('t1:t2 t3:t4');
  });
});

/* UD714, ERRORS M1167 (the user 2026-12-26, a coin's tab: "tidak ada logo"): a tab of an instrument the shell holds no list of */
describe('a coin\'s tab is written as its Terminal says', () => {
  const F = { label:'UNIUSDT', decimals:3, logo:'ab12cd34ef56' };
  it('takes the name, the decimals and the logo of its own ticker, keeps a part not sent again, and says when something changed', () => {
    const w = make(); const t = w.open('terminal', 'CRYPTO:UNI')!;
    expect(w.face(t.id, 'BBCA', F)).toBe(false);                           // a late message of the ticker before
    expect(w.face(t.id, 'CRYPTO:UNI', { label:'UNIUSDT', decimals:3 })).toBe(true);
    expect(w.face(t.id, 'CRYPTO:UNI', F)).toBe(true);                      // the logo, once the page's list is there
    expect(w.face(t.id, 'CRYPTO:UNI', { label:'UNIUSDT', decimals:3 })).toBe(false);
    expect([w.get(t.id)!.f, w.recent[0].f]).toEqual([F, F]);
  });
  it('is remembered with the tab and its Recently opened entry, goes with a copy, and leaves with the ticker', () => {
    const w = make(); const t = w.open('terminal', 'CRYPTO:UNI')!; w.face(t.id, 'CRYPTO:UNI', F); w.duplicate([t.id]);
    const again = make(); again.restore(JSON.parse(JSON.stringify(w.save())));
    expect([...again.tabs.map(x => x.f), again.recent[0].f]).toEqual([F, F, F]);
    again.follow(t.id, 'BBCA'); expect(again.get(t.id)!.f).toBeUndefined();
    again.follow(t.id, 'CRYPTO:UNI'); expect(again.get(t.id)!.f).toEqual(F);    // the copy still says it
    expect(again.open('terminal', 'CRYPTO:UNI')!.f).toEqual(F);
  });
  it('refuses what is no name, decimals or version', () => {
    expect([validFace(null), validFace({}), validFace({ label:'<b>' }), validFace({ label:'A B' }), validFace({ label:'x'.repeat(25) })]).toEqual([null, null, null, null, null]);
    expect(validFace({ label:'币USDT', decimals:99, logo:'../x' })).toEqual({ label:'币USDT' });
  });
  it('writes the price and its change with the source\'s decimals; without them as before', () => {
    expect([priceText(4.38, 3), priceText(48815.84, 2), priceText(0.00000387, 8), priceText(4.379), priceText(9875)]).toEqual(['4.380', '48,815.84', '0.00000387', '4.38', '9,875']);
    expect(changeOf({ d:'2026-12-26', c:4.379, pd:'2026-12-25', pc:4.412 }, 3).abs).toBe('\u22120.033');
  });
});
