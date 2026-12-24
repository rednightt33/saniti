/* What a page shown in a workspace tab (shared/workspace-tabs.ts) reads of the shell's tabs, apart from the shell's view so
   a page (the Terminal, terminal/src/app/grid/) imports it alone. Two decisions of the user of 2026-12-18:

   UD444 C ("Usul saya: C."): every tab still open keeps its settings; when the store must shrink, the closed tabs go
   first. The Terminal keeps a tab's chart arrangement and its charts 2-4 by the tab's id (ml.grid `tabs`, mc.<tab>.<k>.),
   and kept the 8 tabs written last: with more than 8 Terminal tabs open across windows the oldest open tabs lost their
   settings. A page cannot see the other windows, so the shell writes, in its saved value (WS_KEY), each window's open
   tabs under `open`: { <window id>: { t: [tab ids], at: <ms> } }. A window writes its list when its tabs change, when it
   starts, when it is shown again and every OPEN_BEAT while it is open; it removes its list when it closes (pagehide) or
   takes its tabs down. A window that ends without removing it (the browser killed or crashed, a tab discarded to save
   memory) stops counting OPEN_TTL after its last write, and the next write of any window drops its list: its tabs are
   then closed tabs. At most OPEN_WINDOWS lists are kept (the newest), so the value stays small.

   UD446 B ("Usul saya: B, karena itulah arti "duplikat" yang biasa."): a duplicated tab takes its source's settings as
   they are at the moment of Duplicate, also when several tabs are duplicated at once and only the last copy opens. The
   shell hands the copies to a loaded page of their kind at once (COPY_EVENT on the page's window, cancelled by a page that
   took them), and names the copies still waiting on the next page of their kind it starts (its frame's `data-copies`,
   removed by the page that took them). Both carry the pairs as text, "copy:source copy:source", read by copyPairs. */

export const WS_KEY = 'edge-workspace-tabs';
/** a tab's id: 't' and 1 to 8 letters or digits (the form every saved workspace holds; the Terminal reads it as its frame's
    `data-tab`, terminal/src/app/grid/syncState.ts TAB_ID) */
export const TAB_ID = /^t[0-9a-z]{1,8}$/;
/** a window's id in `open`: 'w' and 8 letters or digits, new at every start of the shell's tabs (a reload is a new list) */
export const WIN_ID = /^w[0-9a-z]{8}$/;
/** an open window writes its list again this often (a browser runs a hidden page's timer at least once a minute) */
export const OPEN_BEAT = 60_000;
/** a window's list counts this long after its last write: an open window rewrites it every OPEN_BEAT; a window that ended
    without removing it (a crash, a kill, a discarded tab) stops counting after it, and its list is dropped at the next
    write. A day, so a computer asleep overnight (its timers stopped) still counts as open when it wakes. */
export const OPEN_TTL = 24 * 3_600_000;
/** the most windows' lists kept (the newest written) */
export const OPEN_WINDOWS = 16;
/** the event a page in a workspace tab receives on its window when tabs of its kind were duplicated (UD446 B) */
export const COPY_EVENT = 'edge-ws-copy';

export interface OpenList { t: string[]; at: number }

const fresh = (at: unknown, now: number): at is number => typeof at === 'number' && Number.isFinite(at) && Math.abs(now - at) <= OPEN_TTL;

/** the windows' lists to store after window `win` wrote `tabs` at `now` (`tabs` null: the window removes its own): the
    other windows' lists while they count, the newest OPEN_WINDOWS; anything not in the form is dropped */
export function withOpen(open: unknown, win: string, tabs: readonly string[] | null, now: number): Record<string, OpenList> {
  const kept: [string, OpenList][] = [];
  if (open && typeof open === 'object' && !Array.isArray(open))
    for (const [w, v] of Object.entries(open as Record<string, any>)) {
      if (w === win || !WIN_ID.test(w) || !v || typeof v !== 'object' || !Array.isArray(v.t) || !fresh(v.at, now)) continue;
      kept.push([w, { t:v.t.filter((id: unknown) => typeof id === 'string' && TAB_ID.test(id)), at:v.at }]);
    }
  if (tabs && WIN_ID.test(win)) kept.push([win, { t:tabs.filter(id => TAB_ID.test(id)), at:now }]);
  return Object.fromEntries(kept.sort((a, b) => b[1].at - a[1].at).slice(0, OPEN_WINDOWS));
}

/** the tabs open in any window of this browser at `now`, read from the shell's saved value (`raw`, the text of WS_KEY);
    none when there is no value or no list counts (the Terminal opened alone, a shell before UD444 C) */
export function openTabs(raw: string | null, now: number): Set<string> {
  const out = new Set<string>();
  let o: any = null;
  try { o = raw ? JSON.parse(raw) : null } catch { return out }
  const open = o && typeof o === 'object' ? o.open : null;
  if (!open || typeof open !== 'object' || Array.isArray(open)) return out;
  for (const [w, v] of Object.entries(open as Record<string, any>))
    if (WIN_ID.test(w) && v && typeof v === 'object' && Array.isArray(v.t) && fresh(v.at, now))
      for (const id of v.t) if (typeof id === 'string' && TAB_ID.test(id)) out.add(id);
  return out;
}

/** "copy:source copy:source" as pairs, each a copy and the tab it was duplicated from, both in the tab id form and two
    different tabs; anything else is left out */
export function copyPairs(text: unknown): [string, string][] {
  if (typeof text !== 'string') return [];
  const out: [string, string][] = [];
  for (const part of text.split(/\s+/)) {
    const [copy, from, more] = part.split(':');
    if (more === undefined && copy && from && copy !== from && TAB_ID.test(copy) && TAB_ID.test(from) && !out.some(p => p[0] === copy)) out.push([copy, from]);
  }
  return out;
}
/** the pairs as the text COPY_EVENT and `data-copies` carry */
export const copyText = (pairs: readonly (readonly [string, string])[]) => pairs.map(([c, f]) => `${c}:${f}`).join(' ');
