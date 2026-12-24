/* EXEC-REFINE-17DEC RF19 (the user 2026-12-17: "terminal blm sync across symbol, cek lagi fungsi sync across chart"; the
   screenshot: Symbol on, chart 1 BBRI D, chart 2 ANTM 15M). Sync Symbol and Sync Interval were events passed on, not a
   state kept: coordinator.ts watch() passed on a change it saw between two ticks, so every path that changed a chart
   without such a change (a ticker chosen on chart 1, which reloaded the page then; a page opened with the switches on; a layout
   opened; a new chart or one shown again; the charts hidden behind a maximised one) left the charts apart, and a request
   that failed five times was dropped without a word. Now the switches hold a state: one lead (the ticker and the
   timeframe every chart takes while its switch is on), set by the user's last change in any chart, by chart 1 when the
   page is built (it is built on every ticker chart 1 takes: its own choice, a layout, or the grid passing on another
   chart's), and by the selected chart when a switch is turned on; every chart is held to it at every tick. And the grid's
   state is each workspace tab's own (ml.grid was one value for every Terminal tab: the last tab to write won).
   Pure: the coordinator reads the charts and the storage, these say what follows. */

export interface Lead { t: string; tf: string }
export interface Want { t?: string; tf?: string }
export interface Held { symbol: boolean; interval: boolean }

/** what a chart must be asked so the switches that are on hold: the lead's ticker (Symbol) and timeframe (Interval).
    Nothing for a value it shows already, one it was asked for already, or one it failed to take for this lead (the user
    was told; it is asked again when the lead changes) */
export function need(sync: Held, lead: Lead, cur: Lead, asked?: Want | null, failed?: Want | null): Want | null {
  const w: Want = {};
  if (sync.symbol && lead.t && cur.t && cur.t !== lead.t && asked?.t !== lead.t && failed?.t !== lead.t) w.t = lead.t;
  if (sync.interval && lead.tf && cur.tf && cur.tf !== lead.tf && asked?.tf !== lead.tf && failed?.tf !== lead.tf) w.tf = lead.tf;
  return w.t || w.tf ? w : null;
}

/** every request that holds the switches, over the charts of the arrangement (those behind a maximised chart too):
    charts 2-4 first and chart 1 last (the page may still have to reload on its ticker, app/pick.ts). UD604: chart 1 takes a
    ticker in place, so the others no longer wait until it has */
export function asksFor(sync: Held, lead: Lead, charts: { k: number; t: string; tf: string }[],
  asked: Record<number, Want | undefined>, failed: Record<number, Want | undefined>): { k: number; w: Want }[] {
  if (!(sync.symbol || sync.interval)) return [];
  const out: { k: number; w: Want }[] = [];
  for (const c of [...charts.filter(c => c.k), ...charts.filter(c => !c.k)]) {
    const w = need(sync, lead, { t:c.t, tf:c.tf }, asked[c.k], failed[c.k]); if (w) out.push({ k:c.k, w });
  }
  return out;
}

/** the ticker and timeframe a chart starts on (a page opened, a new chart, a chart loaded again): the lead's where its
    switch is on, else the chart's own (what it showed last), else the default (a new chart) */
export function startOf(sync: Held, lead: Lead, own: { t?: string | null; tf?: string | null }, dflt: Lead): Lead {
  return { t:(sync.symbol && lead.t) || own.t || dflt.t, tf:(sync.interval && lead.tf) || own.tf || dflt.tf };
}

/* ---- the grid's state per workspace tab ----
   ml.grid holds the state last written at its top (the Terminal opened alone, and a tab that has written none yet, open
   on it, as before) and each workspace tab's own under `tabs`, by the tab's id (the EDGE shell's frame carries it,
   shared/workspace-tabs.ts `data-tab`).
   UD444 C (the user 2026-12-18, "Usul saya: C."): every tab still open in a window of this browser keeps its entry (the
   shell's lists of open tabs, shared/workspace-open.ts openTabs); when the store holds more than TABS_KEPT entries the
   closed tabs' go first, the oldest written first. Before, the TABS_KEPT tabs written last were kept, open or not: with
   more than 8 Terminal tabs open across windows (their ids unique since UD440 B) the oldest open tabs lost their settings.
   Bounded: at most TABS_OPEN_MAX open tabs keep their entries (four full windows); past it the ones written longest ago
   go too. */
export const TAB_ID = /^t[0-9a-z]{1,8}$/;
/** the entries kept when no tab of them is open (the store's size): the closed tabs fill it, the newest written first */
export const TABS_KEPT = 8;
/** the most open tabs whose entries are kept (4 windows of the shell's 8 tabs); the store never holds more entries */
export const TABS_OPEN_MAX = 32;
const NO_TABS: ReadonlySet<string> = new Set();
/** the entries kept of `tabs` (by id, each with its `at`): the open ones (`open`), the TABS_OPEN_MAX written last, then
    the closed ones written last while the store holds fewer than TABS_KEPT; newest first */
export function keptTabs(tabs: Record<string, any>, open: ReadonlySet<string>): [string, any][] {
  const all = Object.entries(tabs).sort((a, b) => (+b[1].at || 0) - (+a[1].at || 0));
  const opened = new Set(all.filter(([k]) => open.has(k)).slice(0, TABS_OPEN_MAX).map(([k]) => k));
  let room = TABS_KEPT - opened.size;
  return all.filter(([k]) => opened.has(k) || (!open.has(k) && room-- > 0));
}

/** the workspace tab this page is the Terminal of (its frame's `data-tab`), or null (the Terminal alone, a chart frame) */
export function tabOf(frameEl: { getAttribute(n: string): string | null } | null | undefined): string | null {
  const id = frameEl?.getAttribute('data-tab') ?? null;
  return id && TAB_ID.test(id) ? id : null;
}
/** UD439 B (the user 2026-12-18, "B"): the workspace tab that tab `tab` is a copy of (its frame's `data-from`, set by the
    shell's Duplicate until the copy's page has loaded once, shared/workspace-tabs.ts), or null */
export function fromOf(frameEl: { getAttribute(n: string): string | null } | null | undefined, tab: string | null): string | null {
  const id = frameEl?.getAttribute('data-from') ?? null;
  return tab && id && id !== tab && TAB_ID.test(id) ? id : null;
}
const parse = (raw: string | null): Record<string, any> | null => {
  if (!raw) return null;
  try { const o = JSON.parse(raw); return o && typeof o === 'object' && !Array.isArray(o) ? o : null } catch { return null }
};
/** this tab's state (its own, else the one written last), or null */
export function readGrid(raw: string | null, tab: string | null): Record<string, any> | null {
  const o = parse(raw); if (!o) return null;
  const own = tab && o.tabs && typeof o.tabs === 'object' ? o.tabs[tab] : null;
  if (own && typeof own === 'object') { const { at: _at, ...s } = own; return s }
  const { tabs: _tabs, ...top } = o;
  return Object.keys(top).length ? top : null;
}
/** whether the stored value holds workspace tab `tab`'s own state */
export function hasTab(raw: string | null, tab: string | null): boolean {
  const o = parse(raw), own = tab && o?.tabs && typeof o.tabs === 'object' ? o.tabs[tab] : null;
  return !!own && typeof own === 'object' && !Array.isArray(own);
}
/** the stored value after this tab wrote `state`: its own under `tabs` (the entries kept by keptTabs, `open` the tabs open
    in the browser's windows; the tab writing is open) and at the top; with `top` false (a tab taking the state it opened
    on as its own, UD439 B) the top stays what it was */
export function writeGrid(raw: string | null, tab: string | null, state: Record<string, any>, now: number, top = true, open: ReadonlySet<string> = NO_TABS): string {
  const o = parse(raw) || {};
  const tabs: Record<string, any> = {};
  if (o.tabs && typeof o.tabs === 'object') for (const [k, v] of Object.entries(o.tabs)) if (TAB_ID.test(k) && v && typeof v === 'object') tabs[k] = v;
  if (tab) tabs[tab] = { ...state, at:now };
  const kept = keptTabs(tabs, tab ? new Set([...open, tab]) : open);
  const { tabs: _tabs, ...was } = o, head = top || !tab ? state : was;
  return JSON.stringify(kept.length ? { ...head, tabs:Object.fromEntries(kept) } : { ...head });
}
/** UD439 B: the stored value after copy `tab` took the arrangement of its source `from` (its entry under `tabs`, written as
    the copy's own now, so a later change in the source is not the copy's); null when the copy holds its own already or
    nothing is stored.
    UD446 B (the user 2026-12-18): the arrangement the source shows now, its own entry or, when it holds none (it has not
    opened since its entry went, or never), the state written last, which it would open on: taken at the moment of
    Duplicate, so a later write by any tab does not reach the copy. The copy's entry only: the top stays the state written
    last by a change (a hand-over changes nothing anybody sees, and several copies taken in a row each take what their own
    source showed). `open`: as writeGrid's */
export function handOverGrid(raw: string | null, tab: string | null, from: string | null, now: number, open: ReadonlySet<string> = NO_TABS): string | null {
  if (!tab || !from || tab === from || !TAB_ID.test(tab) || !TAB_ID.test(from) || hasTab(raw, tab)) return null;
  const state = readGrid(raw, from);
  return state ? writeGrid(raw, tab, state, now, false, open) : null;
}
/** the workspace tabs the stored value `raw` keeps under `tabs` */
const tabsIn = (raw: string | null): string[] => { const o = parse(raw); return o?.tabs && typeof o.tabs === 'object' ? Object.keys(o.tabs).filter(k => TAB_ID.test(k)) : [] };
/** the tabs a write of ml.grid let go (before: the stored value, after: the value written): the ones keptTabs left out */
export const droppedTabs = (before: string | null, after: string): string[] => { const kept = new Set(tabsIn(after)); return tabsIn(before).filter(t => !kept.has(t)) };

/* ---- the settings of charts 2-4 per workspace tab (UD424 B) ----
   The user 2026-12-17 (the table of UD421-UD432, "UD424 B"): the settings of charts 2-4 (indicators, chart type, each chart's
   own timeframe while Interval is off ..., app/context.ts setStoreSpace) are each workspace tab's own, as the arrangement
   (ml.grid) became in RF19. Before, they were stored under `mc.<k>.` and shared by every tab: a chart 2 changed in one tab
   changed chart 2 of every other tab on its next load. Now a tab's charts store under `mc.<tab>.<k>.`; the Terminal opened
   alone (no workspace tab) keeps the shared `mc.<k>.`, as before. Nobody loses what they had: the first time a tab reads
   chart k's space it starts from the shared one (seedPlan), and a mark says it was started, so a space a saved layout
   emptied (every setting back to its default) is not filled again. A tab's spaces go with its entry in ml.grid (the
   TABS_KEPT tabs written last, droppedTabs), so the closed tabs do not fill the browser's storage. */
export const CELL_SPACE = 'mc.';
/** the prefix chart `k` (1..3: charts 2-4) stores its settings under: `mc.<tab>.<k>.` in workspace tab `tab`, `mc.<k>.` with
    the Terminal alone */
export const cellSpace = (k: number, tab: string | null = null) => `${CELL_SPACE}${tab && TAB_ID.test(tab) ? tab + '.' : ''}${k}.`;
/** every space of workspace tab `tab` (its charts 2-4 and their marks) */
export const tabSpace = (tab: string) => `${CELL_SPACE}${tab}.`;
/** the mark of a tab's space started (a key of the space outside the settings' `ml.` names, so no layout reads it) */
export const STARTED = 'started';
/** what the first read of chart `k`'s space in workspace tab `tab` writes (`keys` the stored keys, `get` a key's value):
    the shared space's settings under the tab's own, but a setting the tab holds already, then the mark; nothing once the
    mark is there, and nothing outside a workspace tab.
    UD439 B (the user 2026-12-18): a copy (`from`, the tab it was duplicated from) starts from its source's own space
    instead, when the source has started it (else the source would show the shared settings too, so the copy takes those) */
export function seedPlan(keys: readonly string[], get: (key: string) => string | null, tab: string | null, k: number, from: string | null = null): [string, string][] {
  if (!tab || !TAB_ID.test(tab)) return [];
  const own = cellSpace(k, tab), have = new Set(keys);
  if (have.has(own + STARTED)) return [];
  const source = from && from !== tab && TAB_ID.test(from) && have.has(cellSpace(k, from) + STARTED) ? cellSpace(k, from) : cellSpace(k);
  const out: [string, string][] = [];
  for (const key of keys) {
    if (!key.startsWith(source) || key.slice(source.length) === STARTED) continue;
    const to = own + key.slice(source.length), v = get(key);
    if (v !== null && !have.has(to)) out.push([to, v]);
  }
  out.push([own + STARTED, '1']);
  return out;
}
