/* The ticker search (src/search.ts; the user 2026-12-06: the Terminal's box on the Broker P&L page): its ranking and the
   keys that open it. The box itself (its list, arrows, Enter, Escape, the focus) is checked in the browser
   (tests/look/check.mjs, steps K). */
import { describe, expect, it } from 'vitest';
import { opensOn, rankStocks, type Stock } from '../src/search.ts';

const LIST: Stock[] = [
  { t: 'BBCA', name: 'PT Bank Central Asia Tbk', sector: 'Financials' },
  { t: 'BCAP', name: 'PT MNC Kapital Indonesia Tbk', sector: 'Financials' },
  { t: 'ABBA', name: 'PT Mahaka Media Tbk', sector: 'Consumer Cyclicals' },
  { t: 'BCA', name: 'PT Contoh BCA Tbk', sector: 'Financials' },
  { t: 'ADRO', name: 'PT Alamtri Resources Indonesia Tbk', sector: 'Energy' },
  { t: 'CENT', name: 'PT Centratama Telekomunikasi Indonesia Tbk', sector: 'Infrastructures' },
];
const ks = (q: string) => rankStocks(LIST, q).map(s => s.t);

describe('the ranking: the exact ticker, then ticker prefixes, tickers holding the text, names, sectors', () => {
  it('puts the exact ticker first, then the tickers that start with the text, then those that hold it', () => {
    expect(ks('bca')).toEqual(['BCA', 'BCAP', 'BBCA']);
    expect(ks('BCA')).toEqual(ks('bca'));                                   // any case
  });
  it('then the names, a word that starts with the text before a name that holds it, then the sectors', () => {
    // "cent": CENT (the ticker) first; "Central" starts a word of BBCA's name; no name merely holding it here
    expect(ks('cent')).toEqual(['CENT', 'BBCA']);
    expect(ks('kapital')).toEqual(['BCAP']);
    expect(ks('energy')).toEqual(['ADRO']);
    // "ent" holds no ticker start: a name holding it (Centratama, Central), by ticker
    expect(ks('ent')).toEqual(['CENT', 'BBCA']);
  });
  it('an empty text lists every stock by ticker; a text nothing holds lists none', () => {
    expect(ks('')).toEqual(['ABBA', 'ADRO', 'BBCA', 'BCA', 'BCAP', 'CENT']);
    expect(ks('  ')).toHaveLength(6);
    expect(ks('zzzz')).toEqual([]);
  });
});

/** a keydown as the page sees it: the key, its modifiers, and the element that has the focus */
// inDialog: inside a popover or picker dialog; inWindow: inside a page window (.fw, a dialog the search opens over)
const el = (tagName: string, o: { editable?: boolean; inDialog?: boolean; inWindow?: boolean } = {}) => ({ tagName, isContentEditable: !!o.editable,
  closest: (s: string) => (o.inDialog && s.includes('dialog') ? {} : o.inWindow && s.includes('dialog') && !s.includes(':not(.fw)') ? {} : null) }) as unknown as EventTarget;
const key = (k: string, o: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean; isComposing: boolean; defaultPrevented: boolean; target: EventTarget }> = {}) =>
  ({ key: k, ctrlKey: false, metaKey: false, altKey: false, isComposing: false, defaultPrevented: false, target: el('BODY'), ...o });

describe('the keys that open it', () => {
  it('a letter or a digit typed outside a field opens it seeded with that character', () => {
    expect(opensOn(key('a'), false)).toBe('a');
    expect(opensOn(key('B'), false)).toBe('B');                               // Shift + b
    expect(opensOn(key('7'), false)).toBe('7');
    expect(opensOn(key('x', { target: el('TR') }), false)).toBe('x');         // a table row has the focus
    expect(opensOn(key('x', { target: el('BUTTON') }), false)).toBe('x');
  });
  it('Ctrl K and ⌘ K open it empty, wherever the focus is', () => {
    expect(opensOn(key('k', { ctrlKey: true }), false)).toBe('');
    expect(opensOn(key('K', { metaKey: true }), false)).toBe('');
    expect(opensOn(key('k', { ctrlKey: true, target: el('INPUT') }), false)).toBe('');
  });
  it('nothing in a field, a dialog or an editable text', () => {
    for (const t of ['INPUT', 'TEXTAREA', 'SELECT']) expect(opensOn(key('a', { target: el(t) }), false)).toBeNull();
    expect(opensOn(key('a', { target: el('DIV', { editable: true }) }), false)).toBeNull();
    expect(opensOn(key('a', { target: el('TD', { inDialog: true }) }), false)).toBeNull();     // a picker has the keyboard
  });
  it('inside a page window (the stock window, an expanded card) a letter opens it too (the user 2026-12-06: "di-enable juga di expandable panel ini")', () => {
    expect(opensOn(key('e', { target: el('TH', { inWindow: true }) }), false)).toBe('e');
    expect(opensOn(key('k', { ctrlKey: true, target: el('TR', { inWindow: true }) }), false)).toBe('');
    // the guards stay: a field of the window, Alt+B, composing
    expect(opensOn(key('a', { target: el('INPUT', { inWindow: true }) }), false)).toBeNull();
    expect(opensOn(key('b', { altKey: true, target: el('TH', { inWindow: true }) }), false)).toBeNull();
    expect(opensOn(key('a', { isComposing: true, target: el('TH', { inWindow: true }) }), false)).toBeNull();
  });
  it('nothing for another modifier, Alt+B, a composing input method, a handled key, or a key that is not a letter or a digit', () => {
    expect(opensOn(key('b', { altKey: true }), false)).toBeNull();              // Alt+B: the period picker
    expect(opensOn(key('a', { ctrlKey: true }), false)).toBeNull();
    expect(opensOn(key('c', { metaKey: true }), false)).toBeNull();
    expect(opensOn(key('k', { ctrlKey: true, altKey: true }), false)).toBeNull();
    expect(opensOn(key('a', { isComposing: true }), false)).toBeNull();
    expect(opensOn(key('a', { defaultPrevented: true }), false)).toBeNull();
    for (const k of [' ', 'Enter', 'Escape', 'ArrowDown', 'F1', 'Tab', '-', '/']) expect(opensOn(key(k), false)).toBeNull();
  });
  it('nothing while a popover, a menu, the period picker or the search itself holds the keyboard', () => {
    expect(opensOn(key('a'), true)).toBeNull();
    expect(opensOn(key('k', { ctrlKey: true }), true)).toBeNull();
  });
});
