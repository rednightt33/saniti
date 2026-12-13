/* EXEC-UI-CONSISTENCY decision 1A (the user 2026-12-12: "1A OK"; UI_TABLES_LAYOUT.md T9): the page's sortable lists (the
   Stocks table, the cards' broker lists, every window table) sort by the shared rule (shared/table-sort.ts), multiple by
   default: a click adds the column (figures highest first, names A to Z), a second turns it round, a third takes it out;
   with two keys or more each mark carries its rank and a line names the order with "Clear sort". A list's own order
   (`base`, its default) shows its mark while no key is set. No rule of its own here: only the page's markup around the
   shared one. */
import { sortClick, sortMark, sortNote, sortRows, type SortKey } from '../../shared/table-sort.ts';
import { esc } from './model.ts';
import { W } from './words.ts';

export type { SortKey };
/** the keys shown: the viewer's, else the list's default */
export const keysOf = (keys: readonly SortKey[], base: readonly SortKey[]): SortKey[] => (keys.length ? [...keys] : [...base]);
/** a header clicked: from the order shown (the default's own column turns it round, another column sorts by itself) */
export function clickSort(keys: readonly SortKey[], base: readonly SortKey[], k: string, text: boolean): SortKey[] {
  if (!keys.length) {
    const b = base.find(x => x.k === k);
    if (b) return [{ k, dir: (-b.dir) as 1 | -1 }];
    return sortClick([], k, text);
  }
  return sortClick([...keys], k, text);
}
/** rows in the order of the keys; `val` reads a row's value of a key (a figure, or a text compared A to Z) */
export function orderBy<T>(rows: readonly T[], keys: readonly SortKey[], val: (r: T, k: string) => number | string): T[] {
  if (!keys.length) return [...rows];
  const dec = rows.map(r => { const o: Record<string, unknown> = { '\u0000r': r }; for (const x of keys) o[x.k] = val(r, x.k); return o });
  return sortRows(dec, [...keys]).map(o => o['\u0000r'] as T);
}
/** the mark after a header's label: ▼ or ▲ with its rank when two keys or more sort; nothing when the column is not a key */
export const markHtml = (keys: readonly SortKey[], k: string) => `<span class="sar" aria-hidden="true">${sortMark([...keys], k).trim()}</span>`;
/** the header's room for its label and the widest mark (" ▼3"), as an attribute the page's style draws as an invisible line
    (broker_pnl.css [data-sr]): the column is as wide with a mark as without one, so a click never moves the columns, and an
    unsorted label still ends where its figures end */
export const roomAttr = (label: string) => ` data-sr="${esc(label)}"`;
/** a header's label with its mark after a space (a header that wraps may put the mark on its own line: kept with the last
    word, every sorted column of the Stocks table grew past its box at 1440 px) */
export const labelHtml = (label: string, keys: readonly SortKey[], k: string) => `${label} ${markHtml(keys, k)}`;
/** aria-sort of a header */
export function ariaSort(keys: readonly SortKey[], k: string): 'ascending' | 'descending' | 'none' {
  const x = keys.find(y => y.k === k);
  return !x ? 'none' : x.dir > 0 ? 'ascending' : 'descending';
}
/** the line that names an order of two keys or more, with its Clear sort button ('' otherwise) */
export function noteHtml(keys: readonly SortKey[], label: (k: string) => string): string {
  const n = sortNote([...keys], label);
  return n ? `<span class="snote" role="status">${esc(n)} · <button type="button" class="lnk sclr" data-sclr>${W.table.clearSort}</button></span>` : '';
}
