/* EXEC-UI-CONSISTENCY decision 1A (UI_TABLES_LAYOUT.md T9): the page's sortable lists use the shared rule
   (shared/table-sort.ts) through src/sort.ts, multiple by default, the list's own order shown while no key is set. */
import { describe, expect, it } from 'vitest';
import { ariaSort, clickSort, keysOf, labelHtml, markHtml, noteHtml, orderBy, type SortKey } from '../src/sort.ts';

const base: SortKey[] = [{ k: 'unr', dir: 1 }];
const rows = [{ t: 'BBBB', unr: -5, chg: 1 }, { t: 'AAAA', unr: -9, chg: 1 }, { t: 'CCCC', unr: -1, chg: 3 }];
const val = (r: (typeof rows)[number], k: string) => (r as Record<string, number | string>)[k];

describe('T9 through the shared rule', () => {
  it('no key: the default order shows its mark; a click on another column sorts by it alone, figures highest first', () => {
    expect(keysOf([], base)).toEqual(base);
    expect(markHtml(keysOf([], base), 'unr')).toContain('▲');
    expect(clickSort([], base, 'chg', false)).toEqual([{ k: 'chg', dir: -1 }]);
    expect(clickSort([], base, 't', true)).toEqual([{ k: 't', dir: 1 }]);
  });
  it('a click on the default column turns it round (never a click that changes nothing)', () => {
    expect(clickSort([], base, 'unr', false)).toEqual([{ k: 'unr', dir: -1 }]);
  });
  it('multiple: a second column is added with its rank, a second click turns it round, a third takes it out', () => {
    let ks = clickSort([], base, 'chg', false);
    ks = clickSort(ks, base, 't', true);
    expect(ks).toEqual([{ k: 'chg', dir: -1 }, { k: 't', dir: 1 }]);
    expect(markHtml(ks, 'chg')).toBe('<span class="sar" aria-hidden="true">▼1</span>');
    expect(markHtml(ks, 't')).toBe('<span class="sar" aria-hidden="true">▲2</span>');
    expect(markHtml(ks, 'unr')).toBe('<span class="sar" aria-hidden="true"></span>');
    expect(ariaSort(ks, 't')).toBe('ascending'); expect(ariaSort(ks, 'unr')).toBe('none');
    ks = clickSort(ks, base, 't', true); expect(ks[1]).toEqual({ k: 't', dir: -1 });
    ks = clickSort(ks, base, 't', true); expect(ks).toEqual([{ k: 'chg', dir: -1 }]);
  });
  it('rows in the order of the keys (stable, text A to Z), the default order when none', () => {
    expect(orderBy(rows, base, val).map(r => r.t)).toEqual(['AAAA', 'BBBB', 'CCCC']);
    // two keys add their ranks (UD250): chg ↓ ranks C 1, A and B 2; t ↑ ranks A 1, B 2, C 3; sums A 3, B 4, C 4; C before B by chg
    expect(orderBy(rows, [{ k: 'chg', dir: -1 }, { k: 't', dir: 1 }], val).map(r => r.t)).toEqual(['AAAA', 'CCCC', 'BBBB']);
    expect(orderBy(rows, [], val)).toEqual(rows);
  });
  it('the note names an order of two keys with Clear sort; none for one key', () => {
    expect(noteHtml([{ k: 'chg', dir: -1 }], k => k)).toBe('');
    const n = noteHtml([{ k: 'chg', dir: -1 }, { k: 't', dir: 1 }], k => ({ chg: 'Price 3M', t: 'Ticker' })[k] as string);
    expect(n).toContain('Ranked by Price 3M ↓ + Ticker ↑'); expect(n).toContain('data-sclr'); expect(n).toContain('Clear sort');
  });
  it('a label and its mark', () => {
    expect(labelHtml('Group net lots', [{ k: 'x', dir: -1 }], 'x')).toBe('Group net lots <span class="sar" aria-hidden="true">▼</span>');
  });
});
