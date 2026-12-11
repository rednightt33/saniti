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
/** rows sorted by the keys in order (a stable sort; text compared by locale, figures by value) */
export function sortRows<T extends Record<string, unknown>>(rows: T[], keys: SortKey[]): T[] {
  return [...rows].sort((x, y) => {
    for (const { k, dir } of keys) {
      const a = x[k], b = y[k], c = typeof a === 'string' ? a.localeCompare(String(b)) : (a as number) - (b as number);
      if (c) return c * dir;
    }
    return 0;
  });
}
/** a header's mark: ▼ or ▲, with the key's rank when two keys or more sort; '' when the column is not a key */
export function sortMark(keys: SortKey[], k: string): string {
  const i = keys.findIndex(x => x.k === k); if (i < 0) return '';
  return (keys[i].dir > 0 ? ' ▲' : ' ▼') + (keys.length > 1 ? String(i + 1) : '');
}
/** the line under the title with two keys or more: "Sorted by Net ↓, then Share ↓" ('' otherwise) */
export function sortNote(keys: SortKey[], label: (k: string) => string): string {
  return keys.length > 1 ? `Sorted by ${keys.map(x => `${label(x.k)} ${x.dir > 0 ? '↑' : '↓'}`).join(', then ')}` : '';
}
