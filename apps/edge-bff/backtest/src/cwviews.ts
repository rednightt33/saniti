/* The condition window's views besides its categories (src/condwin.ts): a collection of the catalog. EXEC-ALPHA-GROUP (the
   user 2026-12-06: "kita buat satu grouping indikator, isinya adalah indikator alpha", answered "Muncul di keduanya"): a
   collection (Alpha: the entries whose registry `collections` name it, Technical and Flow alike) is a view of its own under
   All indicators, and its rows keep their own category too. Derived from the catalog the window lists, never a list of ids:
   an entry that names a new collection gets its view, and a collection of lab entries only is absent from the public build.
   Kept apart from condwin.ts (which reaches the DOM) so it is tested on its own (tests/cwviews.test.ts). */

/** the part of a window row these rules read: its category and the catalog entry's collections */
export interface ViewRow { g: string; e?: { collections?: string[] } }

/** the views the rail never gives to a collection: the categories, and All indicators, On the strategy and My metrics */
const TAKEN = new Set(['all', 'on', 'my']);

/** the catalog's collections, in the order its rows first name them (a name that is a category or a fixed view is not one) */
export const collectionsOf = (R: readonly ViewRow[], categories: readonly string[]): string[] =>
  [...new Set(R.flatMap(r => r.e?.collections || []))].filter(c => !categories.includes(c) && !TAKEN.has(c));

/** whether row `r` is listed in view `v`: its own category, or a collection that names it */
export const inView = (r: ViewRow, v: string): boolean => r.g === v || !!r.e?.collections?.includes(v);
