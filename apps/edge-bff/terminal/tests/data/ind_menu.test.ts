// EXEC-IND-CARDS IC1 (user go 2026-11-01): the indicator menu's rows come from the registries, grouped and searchable
import { describe, expect, it } from 'vitest';
import { MENU_HIDDEN, NO_FLOW, heldBack, menuItems, menuRows, visibleItems } from '../../src/app/indMenu';
import { SINGLE_SECURITY } from '../../src/app/flowIndicators';
import IND from '../../src/data/indRegistry.json';
import FLOW from '../../src/data/flowRegistry.json';
import SHARES from '../../src/app/lab/shares/registry.json';
import menuSrc from '../../src/app/indMenu.ts?raw';
import { ALL_INPUTS } from '../../src/data/inputs';

describe('indicator menu rows', () => {
  const all = menuItems(IND as any[], FLOW as any);
  it('lists every technical and Flow indicator once, plus the base volume, except the hidden ones', () => {
    expect(all.length).toBe((IND as any[]).length + (FLOW as any).indicators.length + 1 - MENU_HIDDEN.size);
    expect(new Set(all.map(i => i.id)).size).toBe(all.length);
    expect(all.find(i => i.id === 'VOL')).toMatchObject({ kind:'Base', group:'Volume' });
    expect(all.find(i => i.id === 'FL24')).toMatchObject({ kind:'Flow', group:'Top Brokers', place:'Panel', unit:'%' });
    expect(all.find(i => i.id === 'I01')).toMatchObject({ kind:'Technical', group:'Trend', place:'Overlay' });
    // EXEC-IND-CARDS IC2: a Flow line on the price axis (FL17 Buy VWAP) and a mark under the candles (FL27) sit on the price chart
    expect(all.find(i => i.id === 'FL17')?.place).toBe('Overlay');
    expect(all.find(i => i.id === 'FL27')?.place).toBe('Overlay');
  });
  it('a bond page (prices, no volume, no broker files) has no volume and no volume indicator (M332), and its Flow rows are listed as not available', () => {
    const bond = menuItems(IND as any[], FLOW as any, new Set(['O', 'H', 'L', 'C'] as const));
    expect(bond.some(i => i.id === 'VOL')).toBe(false);
    const withVolume = (IND as any[]).filter(r => /V/.test(r.req)).map(r => r.id);
    expect(withVolume.length).toBeGreaterThan(0);
    expect(bond.filter(i => withVolume.includes(i.id))).toEqual([]);
    const hiddenPriceOnly = [...MENU_HIDDEN].filter(id => (IND as any[]).some(r => r.id === id && !withVolume.includes(id))).length;
    expect(bond.filter(i => i.kind !== 'Flow').length).toBe((IND as any[]).length - withVolume.length - hiddenPriceOnly);       // every price-only indicator stays
    expect(bond.filter(i => i.kind !== 'Flow').some(i => i.na)).toBe(false);
  });
  /* EXEC-CRYPTO-PAGES T2 (the user 2026-12-25: "indikator FL, flow ... kalau current selected asset adalah crypto, ataupun di
     luar saham Indonesia, maka it should be muted warnanya dan tidak bisa diklik"): an instrument without broker data, a coin
     (prices and volume) or a bond, lists every Flow indicator the menu has, each marked not available; a stock marks none */
  it('an instrument without broker data lists the Flow indicators as not available, whatever else it has', () => {
    const flowIds = (FLOW as any).indicators.map((r: any) => r.id).filter((id: string) => !MENU_HIDDEN.has(id));
    for (const have of [new Set(['O', 'H', 'L', 'C', 'V'] as const), new Set(['O', 'H', 'L', 'C'] as const), new Set(['O', 'H', 'L', 'C', 'V', 'single'] as const)]) {
      const rows = menuItems(IND as any[], FLOW as any, have as any), flow = rows.filter(i => i.kind === 'Flow');
      expect(flow.map(i => i.id).sort()).toEqual([...flowIds].sort());                 // every one the menu has
      expect(flow.map(i => i.id)).toEqual(all.filter(i => i.kind === 'Flow').map(i => i.id));   // in a stock's order, family by family
      expect(flow.every(i => i.na === NO_FLOW)).toBe(true);
      expect(rows.filter(i => i.kind !== 'Flow').some(i => i.na)).toBe(false);
    }
    expect(all.some(i => i.na)).toBe(false);                                         // a stock: nothing is marked
    expect(menuItems(IND as any[], FLOW as any, new Set(['O', 'H', 'L', 'C', 'flow'] as const)).some(i => i.na)).toBe(false);   // an index keeps its own rule
  });
  it('a row that is not available is drawn without a tab stop, a star or an Add that can be pressed, and is never added', () => {
    expect(menuSrc).toMatch(/if \(i\.na\) return `<div class="im-row na" role="listitem" aria-disabled="true"/);
    expect(menuSrc).toMatch(/class="im-add" disabled title=/);
    expect(menuSrc).toMatch(/if \(i\.na\) return;\s+\/\/ listed for this instrument, never added/);
    expect(menuSrc.match(/\.im-row\[data-id\]:not\(\.na\)/g)?.length).toBe(4);          // Enter in the search, a click, the keys, the arrows
    expect(menuSrc).toMatch(/if \(!b \|\| b\.classList\.contains\('na'\)\) return;/);   // a muted family is not a place to go
  });
  it('EXEC-IHSG-FLOW: an index page hides the Flow indicators built on lots or a per-share price, keeps the rest', () => {
    const idx = menuItems(IND as any[], FLOW as any, new Set(['O', 'H', 'L', 'C', 'flow'] as const));
    const flow = idx.filter(i => i.kind === 'Flow').map(i => i.id);
    for (const id of ['FL01', 'FL03', 'FL05', 'FL06', 'FL07', 'FL08', 'FL09', 'FL13', 'FL14', 'FL15', 'FL17', 'FL18', 'FL19',
      'FL20', 'FL27', 'FL31', 'FL39']) expect(flow).not.toContain(id);
    for (const id of ['FL02', 'FL04', 'FL10', 'FL11', 'FL12', 'FL16', 'FL21', 'FL22', 'FL23', 'FL24', 'FL25', 'FL26', 'FL28',
      'FL29', 'FL30', 'FL32', 'FL33', 'FL34', 'FL37', 'FL38']) expect(flow).toContain(id);
    const hiddenFlow = [...MENU_HIDDEN].filter(id => id.startsWith('FL') && !SINGLE_SECURITY.has(id)).length;   // not counted twice
    // the ones that read a dataset published per stock (the registry's `needs`: FL58-FL62) are left out by the same rule (oneSecurity)
    const perStock = (FLOW as any).indicators.filter((r: any) => r.needs && !SINGLE_SECURITY.has(r.id)).length;
    expect(flow.length).toBe((FLOW as any).indicators.length - SINGLE_SECURITY.size - perStock - hiddenFlow);
    for (const id of ['FL53', 'FL54', 'FL57', 'FL58', 'FL62']) expect(flow).not.toContain(id);
    for (const id of ['FL55', 'FL56']) expect(flow).toContain(id);                          // Rupiah adds up
    for (const id of ['FL42', 'FL43', 'FL44', 'FL45']) expect(flow).not.toContain(id);      // a price per share (2026-11-05)
    for (const id of ['FL40', 'FL41', 'FL46', 'FL47', 'FL48']) expect(flow).toContain(id);
  });
  it('groups, favorites and search', () => {
    expect(visibleItems(all, 'f:Top Brokers', '', new Set()).every(i => i.group === 'Top Brokers' && i.kind === 'Flow')).toBe(true);
    expect(visibleItems(all, 't:Volume', '', new Set())[0].id).toBe('VOL');
    expect(visibleItems(all, 'fav', '', new Set(['FL24', 'I01'])).map(i => i.id).sort()).toEqual(['FL24', 'I01']);
    // QA round 3: words match from their start; "rsi" finds RSI, not "Net Buy Persistence"; "pers" still does
    const names = (q: string) => visibleItems(all, 'all', q, new Set()).map(i => i.name);
    expect(names('rsi').some(n => /Persistence/.test(n))).toBe(false);
    expect(names('pers').some(n => /Persistence/.test(n))).toBe(true);
    expect(visibleItems(all, 'fav', 'fl24', new Set()).map(i => i.id)).toEqual(['FL24']);      // a search looks everywhere
    expect(visibleItems(all, 'all', '', new Set()).length).toBe(all.length);
  });
});

// user 2026-11-01: a filter by group type (Technical, with the base volume, or Flow) narrows every view; units read as text
import { ofKind, unitText, visibleItems as visible2, menuItems as items2 } from '../../src/app/indMenu';
import IREG from '../../src/data/indRegistry.json';
import FREG from '../../src/data/flowRegistry.json';
describe('group-type filter and unit text', () => {
  const all = items2(IREG as any[], FREG as any);
  it('Technical keeps the technical rows and the volume, Flow the Flow rows, in a group, a search and favorites', () => {
    expect(visible2(all, 'all', '', new Set(), 'Flow').every(i => i.kind === 'Flow')).toBe(true);
    expect(visible2(all, 'all', '', new Set(), 'Technical').some(i => i.kind === 'Base')).toBe(true);
    expect(visible2(all, 'all', 'balance', new Set(), 'Technical').filter(i => i.kind === 'Flow')).toEqual([]);
    expect(visible2(all, 'fav', '', new Set(['FL24', 'I13']), 'Flow').map(i => i.id)).toEqual(['FL24']);
    expect(visible2(all, 'all', '', new Set(), 'all').length).toBe(all.length);
    expect(ofKind(all.find(i => i.id === 'VOL')!, 'Flow')).toBe(false);
  });
  it('writes a unit as text', () => {
    expect([unitText('0-100'), unitText('lot|IDR'), unitText('-1..1'), unitText('%')]).toEqual(['0–100', 'lot / IDR', '−1 to 1', '%']);
    // every registry unit reads as words, never a code with underscores
    const units = [...new Set(all.map(i => i.unit))];
    expect(units.map(unitText).filter(u => /_/.test(u))).toEqual([]);
    expect([unitText('index_0_100'), unitText('percent_signed'), unitText('price_difference_nonnegative')]).toEqual(['0–100', '%', 'price change']);
  });
});

// EXEC-TERMINAL-IND-EDIT (user 2026-11-05): I37, I41 (Terminal menu only) and FL07, FL35, FL36 are not offered anywhere in
// the menu (groups, search, favorites), while their definitions stay in the registries
describe('indicators hidden from the menu', () => {
  const all = menuItems(IND as any[], FLOW as any);
  it('are the agreed ids and exist in the registries', () => {
    expect([...MENU_HIDDEN].sort()).toEqual(['FL07', 'FL35', 'FL36', 'I37', 'I41']);
    for (const id of MENU_HIDDEN) expect([...(IND as any[]), ...(FLOW as any).indicators].some(r => r.id === id), id).toBe(true);
  });
  it('appear in no group, search or favorites view', () => {
    for (const id of MENU_HIDDEN) {
      expect(all.some(i => i.id === id), id).toBe(false);
      expect(visibleItems(all, 'all', id.toLowerCase(), new Set()).some(i => i.id === id), `search ${id}`).toBe(false);
      expect(visibleItems(all, 'fav', '', new Set([id])), `favorite ${id}`).toEqual([]);
    }
    expect(visibleItems(all, 'all', 'relative volume', new Set()).map(i => i.id)).toEqual([]);
  });
});

// EXEC-MU-ACCOUNTS "A preview release stage" (the user 2026-11-23): an entry the page build marks `release` (a preview
// item) that the catalog does not list for the principal is left out of the menu, not shown locked
describe('preview entries', () => {
  const ind = (IND as any[])[0], flow = (FLOW as any).indicators[0], other = (IND as any[])[1];
  const marked = [{ ...ind, release:'preview' }, ...(IND as any[]).slice(1)];
  const flows = { ...(FLOW as any), indicators:[{ ...flow, release:'preview' }, ...(FLOW as any).indicators.slice(1)] };
  const rows = menuItems(marked, flows);
  const locks = (held: string[]) => ({ guest:false, ticker:() => false, feature:() => false,
    item:(_k: 'indicator' | 'flow_indicator', id: string) => !held.includes(id) });
  it('carries the mark from the registry entry', () => {
    expect(rows.find(i => i.id === ind.id)?.release).toBe('preview');
    expect(rows.find(i => i.id === flow.id)?.release).toBe('preview');
    expect(rows.find(i => i.id === other.id)?.release).toBeUndefined();
  });
  it('leaves a preview entry out for a principal the catalog does not list it for, and keeps it for its holder', () => {
    const paid = locks([other.id]);                                       // holds the released one only
    const shown = rows.filter(i => !heldBack(i, paid)).map(i => i.id);
    expect(shown).not.toContain(ind.id);
    expect(shown).not.toContain(flow.id);
    expect(shown).toContain(other.id);
    expect(shown).toContain('VOL');
    // a released entry outside the plan stays in the menu (shown locked, as before)
    expect(rows.filter(i => !heldBack(i, locks([]))).map(i => i.id)).toContain(other.id);
    const admin = locks([ind.id, flow.id, other.id]);
    expect(rows.filter(i => !heldBack(i, admin)).map(i => i.id)).toEqual(expect.arrayContaining([ind.id, flow.id]));
    expect(rows.filter(i => !heldBack(i, undefined))).toHaveLength(rows.length);   // no locks (the fixture page): all
  });
  it('menuRows, the list initIndMenu builds the menu from, leaves the entry out for paid, guest and a catalog that failed; keeps it for its holder and without locks', () => {
    const ALL = ALL_INPUTS;
    const ids = (l: any) => menuRows(marked, flows, ALL, l).map(i => i.id);
    for (const l of [locks([other.id]), { ...locks([]), guest:true }, locks([])]) {     // paid, guest, a catalog that could not be read
      expect(ids(l)).not.toContain(ind.id);
      expect(ids(l)).not.toContain(flow.id);
      expect(ids(l)).toContain(other.id);
    }
    expect(ids(locks([ind.id, flow.id, other.id]))).toEqual(expect.arrayContaining([ind.id, flow.id]));
    expect(ids(undefined)).toEqual(menuItems(marked, flows, ALL).map(i => i.id));
  });
  it('the menu is built from menuRows (the filter cannot be dropped from initIndMenu alone)', () => {
    const init = menuSrc.slice(menuSrc.indexOf('export function initIndMenu'));
    expect(init).toMatch(/const items = menuRows\(/);
    expect(init).not.toMatch(/menuItems\(/);
  });
  it('a search does not find a preview entry left out', () => {
    const paid = locks([]);
    expect(visibleItems(rows.filter(i => !heldBack(i, paid)), 'all', ind.name, new Set()).map(i => i.id)).not.toContain(ind.id);
  });
});

/* EXEC-ALPHA-GROUP (the user 2026-12-06: "kita buat satu grouping indikator, isinya adalah indikator alpha"; answered "10
   indikator Alpha" and "Muncul di keduanya"): a group the registries name in `collections` lists its indicators, Technical
   and Flow alike, and each stays in its own category or family. Read from the registry files themselves (lab entries
   included: the page tests run the public build, which leaves them out). */
import { collectionNames } from '../../src/app/indMenu';
// @ts-expect-error: the Terminal's tsconfig has no Node types; vitest runs in Node
import { readFileSync } from 'node:fs';
describe('the EDGE collection', () => {
  const raw = (f: string) => JSON.parse(readFileSync(new URL(`../../src/data/${f}`, import.meta.url), 'utf8'));
  const ind = raw('indRegistry.json'), flow = raw('flowRegistry.json');
  const rows = menuItems(ind, flow);
  // EXEC-ALPHA-STOCHASTIC (2026-12-14): I63-I66 join the group (the plan's "collections: [\"Alpha\"]", the user's go);
  // EXEC-ALPHA-SMI-MTF (2026-12-14): I67 EDGE SMI Multitimeframe, the same series' fifth indicator
  // EXEC UD1160 (2027-01-01): I69 EDGE Price Structure V3, on the beta alone
  it('lists the sixteen EDGE indicators, Technical and Flow, from the registry mark only', () => {
    expect(collectionNames(rows)).toEqual(['EDGE']);
    const alpha = visibleItems(rows, 'c:EDGE', '', new Set());
    expect(alpha.map(i => i.id).sort()).toEqual(['FL53', 'FL54', 'I54', 'I56', 'I57', 'I58', 'I59', 'I60', 'I61', 'I62', 'I63', 'I64', 'I65', 'I66', 'I67', 'I69']);
    expect(new Set(alpha.map(i => i.kind))).toEqual(new Set(['Technical', 'Flow']));
    // the mark follows the registries: every entry marked is listed, none else
    const marked = [...ind, ...flow.indicators].filter((r: any) => r.collections?.includes('EDGE')).map((r: any) => r.id).sort();
    expect(alpha.map(i => i.id).sort()).toEqual(marked);
  });
  it('keeps each in its own group too, and in a search once', () => {
    expect(visibleItems(rows, 't:Trend', '', new Set()).map(i => i.id)).toEqual(expect.arrayContaining(['I56', 'I57', 'I58', 'I61']));
    expect(visibleItems(rows, 'f:Transactions', '', new Set()).map(i => i.id)).toEqual(expect.arrayContaining(['FL53', 'FL54']));
    expect(visibleItems(rows, 'all', 'alpha kama', new Set()).map(i => i.id)).toEqual(['I58']);
    expect(rows.filter(i => i.id === 'I58')).toHaveLength(1);
  });
  it('an indicator outside the collection, and a group that is not one, list nothing extra', () => {
    expect(rows.find(i => i.id === 'I55')?.collections).toBeUndefined();     // Inside Bar Detection: not an EDGE indicator
    expect(rows.find(i => i.id === 'FL55')?.collections).toBeUndefined();
    expect(visibleItems(rows, 'c:Nope', '', new Set())).toEqual([]);
  });
});

/* EXEC-TERMINAL-REFINE R18 (the user 2026-12-15: "Misalkan average directional index. Ini kan singkatannya ADX. Kalau saya
   klik ADX, maka indikatornya tidak appear"): the menu's search is the one shared with the Screener and the Backtest
   (shared/indicator-search.ts), over the registries' own words: the short name, the code, the key and the names of the
   lines (ADX, +DI, −DI), the initials of the name, the start of a word, the group, one typing slip */
describe('R18: the shared indicator search over the registries', () => {
  const rows = menuItems(IND as any[], FLOW as any);
  const ids = (q: string) => visibleItems(rows, 'all', q, new Set()).map(i => i.id);
  it('ADX finds Average Directional Index first, as its line ADX, its key, its short name DMI and its initials ADI do', () => {
    for (const q of ['ADX', 'adx', 'DMI', 'adi', '+DI', 'average directional', 'direc']) expect(ids(q)[0], q).toBe('I07');
    expect(rows.find(i => i.id === 'I07')).toMatchObject({ key:'adx', outs:['ADX', '+DI', '-DI'] });
  });
  it('other abbreviations put their indicator first: RSI, MACD, OBV, VWAP, ATR, CCI, MFI, ROC, BB, a Flow code', () => {
    const first: Record<string, string> = { rsi:'I13', macd:'I06', obv:'I40', vwap:'I43', atr:'I30', cci:'I19', roc:'I17', bb:'I27', fl34:'FL34', vroc:'I39' };
    for (const [q, id] of Object.entries(first)) expect(ids(q)[0], q).toBe(id);
    expect(ids('mfi')).toEqual(expect.arrayContaining(['I47']));
  });
  it('a typing slip on a longer word still finds it, after the exact and prefix matches', () => {
    expect(ids('stochastik')).toEqual(expect.arrayContaining(['I15']));
    expect(ids('bolinger')).toEqual(expect.arrayContaining(['I27', 'I28', 'I29']));
    expect(ids('awesome oscilator')[0]).toBe('I24');
    const q = ids('momentun'); expect(q).toContain('I18');
  });
  it('what must not match: a word inside a word, a short code one letter away, gibberish, a hidden indicator', () => {
    expect(ids('rsi').some(id => /Persistence/.test(rows.find(i => i.id === id)!.name))).toBe(false);
    expect(ids('dmx')).toEqual([]);
    expect(ids('xyzzy')).toEqual([]);
    expect(ids('qqqq zzzz')).toEqual([]);
    for (const id of MENU_HIDDEN) expect(ids(id.toLowerCase())).not.toContain(id);
  });
});

describe('no entry is left out of the window without a word (ERRORS M1979, the user 2027-01-01: "ga ada")', () => {
  const reg = { families:(FLOW as any).families as string[], indicators:[...(FLOW as any).indicators, ...(SHARES as any[]).filter(r => !r.of)] }, rows = menuItems(IND as any[], reg);
  it('every Flow indicator, the lab\'s own of a share too, stands in it under a family it names, and its name finds it', () => {
    for (const r of reg.indicators) { if (MENU_HIDDEN.has(r.id)) continue; expect(rows.some(i => i.id === r.id), `${r.id} ${r.name}: not in the window`).toBe(true); expect(reg.families, `${r.id}: its family is none of the window's`).toContain(r.family); expect(visibleItems(rows, 'all', r.name.slice(0, 5).toLowerCase(), new Set()).some(i => i.id === r.id), `${r.id}: not found by its name`).toBe(true) }
  });
  it('one whose family nobody named is listed all the same, after the others', () => { const x = menuItems([], { families:['Share'], indicators:[{ id:'A', name:'A', family:'New', place:'pane' }, { id:'B', name:'B', family:'Share', place:'pane' }] }); expect(x.filter(i => i.kind === 'Flow').map(i => i.id)).toEqual(['B', 'A']) });
});
