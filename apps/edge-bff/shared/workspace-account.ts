/* EXEC-REFINE-23DEC D11 (UD518 A, the user 2026-12-23: "login > ada banyak tab > logout > login lagi > tab yang dibuka saat
   sblm logout ilang semua"; "ya harusnya seperti ini"): the open tabs are kept on the account and come back at the next
   sign-in, on any browser. It replaces the tabs' part of decision 6 of 2026-12-10 (this browser only); Recently opened stays
   this browser's and goes at the sign-out.

   ACCOUNT_KEY holds the account's copy: one more `sync` preference (shared/edge-session.ts STORAGE; no table of its own),
   written apart from the browser's own value (WS_KEY), which stays what a reload restores. The rules:
   - what is kept: the tabs of one window (order, pins, page, ticker, remembered figures), its active tab, whether the tabs
     were showing, and per tab the Terminal's own settings of that tab (`set`: its entry of ml.grid, the settings of its
     charts 2-4 under mc.<tab>.). Chart 1's settings are the account's already (sync keys of their own).
   - EXEC-REFINE-23DEC UD538 A (the user 2026-12-24: "1A"): also which saved layout the Terminal had open (`lay`: its id and
     name, whether it saves by itself, chart 1's settings no preference carries, and the fingerprint of chart 1's settings as
     that chart left them), so its name and its drawings show at once after a sign-in. What the layout holds is not in the
     copy: the Terminal reads it from the account (terminal/src/app/layouts.ts), which also finds one deleted, renamed or
     saved elsewhere since, and chart 1's settings changed on another device in between (the fingerprint).
   - which window: the one that changed its tabs last, as WS_KEY; at a sign-out the window that signs out. A window's list of
     open tabs (`open`, shared/workspace-open.ts) is this browser's and is never sent.
   - when it comes back: only into a browser that holds no tabs of its own (after a sign-out, another browser) or at a
     sign-in; never into a window in use, nor at its reload. So two browsers signed in at once keep their own tabs, and the
     copy saved last is the one the next sign-in shows.
   - a tab whose page this account does not open (any more) is left out, without a word.
   Pure functions over the storage's texts; shared/workspace-tabs.ts mounts them, static/edge-client.js sends the copy. */
import { TAB_ID } from './workspace-open.ts';

export const ACCOUNT_KEY = 'edge-workspace-account';
/** the most the copy may weigh as the server counts it (its JSON text; app/preferences.py VALUE_BYTES is 65,536), also under
    the 64 KiB a page may send as it closes: past it the settings of the tabs furthest from the active one stay out */
export const ACCOUNT_BYTES = 60_000;
/** a change of the tabs goes to the account this long after the last one, never on every click or drag */
export const ACCOUNT_WAIT = 2_000;
/** the Terminal's stores per workspace tab (terminal/src/app/grid/syncState.ts): the arrangement, charts 2-4's settings */
export const GRID_KEY = 'ml.grid';
const CELL_SPACE = 'mc.';
const CELL_PART = /^[1-9]\.[A-Za-z][A-Za-z0-9._:-]{0,63}$/;
/** the open saved layout's mark ({id, name, revision}), the fingerprint of chart 1's settings beside it, Autosave (all three
    written by terminal/src/app/layouts.ts) and what the browser knows of the layout as it was saved, which never comes back */
export const LAYOUT_OPEN = 'ml.layout.active', LAYOUT_WITH = 'ml.layout.with', LAYOUT_AUTOSAVE = 'ml.layout.autosave';
const LAYOUT_SAVED = ['ml.layout.base', 'ml.layout.gridbase', 'ml.layout.rebase'];
/** chart 1's settings that are this browser's only (`cache` in the registry), so the copy carries them with the layout */
export const CHART_HERE = ['ml.flow.collapsed', 'ml.flow.h', 'ml.flow.ratio'] as const;
export const isTabSetting = (key: string | null) => !!key && (key === GRID_KEY || key.startsWith(CELL_SPACE) || key === LAYOUT_OPEN || key === LAYOUT_WITH);

/** a tab's own settings: `g` its entry of ml.grid, `c` its charts 2-4 ("<k>.<key>": the stored text) */
export interface TabSettings { g?: Record<string, unknown>; c?: Record<string, string> }
/** the saved layout the Terminal had open: `set` its stored texts beside the mark (LAYOUT_WITH, LAYOUT_AUTOSAVE, CHART_HERE) */
export interface OpenLayout { id: string; name: string; set: Record<string, string> }
/** `lay`: null when no layout was open; absent in a copy from before UD538 */
export interface AccountTabs { v: 1; at: number; on: boolean; active: string | null; tabs: Record<string, unknown>[]; set: Record<string, TabSettings>; lay?: OpenLayout | null }

const isRec = (x: unknown): x is Record<string, any> => !!x && typeof x === 'object' && !Array.isArray(x);
const parsed = (raw: string | null): Record<string, any> | null => { try { const o = raw ? JSON.parse(raw) : null; return isRec(o) ? o : null } catch { return null } };
/** the bytes of a text as the server stores it (the JSON text of the string) */
const bytes = (text: string) => new TextEncoder().encode(JSON.stringify(text)).length;

/** the settings of the tabs `ids` as this browser stores them. `chartTabs`: the tabs of the page that keeps them; one that
    has written no arrangement of its own shows the one written last (syncState.ts readGrid), so that is the one it takes */
export function settingsOf(ids: readonly string[], chartTabs: ReadonlySet<string>, keys: readonly string[], get: (key: string) => string | null): Record<string, TabSettings> {
  const grid = parsed(get(GRID_KEY)), own = isRec(grid?.tabs) ? grid!.tabs : {}, out: Record<string, TabSettings> = {};
  const { tabs: _tabs, ...top } = grid || {};
  for (const id of ids) {
    const { at: _at, ...g } = isRec(own[id]) ? own[id] : chartTabs.has(id) ? top : {} as Record<string, unknown>;
    const c: Record<string, string> = {}, space = `${CELL_SPACE}${id}.`;
    for (const key of keys) if (key.startsWith(space) && CELL_PART.test(key.slice(space.length))) { const v = get(key); if (v !== null) c[key.slice(space.length)] = v }
    const one = { ...(Object.keys(g).length ? { g } : {}), ...(Object.keys(c).length ? { c:Object.fromEntries(Object.entries(c).sort(([a], [b]) => a < b ? -1 : 1)) } : {}) };
    if (Object.keys(one).length) out[id] = one;
  }
  return out;
}

const LAYOUT_ID = /^lay_[0-9a-f]{32}$/, BESIDE = [LAYOUT_WITH, LAYOUT_AUTOSAVE, ...CHART_HERE];
/** the saved layout this browser's Terminal has open, or null */
export function layoutOpen(get: (key: string) => string | null): OpenLayout | null {
  const a = parsed(get(LAYOUT_OPEN));
  if (!a || typeof a.id !== 'string' || !LAYOUT_ID.test(a.id) || typeof a.name !== 'string') return null;
  const set: Record<string, string> = {};
  for (const key of BESIDE) { const v = get(key); if (v !== null) set[key] = v }
  return { id:a.id, name:a.name, set };
}
/** the storage entries that give the Terminal its open layout back (null: the entry goes). What an older session of this
    browser knew of a layout goes with it; a copy from before UD538 says nothing, so nothing changes */
export function layoutBack(a: AccountTabs): [string, string | null][] {
  if (a.lay === undefined) return [];
  const saved = LAYOUT_SAVED.map((key): [string, null] => [key, null]);
  if (!a.lay) return [[LAYOUT_OPEN, null], [LAYOUT_WITH, null], ...saved];
  const { id, name, set } = a.lay;
  return [[LAYOUT_OPEN, JSON.stringify({ id, name })], ...BESIDE.map((key): [string, string | null] => [key, typeof set[key] === 'string' ? set[key] : null]), ...saved];
}

/** the account's copy as text, at most `max` bytes: the tabs always, the settings of the active tab first, then of the
    nearest ones while they fit. `at`: when it was kept, so a sign-out's copy is always written, also when this browser's
    tabs are the ones it sent last and another browser has saved its own since */
export function accountText(tabs: readonly { id: string }[], active: string | null, on: boolean, set: Record<string, TabSettings>, at: number, lay: OpenLayout | null = null, max = ACCOUNT_BYTES): string {
  const mid = Math.max(0, tabs.findIndex(t => t.id === active));
  const near = tabs.map((t, i) => [t.id, Math.abs(i - mid)] as const).sort((a, b) => a[1] - b[1]).map(([id]) => id).filter(id => set[id]);
  for (let n = near.length; ; n--) {
    const kept = new Set(near.slice(0, n));
    const text = JSON.stringify({ v:1, at, on, active, tabs, lay, set:Object.fromEntries(tabs.filter(t => kept.has(t.id)).map(t => [t.id, set[t.id]])) });
    if (n === 0 || bytes(text) <= max) return text;
  }
}

/** the account's copy, or null for a text that is none (nothing kept yet, another form) */
export function readAccount(text: string | null): AccountTabs | null {
  const o = parsed(text);
  if (!o || o.v !== 1 || !Array.isArray(o.tabs)) return null;
  return { v:1, at:Number.isFinite(o.at) ? o.at : 0, on:o.on === true, active:typeof o.active === 'string' ? o.active : null, tabs:o.tabs.filter(isRec), set:isRec(o.set) ? o.set : {},
    ...(o.lay === null ? { lay:null } : isRec(o.lay) && typeof o.lay.id === 'string' && LAYOUT_ID.test(o.lay.id) && typeof o.lay.name === 'string'
      ? { lay:{ id:o.lay.id, name:o.lay.name, set:isRec(o.lay.set) ? o.lay.set : {} } } : {}) };
}

/** what a change is measured by: the copy without the figures a tab remembers (a new close is no change of the tabs),
    without whether the tabs were showing and without its time */
export function signature(text: string | null): string {
  const a = readAccount(text);
  return a ? JSON.stringify([a.active, a.tabs.map(({ q: _q, f: _f, ...t }) => t), a.set, a.lay ?? null]) : '';
}

/** the storage entries that give the tabs `ids` back their settings; `grid` is ml.grid as it is stored now, whose other
    entries stay */
export function settingsBack(a: AccountTabs, ids: readonly string[], grid: string | null, now: number): [string, string][] {
  const out: [string, string][] = [], was = parsed(grid) || {}, tabs: Record<string, unknown> = isRec(was.tabs) ? { ...was.tabs } : {};
  let arranged = false;
  for (const id of ids) {
    const s = a.set[id];
    if (!TAB_ID.test(id) || !isRec(s)) continue;
    if (isRec(s.g)) { tabs[id] = { ...s.g, at:now }; arranged = true }
    if (isRec(s.c)) for (const [part, v] of Object.entries(s.c)) if (CELL_PART.test(part) && typeof v === 'string') out.push([`${CELL_SPACE}${id}.${part}`, v]);
  }
  if (arranged) out.push([GRID_KEY, JSON.stringify({ ...was, tabs })]);
  return out;
}

/** the page a sign-in shows again: the active tab's (else the first tab with a page), when the tabs were showing at the last
    save and this account opens it; null: the sign-in lands where it always did. `own`: the tabs this browser holds (the same
    shape, workspace-tabs.ts WS_KEY); its active tab comes first, else the copy's (ERRORS M1084) */
export function accountPage(text: string | null, opens: (page: string) => boolean, own: string | null = null): { page: string; sym: string | null } | null {
  const a = readAccount(text), here = readAccount(own);
  if (!a?.on) return null;
  const open = (tabs: Record<string, unknown>[]) => tabs.filter(t => typeof t.page === 'string' && opens(t.page as string));
  const mine = open(a.tabs), t = open(here?.tabs ?? []).find(t => t.id === here!.active) || mine.find(t => t.id === a.active) || mine[0];
  return t ? { page:t.page as string, sym:typeof t.sym === 'string' ? t.sym : null } : null;
}
