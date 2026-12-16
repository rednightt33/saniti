/* The condition window's search (src/condwin.ts). EXEC-TERMINAL-REFINE R18 (the user 2026-12-15: "saat ini search indicator
   tidak bisa menggunakan search by keyword atau berdasarkan singkatan ... Ini berlaku di screener, terminal, dan backtest
   indicator search ya"): the search shared with the Terminal and the Screener (shared/indicator-search.ts). A catalog row
   is found by the Screener's own words of its entry (screener/src/entries.ts entryFields: name, short name, code, key, the
   names of its lines, synonyms, group, description), a Backtest preset by its label; both by the group's rail name and,
   last, by the names of their conditions. The best matches come first (exact, initials, the start of a word, the group, one
   typing slip, the text), then the order the viewer chose. Kept apart from condwin.ts (which reaches the DOM) so it is
   tested on its own (tests/cwsearch.test.ts). */
import { entryFields, type Entry } from '../../screener/src/entries.ts';
import { searchCache, searchRank, type SearchFields, type SearchIndex } from '../../shared/indicator-search.ts';

/** the part of a window row the search reads: its name, code, description, category, catalog entry and condition names */
export interface SearchRow { n: string; c: string; ds: string; g: string; e?: Entry; opts: readonly (readonly [string, string, boolean])[] }

/** a row's search words; `groupName` is its category as the rail shows it ("Flow & bandarmology") */
export function rowFields(r: SearchRow, groupName: string): SearchFields {
  const f: SearchFields = r.e ? entryFields(r.e) : { name: r.n, id: r.c || null };
  return { ...f, groups: [...(f.groups ?? []), groupName], text: [r.ds, ...r.opts.map(x => x[1])] };
}
/** a row's search words prepared once per row (the rows are made again when the catalogs change) */
export const rowSearch = (groupName: (g: string) => string) => searchCache((r: SearchRow) => rowFields(r, groupName(r.g)));

/** the rows `ids` of R a query keeps, best first, then in `order`; with no query, `ids` in `order` */
export function searchIds<R extends SearchRow>(R: readonly R[], ids: readonly number[], q: string, indexOf: (r: R) => SearchIndex,
  order: (a: number, b: number) => number): number[] {
  if (!q.trim()) return [...ids].sort(order);
  const rank = new Map(ids.map(i => [i, searchRank(indexOf(R[i]), q)]));
  return ids.filter(i => rank.get(i)! > 0).sort((a, b) => rank.get(a)! - rank.get(b)! || order(a, b));
}
