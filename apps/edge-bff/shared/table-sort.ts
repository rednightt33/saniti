/* UI_TABLES_LAYOUT.md T9 (EXEC-IR-TIDY, the user 2026-12-11: "update chart interaction to include sortable icon, sortable
   feature (Both only 1 and multiple, multiple is the default)"): a click on a table's header sorts its rows. The rule is
   the Leaderboard tables' (`leaderboard/src/model.ts` `sortClick`; tests/data/table_sort.test.ts holds the two equal);
   a page that sorts its headers uses these. */
export interface SortKey { k: string; dir: 1 | -1 }
export type SortMode = 'multiple' | 'single';

/** a header click. Multiple (the default): the first click adds the column (figures highest first, text A-Z; at most
    three keys), the second turns it round, the third takes it out. Single: a click on another column replaces the order,
    the second turns it round, the third gives the default order back (an empty list). */
export function sortClick(keys: SortKey[], k: string, text: boolean, mode: SortMode = 'multiple'): SortKey[] {
  const i = keys.findIndex(x => x.k === k), first: 1 | -1 = text ? 1 : -1;
  if (mode === 'single') {
    if (keys.length !== 1 || keys[0].k !== k) return [{ k, dir: first }];
    return keys[0].dir === first ? [{ k, dir: (-first) as 1 | -1 }] : [];
  }
  if (i < 0) return [...keys, { k, dir: first }].slice(-3);
  if (keys[i].dir === first) return keys.map((x, j) => (j === i ? { k, dir: (-first) as 1 | -1 } : x));
  return keys.filter((_, j) => j !== i);
}
/** a table's rows in the order of its header keys. One key: by that column (`cmpKey`), then `tie`. Two keys or more
    (UD250, the user 2026-12-14: "Coba opsi A dulu"; UI_TABLES_LAYOUT.md T9): every column counts. Each row takes its rank
    in each key's column (1 = first in that column's direction, equal values the same rank, a row the page puts last, such
    as a missing value, last), the ranks are added, and the rows go from the smallest sum up; equal sums by the keys in
    order, then `tie`, then the order the rows came in. `cmpKey` compares two rows on one key, its direction included
    (negative: a first), and is the only part a page keeps of its own. */
export function orderRows<T>(rows: readonly T[], keys: readonly SortKey[], cmpKey: (a: T, b: T, key: SortKey) => number,
  tie: (a: T, b: T) => number = () => 0): T[] {
  const idx = rows.map((_, i) => i);
  const lex = (i: number, j: number) => { for (const key of keys) { const c = cmpKey(rows[i], rows[j], key); if (c) return c } return tie(rows[i], rows[j]) || i - j };
  if (keys.length < 2) return idx.sort(lex).map(i => rows[i]);
  const sum = new Float64Array(rows.length);
  for (const key of keys) {
    const o = idx.slice().sort((i, j) => cmpKey(rows[i], rows[j], key) || i - j);
    let r = 0;
    o.forEach((i, p) => { if (p === 0 || cmpKey(rows[o[p - 1]], rows[i], key) !== 0) r = p + 1; sum[i] += r });
  }
  return idx.sort((i, j) => sum[i] - sum[j] || lex(i, j)).map(i => rows[i]);
}
/** a page's own order of two keys or more, before a reader sorts: by the first key, then the next where it is equal ("most buy
    days, then net buy"). The ranks added up (orderRows) are for the columns a reader clicks (UD250; ERRORS M1097: the default
    orders added them too, so a stock with 19 buy days of 20 stood under one with 13). */
export function orderInTurn<T>(rows: readonly T[], keys: readonly SortKey[], cmpKey: (a: T, b: T, key: SortKey) => number): T[] {
  const tie = (a: T, b: T) => { for (const key of keys.slice(1)) { const c = cmpKey(a, b, key); if (c) return c } return 0 };
  return orderRows(rows, keys.slice(0, 1), cmpKey, tie);
}
/** the shared rows' one-key comparison: text by locale, figures by value */
export const cmpValue = <T extends Record<string, unknown>>(x: T, y: T, { k, dir }: SortKey): number => {
  const a = x[k], b = y[k];
  return (typeof a === 'string' ? a.localeCompare(String(b)) : (a as number) - (b as number)) * dir;
};
/** rows of plain values in the order of the keys (orderRows) */
export function sortRows<T extends Record<string, unknown>>(rows: T[], keys: SortKey[]): T[] {
  return orderRows(rows, keys, cmpValue);
}
/** a header's mark: ▼ or ▲, with the key's rank when two keys or more sort; '' when the column is not a key */
export function sortMark(keys: SortKey[], k: string): string {
  const i = keys.findIndex(x => x.k === k); if (i < 0) return '';
  return (keys[i].dir > 0 ? ' ▲' : ' ▼') + (keys.length > 1 ? String(i + 1) : '');
}
/** the line under the title with two keys or more: "Ranked by Net ↓ + Share ↓" (orderRows adds the ranks; '' otherwise) */
export function sortNote(keys: SortKey[], label: (k: string) => string): string {
  return keys.length > 1 ? `Ranked by ${keys.map(x => `${label(x.k)} ${x.dir > 0 ? '↑' : '↓'}`).join(' + ')}` : '';
}
