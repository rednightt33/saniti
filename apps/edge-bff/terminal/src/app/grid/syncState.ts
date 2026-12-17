/* EXEC-REFINE-17DEC RF19 (the user 2026-12-17: "terminal blm sync across symbol, cek lagi fungsi sync across chart"; the
   screenshot: Symbol on, chart 1 BBRI D, chart 2 ANTM 15M). Sync Symbol and Sync Interval were events passed on, not a
   state kept: coordinator.ts watch() passed on a change it saw between two ticks, so every path that changed a chart
   without such a change (a ticker chosen on chart 1, which reloads the page; a page opened with the switches on; a layout
   opened; a new chart or one shown again; the charts hidden behind a maximised one) left the charts apart, and a request
   that failed five times was dropped without a word. Now the switches hold a state: one lead (the ticker and the
   timeframe every chart takes while its switch is on), set by the user's last change in any chart, by chart 1 when the
   page is built (chart 1's page reloads on every ticker it takes: its own choice, a layout, or the grid passing on another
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
    charts 2-4 first and chart 1 last (its ticker reloads the page); none while chart 1 has a ticker to take (the page is
    about to reload on it) */
export function asksFor(sync: Held, lead: Lead, charts: { k: number; t: string; tf: string }[],
  asked: Record<number, Want | undefined>, failed: Record<number, Want | undefined>): { k: number; w: Want }[] {
  if (!(sync.symbol || sync.interval) || asked[0]?.t) return [];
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
   shared/workspace-tabs.ts `data-tab`); the TABS_KEPT tabs written last are kept. */
export const TAB_ID = /^t[0-9a-z]{1,8}$/;
export const TABS_KEPT = 8;

/** the workspace tab this page is the Terminal of (its frame's `data-tab`), or null (the Terminal alone, a chart frame) */
export function tabOf(frameEl: { getAttribute(n: string): string | null } | null | undefined): string | null {
  const id = frameEl?.getAttribute('data-tab') ?? null;
  return id && TAB_ID.test(id) ? id : null;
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
/** the stored value after this tab wrote `state`: its own under `tabs` (the TABS_KEPT newest kept) and at the top */
export function writeGrid(raw: string | null, tab: string | null, state: Record<string, any>, now: number): string {
  const o = parse(raw) || {};
  const tabs: Record<string, any> = {};
  if (o.tabs && typeof o.tabs === 'object') for (const [k, v] of Object.entries(o.tabs)) if (TAB_ID.test(k) && v && typeof v === 'object') tabs[k] = v;
  if (tab) tabs[tab] = { ...state, at:now };
  const kept = Object.entries(tabs).sort((a, b) => (+b[1].at || 0) - (+a[1].at || 0)).slice(0, TABS_KEPT);
  return JSON.stringify(kept.length ? { ...state, tabs:Object.fromEntries(kept) } : { ...state });
}
