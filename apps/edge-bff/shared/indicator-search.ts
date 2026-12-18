/* EXEC-TERMINAL-REFINE R18 (the user 2026-12-15: "saat ini search indicator tidak bisa menggunakan search by keyword atau
   berdasarkan singkatan. Misalkan average directional index. Ini kan singkatannya ADX. Kalau saya klik ADX, maka
   indikatornya tidak appear. Boleh buat search bar untuk bisa identify keyword berdasarkan huruf depannya saja atau
   kesamaan kata. Ini berlaku di screener, terminal, dan backtest indicator search ya."): the one indicator search of the
   Terminal's Indicators window (terminal/src/app/indMenu.ts), the Screener's "Add a condition" (screener/src/entries.ts,
   add-condition.ts) and the Backtest's condition window (backtest/src/condwin.ts). Before it, each page had its own rule
   and "ADX" found nothing in the Terminal: Average Directional Index's short name is DMI, and ADX is only the name of its
   first line.

   A page gives each row its words, taken from its registry or catalog, never a list kept here:
   - `name`, `short`, `id`, `key`: the indicator's name, short name, code (I07, FL34) and registry key (adx);
   - `outputs`: the names of its lines (ADX, +DI, −DI; a Flow indicator's generic "value" is not given);
   - `synonyms`: the catalog's search words;
   - `groups`: the words of its group as the page shows it (Trend, Flow & bandarmology, Alpha, Technical);
   - `text`: a sentence about it (the Screener's description, the Backtest's condition names), searched last.
   A typed query (each of its words) is matched, best first:
     1 exact      the query is the short name, the code, the key, a line's name, a synonym or the whole name ("adx", "dmi");
     2 initials   the query is the initials of the name or of a synonym of several words ("adi" Average Directional Index,
                  "rsi", "macd", "obv");
     3 prefix     every word of the query starts a word of the name, short name, code, key, lines or synonyms ("direc",
                  "average dir"), or the query starts the initials ("ma" for MACD's);
     4 group      as 3, with a word of the group ("momentum", "alpha kama");
     5 similar    as 3 and 4, with a word of five letters or more that is one typing slip away (one letter wrong, missing,
                  added, or two letters swapped: "stochastik", "bolinger", "averge");
     6 text       every word starts a word of the text.
   A word starts a word: "rsi" does not find "Persistence" (QA round 3 of the Terminal's menu). A slip is allowed only on a
   word of five letters or more, so a short code never finds a code one letter away ("dmx" finds neither DMI nor ADX).
   Rows of the same rank keep the page's own order (its registry order, or the sort the viewer chose). Pure: no DOM. */

/** the words a page gives for one row (each may be empty) */
export interface SearchFields {
  name: string;
  short?: string | null;
  id?: string | null;
  key?: string | null;
  outputs?: readonly (string | null | undefined)[];
  synonyms?: readonly (string | null | undefined)[];
  groups?: readonly (string | null | undefined)[];
  text?: readonly (string | null | undefined)[];
}
/** a row's words prepared once (searchIndex): what a query is compared with */
export interface SearchIndex {
  /** the whole names, without spaces or signs: name, short, id, key, lines, synonyms ("averagedirectionalindex", "dmi", "adx", "di") */
  exact: Set<string>;
  /** the initials of the name and of each synonym of several words ("adi") */
  initials: Set<string>;
  /** the words of the name, short, id, key, lines and synonyms */
  main: string[];
  /** the words of the group */
  group: string[];
  /** the words of the text */
  text: string[];
}

/** the ranks, best first; 0 is no match */
export const RANK = { exact: 1, initials: 2, prefix: 3, group: 4, similar: 5, text: 6 } as const;
/** a typing slip is allowed on a word of this many letters or more */
export const SLIP_MIN = 5;
/** small words left out of the second initials ("Rate of Change" is ROC and RC both) */
const SMALL = new Set(['of', 'the', 'and', 'a', 'an', 'to', 'vs', 'x']);

/** lower case, accents and signs off ("−DI" → "-di"), for the words */
const fold = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** the words of a text: its runs of letters and digits */
export const wordsOf = (s: string | null | undefined): string[] => s ? fold(s).match(/[a-z0-9]+/g) ?? [] : [];
/** a text as one word: its letters and digits together ("+DI" → "di", "Stoch RSI" → "stochrsi") */
export const compact = (s: string | null | undefined): string => wordsOf(s).join('');
/** the first letters of a text's words ("Average Directional Index" → "adi"), and of the words that are not small ones */
function initialsOf(s: string): string[] {
  const w = wordsOf(s);
  if (w.length < 2) return [];
  const all = w.map(x => x[0]).join(''), big = w.filter(x => !SMALL.has(x)).map(x => x[0]).join('');
  return big.length >= 2 && big !== all ? [all, big] : [all];
}

/** a row's words prepared for every query (call once per row; searchCache keeps them) */
export function searchIndex(f: SearchFields): SearchIndex {
  const named = [f.name, f.short, f.id, f.key, ...(f.outputs ?? []), ...(f.synonyms ?? [])].filter((x): x is string => !!x && !!x.trim());
  const keyWords = (f.key ?? '').split(/[_\s]+/).join(' ');
  return {
    exact: new Set(named.map(compact).filter(Boolean)),
    initials: new Set([f.name, ...(f.synonyms ?? [])].flatMap(s => s ? initialsOf(s) : [])),
    main: [...new Set([...named.flatMap(wordsOf), ...wordsOf(keyWords)])],
    group: [...new Set((f.groups ?? []).flatMap(wordsOf))],
    text: [...new Set((f.text ?? []).flatMap(wordsOf))],
  };
}

/** one typing slip at most between a and b: one letter wrong, missing or added, or two neighbours swapped */
export function oneSlip(a: string, b: string): boolean {
  if (a === b) return true;
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0;
  while (i < la && i < lb && a[i] === b[i]) i++;
  if (la === lb) {
    if (a.slice(i + 1) === b.slice(i + 1)) return true;                                     // one wrong
    return i + 1 < la && a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);   // two swapped
  }
  return la > lb ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);        // one added, one missing
}
/** a query word one slip from a word, or from its start (a word being typed: "stohc" for "stochastic") */
function slips(q: string, w: string): boolean {
  if (q.length < SLIP_MIN || w.length < SLIP_MIN - 1) return false;
  if (oneSlip(q, w)) return true;
  for (const n of [q.length - 1, q.length, q.length + 1]) if (n < w.length && n >= SLIP_MIN - 1 && oneSlip(q, w.slice(0, n))) return true;
  return false;
}
const starts = (q: string, words: readonly string[]) => words.some(w => w.startsWith(q));

/** how a row matches a query: a RANK (1 best), or 0 when it does not match (an empty query too: rankSearch then gives
    every row as it is) */
export function searchRank(ix: SearchIndex, query: string): number {
  const qw = wordsOf(query);
  if (!qw.length) return 0;
  const qc = qw.join('');
  if (ix.exact.has(qc)) return RANK.exact;
  if (ix.initials.has(qc)) return RANK.initials;
  if (qw.length === 1 && qc.length >= 2 && [...ix.initials].some(x => x.startsWith(qc))) return RANK.prefix;
  // each word of the query at its best place; the row takes its worst word's rank
  let worst = 0;
  for (const w of qw) {
    const r = starts(w, ix.main) ? RANK.prefix : starts(w, ix.group) ? RANK.group
      : ix.main.some(x => slips(w, x)) || ix.group.some(x => slips(w, x)) ? RANK.similar : starts(w, ix.text) ? RANK.text : 0;
    if (!r) return 0;
    worst = Math.max(worst, r);
  }
  return worst;
}

/** a row's index kept with the row (a page's rows are made once per registry or catalog) */
export function searchCache<T extends object>(fieldsOf: (row: T) => SearchFields): (row: T) => SearchIndex {
  const kept = new WeakMap<T, SearchIndex>();
  return row => { let ix = kept.get(row); if (!ix) kept.set(row, ix = searchIndex(fieldsOf(row))); return ix };
}

/** the rows a query finds, best first; rows of the same rank keep their order. An empty query gives the rows as they are */
export function rankSearch<T>(rows: readonly T[], query: string, indexOf: (row: T) => SearchIndex): T[] {
  if (!wordsOf(query).length) return [...rows];
  return rows.map((row, at) => ({ row, at, r: searchRank(indexOf(row), query) }))
    .filter(x => x.r > 0).sort((a, b) => a.r - b.r || a.at - b.at).map(x => x.row);
}
