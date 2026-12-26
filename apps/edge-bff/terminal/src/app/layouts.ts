/* EXEC-TERMINAL-LAYOUTS (user 2026-11-06: "layout dari layout ini bisa di-save dan bisa dibuka kapanpun ... auto save,
   kemudian make a copy, rename, create layout, dan open layout. Bagian download chart data tidak usah"; "di akun edge.
   Tidak usah mengganti saham."): named chart layouts of the EDGE owner, saved on edge-bff and opened on the ticker on
   screen.

   A layout is the chart's own settings: the stored values of LAYOUT_KEYS (indicators with their settings, visibility and
   fold, timeframe, chart type, Price/Return, Volume, Events, the bond price/yield choice, the Flow Timeline's filters,
   Cumulative, open/closed and height, and whether the indicators' filters show). The right panel is not part of it. Opening a layout
   writes those values (a value the layout does not hold goes back to its default) and reloads the page on the same ticker,
   so every part restores itself the way it does after any reload.

   Every stored setting of the page is either a layout setting or listed in NOT_LAYOUT (tests/data/layouts.test.ts reads the
   source): a new setting has to be placed on one side.

   EXEC-TERMINAL-MULTICHART step 1.5 (the user 2026-12-14: "lanjut simpan susunan multi-chart ke layout server"; UD235-3
   "ya": a multi-chart layout remembers each chart's ticker): in the lab build a layout also holds the grid (the
   arrangement, Maximise, Sync across charts, the ticker of every chart and the settings of charts 2-4), given and taken
   by gridHooks.layoutGrid (app/grid/layoutGrid.ts). The settings above stay chart 1's, so a layout of one chart is what it
   was: its grid is null and the ticker on screen stays. Opening a multi-chart layout brings back every chart with its
   ticker, the main chart's too. The public build has no grid: it sends none, so the server keeps a layout's grid as it is.

   EXEC-REFINE-17DEC RF36 (ERRORS M990; the user 2026-12-19, register UD500: "A Gambar per layout"): each layout keeps its own
   drawings per ticker on the account (apps/edge-bff/app/drawing_sets.py; not a setting of the page, so NOT_LAYOUT keeps
   ml.drawings: the server stores them by layout). Create new layout starts empty; Save layout and Make a copy copy the
   drawings shown (drawings_from: the open layout, or none) after the changes still waiting are written; the drawings follow
   the layout the page holds (data/drawingsApi.ts drawingScope), also when the open layout is deleted (none then: the
   drawings kept without a layout show). Deleting a layout whose drawings an alert reads asks first (the server's 409
   LAYOUT_ALERTS: the delete button asks again, naming the alerts). */
import type { Ctx } from './context';
import { $, store, storeWatch } from './context';
import { isTimeframe, tfLabel } from '../data/timeframe';
import { LayoutApiError, layoutsApi, newLayoutId, type LayoutBody, type LayoutGrid, type LayoutMeta } from '../data/layoutsApi';
import { drawingScope } from '../data/drawingsApi';
import { gridHooks } from './gridHooks';
import { pickTicker } from './pick';
import { followTab } from './tab';
import { FOCUS_KEY, HAND, HAND_MESSAGE, chartWith, chartsOf, type AlertChart } from '../../../shared/alert-open';
import { CHART_HERE } from '../../../shared/workspace-account';
import type { LAYOUT_WITH } from '../../../shared/workspace-account';
export { chartWith, chartsOf };
import { onDispose } from './life';
import { askLocked } from './locked';
import { dateFormat } from '../data/intlCache';

export const LAYOUT_KEYS = ['ml.ind.v1', 'ml.tf', 'ml.chart.style', 'ml.chart.mode', 'ml.vol.on', 'ml.vol.removed', 'ml.events.v1',
  'ml.fi.metric', 'ml.ind.filters', 'ml.flow.filters', 'ml.flow.cum', 'ml.flow.collapsed', 'ml.flow.h', 'ml.flow.ratio',
  'ml.legend.hidden',                     // EXEC-LEGEND-HIDE: indicator names shown or hidden belong to the layout
  'ml.session.lines'] as const;          // EXEC-TERMINAL-SESSION-TOGGLE (UD49): the session lines shown or hidden, with the layout
/** stored settings that are not part of a layout (prefixes): the ticker, per-ticker drawings, the side panels and windows,
    the compared assets, the Indicators dialog's own preferences and the layout menu's own state */
export const NOT_LAYOUT = ['ml.symbol', 'ml.tfs', 'ml.draw.', 'ml.drawings', 'ml.stats.', 'ml.broker.', 'ml.acc.', 'ml.fd.', 'ml.win.',
  'ml.winst.', 'ml.assets.', 'ml.ind.favs', 'ml.ind.box', 'ml.ind.navw', 'ml.layout.',
  'ml.ir.',                                  // UD185: the Institutional vs Retail section and window (the panel's, as ml.fd.)
  'ml.open.ask',                             // UD601: the opening's request, kept for the shell to send it earlier
  'ml.view',                                 // D27: the view each chart was left with, its layout, ticker and timeframe in the entry's name (app/keptView.ts)
  'ml.full',                                 // ERRORS M679: full screen is the browser's view, not the chart's
  'ml.logo.seen',                            // RF45: the logo versions this browser drew (context.ts logoSlot), the browser's
  'ml.calc.cost',                            // RF49: what each indicator computation cost in this browser (app/offCompute.ts), the browser's
  'ml.chart.max',                            // ERRORS M754: the maximised pane, a view as full screen is, not a setting
  'ml.grid',                                 // EXEC-TERMINAL-MULTICHART: the browser's own arrangement; a layout holds it as its grid (step 1.5), not as a setting
  'ml.flow.pin',                             // UD496 B: the Flow Timeline kept from folding by itself on this screen (data/flowFold.ts), the screen's, not the chart's
  'ml.wl.'] as const;                        // EXEC-TERMINAL-ALERTS A6: the list the Watchlist panel shows, the account's lists, not the chart's

export const ACTIVE_KEY = 'ml.layout.active';      // read by the shell too (shared/alert-open.ts tabTicker), with GRID_BASE_KEY
const AUTO_KEY = 'ml.layout.autosave', BASE_KEY = 'ml.layout.base', REBASE_KEY = 'ml.layout.rebase';
/** EXEC-REFINE-23DEC UD538 A (the user 2026-12-24: "1A"), ERRORS M1029: chart 1's settings as the chart that has the layout
    open left them, as one short text. The mark (ACTIVE_KEY) stays in the browser while those settings follow the account
    (sync keys), so they can become another device's under this layout's name, and the next save would write them into it.
    layoutAgainFirst compares the two before the page is built. Not in it: the timeframe, which EDGE's pages store for the
    Terminal to open on, and the settings that never leave this browser (CHART_HERE). Stored with UNSAVED after it while the
    chart holds a change the layout does not */
const WITH_KEY = 'ml.layout.with' satisfies typeof LAYOUT_WITH, UNSAVED = '!';
export function fingerprint(s: Record<string, string>): string {
  const t = canonical(Object.fromEntries(Object.entries(s).filter(([k]) => k !== 'ml.tf' && !(CHART_HERE as readonly string[]).includes(k))));
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 0x01000193) >>> 0;
  return `${t.length.toString(36)}.${h.toString(36)}`;
}
/** RF36: the open layout's id in its mark (the stored text of ACTIVE_KEY, written when a layout is opened or saved), or null */
export function activeLayoutId(mark: string | null): string | null {
  try { const a = JSON.parse(mark || 'null'); return a && typeof a.id === 'string' && /^lay_[0-9a-f]{32}$/.test(a.id) ? a.id : null }
  catch { return null }
}
/** the layout this browser has open, by its mark */
export const openLayoutId = () => activeLayoutId(store.get(ACTIVE_KEY));
export const GRID_BASE_KEY = 'ml.layout.gridbase';      // step 1.5: the saved grid of the open layout (as BASE_KEY for chart 1's settings)
const RECENT = 5, AUTOSAVE_MS = 1500, SETTLE_MAX_MS = 8000;

/** the layout settings as stored now (absent ones left out) */
export function snapshotOf(get: (k: string) => string | null): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of LAYOUT_KEYS) { const v = get(k); if (v !== null && v !== '') out[k] = v }
  return out;
}
/** one text per state, whatever the order of its keys (the unsaved-changes check) */
export const canonical = (s: Record<string, string>) => JSON.stringify(Object.keys(s).filter(k => (LAYOUT_KEYS as readonly string[]).includes(k)).sort().map(k => [k, s[k]]));
/** the menu's one line: the number of charts of a multi-chart layout, then the main chart's timeframe and number of indicators */
export function summaryOf(s: Record<string, string>, grid?: LayoutGrid | null) {
  let n = 0; try { const a = JSON.parse(s['ml.ind.v1'] || '[]'); n = Array.isArray(a) ? a.length : 0 } catch { /* none */ }
  const tf = s['ml.tf'] || 'D', charts = chartsOf(grid);
  return `${charts > 1 ? `${charts} charts · ` : ''}${isTimeframe(tf) ? tfLabel(tf) : tf} · ${n} indicator${n === 1 ? '' : 's'}`;
}
/** one text per grid, whatever the order of its keys; '' for a layout of one chart (the unsaved-changes check) */
export function gridCanonical(g?: LayoutGrid | null): string {
  const sorted = (v: any): any => Array.isArray(v) ? v.map(sorted)
    : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])])) : v;
  return g ? JSON.stringify(sorted(g)) : '';
}
/** write a layout's settings; a layout setting it does not hold goes back to its default */
export function applyState(s: Record<string, string>, set: (k: string, v: string) => void, remove: (k: string) => void) {
  for (const k of LAYOUT_KEYS) { const v = s[k]; if (typeof v === 'string' && v !== '') set(k, v); else remove(k) }
}

interface Active { id: string; name: string; revision: number }
/** D17: the request the shell left on this page's frame; `why`: the sentence that says why its layout is not there; `tried`: the ticker and the
    timeframe were asked for already (a plan may answer with others), so the page only says the sentence */
type Asked = AlertChart & { why?: string; tried?: boolean };
const GONE = 'This alert\'s layout no longer exists.';
const alertWords = (n: number) => n === 1 ? 'an alert' : `${n} alerts`;
const esc = (t: string) => t.replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' } as Record<string, string>)[c]);
const ICON = {
  chev:'<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8l4 4 4-4"/></svg>',
  copy:'<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><rect x="6.5" y="6.5" width="10" height="10" rx="1.6"/><path d="M13.5 6.5V4.6c0-.9-.7-1.6-1.6-1.6H4.6C3.7 3 3 3.7 3 4.6v7.3c0 .9.7 1.6 1.6 1.6h1.9"/></svg>',
  pen:'<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 16.5l1-4L13 4a1.8 1.8 0 0 1 2.6 0l.4.4a1.8 1.8 0 0 1 0 2.6l-8.5 8.5z"/><path d="M11.5 5.5l3 3"/></svg>',
  plus:'<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M10 3.5v13M3.5 10h13"/></svg>',
  folder:'<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M2.8 5.2c0-.9.7-1.6 1.6-1.6h3.3l1.7 1.9h6.2c.9 0 1.6.7 1.6 1.6v7.6c0 .9-.7 1.6-1.6 1.6H4.4c-.9 0-1.6-.7-1.6-1.6z"/></svg>',
  star:'<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M10 2.6l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L2.8 7.9l5-.7z"/></svg>',
  trash:'<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 5.5h13M8 5.5V4h4v1.5M5.5 5.5l.8 10.2c.1.8.7 1.3 1.5 1.3h4.4c.8 0 1.4-.5 1.5-1.3l.8-10.2"/></svg>'
};

/* ---- an alert's chart (EXEC-REFINE-23DEC D17, the user 2026-12-23: "klik alert > langsung buka layout yang ada alert
   drawingnya disitu") ----
   The shell opens this Terminal for an alert (the Alerts page, a toast) and leaves the request on this page's frame
   (shared/alert-open.ts HAND). A page that starts for it opens on the alert's layout at once when nothing here would be
   lost (alertLayoutFirst, main.ts boot); else, and in a page already open, the layout opens as from the Layout menu, its
   rule for unsaved changes included (initLayouts takeAlert). */
const frame = () => { try { return window.frameElement as (HTMLElement & { [HAND]?: Asked }) | null } catch { return null } };
/** the alert's ticker and timeframe become the page's; its line or indicator is marked once the chart is there (app/alerts.ts) */
const markAlert = (ask: AlertChart) => { if (ask.layout && ask.alert) try { sessionStorage.setItem(FOCUS_KEY, ask.alert) } catch { /* storage off: the chart opens without the mark */ } };
const alertOn = (ask: AlertChart) => {
  store.set('ml.symbol', ask.ticker); followTab(ask.ticker);
  if (ask.tf) store.set('ml.tf', ask.tf);
  markAlert(ask);
};
/** the state in a `canonical` text (BASE_KEY), or null when there is none or it cannot be read */
const stateOf = (text: string | null): Record<string, string> | null => { try { const a = JSON.parse(text || 'null'); return Array.isArray(a) ? Object.fromEntries(a) : null } catch { return null } };
/** the stored page becomes the layout (its settings, its mark, its saved state), for an alert on its ticker and timeframe */
const storeLayout = (state: Record<string, string>, a: Active, ask?: AlertChart) => {
  applyState(state, (k, v) => store.set(k, v), k => store.remove(k));
  store.set(ACTIVE_KEY, JSON.stringify(a)); store.set(BASE_KEY, canonical(state)); store.set(REBASE_KEY, '1');
  store.set(WITH_KEY, fingerprint(state));
  if (ask) alertOn(ask);
};
/** how long a page that starts for an alert waits for the alert's layout before it is built without it */
const FIRST_WAIT_MS = 3000;
/** a chart worth keeping with no layout open: indicators, or a chart type or mode of its own */
const worthKeeping = (s: Record<string, string>) => { let n = 0; try { const a = JSON.parse(s['ml.ind.v1'] || '[]'); n = Array.isArray(a) ? a.length : 0 } catch { /* none */ }
  return n > 0 || (s['ml.chart.style'] || 'candle') !== 'candle' || (s['ml.chart.mode'] || 'price') !== 'price' };
/** UD538 A (ERRORS M1029): the page starts on a layout whose chart settings came from another device since (WITH_KEY): the
    layout as it is saved, before anything is loaded, so that device's chart is neither shown under its name nor saved into it.
    The arrangement and charts 2-4 are this browser's and stay. Null in every other start, and with Autosave off: nothing is
    saved by itself then, and what differs may be work not saved yet (the unsaved mark says so). A layout that is gone, or
    no answer in time: no layout is open, as after a sign-in before UD538.
    ERRORS M1119: a layout this browser opened a moment ago (REBASE_KEY: opened, not settled yet) was changed by no other device. What
    differs was written after it was stored: by the page it was opened from, still finishing its work, or by the account's copy of a
    setting. The layout as it was opened is in this browser (BASE_KEY), so it is put back from there: nothing is asked, it is never
    dropped, and the timeframe stays the one it was opened on (an alert's) */
export function layoutAgainFirst(): Promise<void> | null {
  const id = activeLayoutId(store.get(ACTIVE_KEY)), left = store.get(WITH_KEY)?.replace(UNSAVED, '');
  if (!id || !left || store.get(AUTO_KEY) === '0' || left === fingerprint(snapshotOf(k => store.get(k)))) return null;
  const opened = store.get(REBASE_KEY) === '1' ? stateOf(store.get(BASE_KEY)) : null;
  if (opened && fingerprint(opened) === left) {
    const tf = store.get('ml.tf');
    applyState(tf ? { ...opened, 'ml.tf':tf } : opened, (k, v) => store.set(k, v), k => store.remove(k));
    return null;
  }
  let done = false;
  const none = () => { if (done) return; done = true; for (const k of [ACTIVE_KEY, WITH_KEY, BASE_KEY, GRID_BASE_KEY, REBASE_KEY]) store.remove(k) };
  const read = layoutsApi.get(id).then(l => {
    if (done) return;
    done = true;
    storeLayout(l.state, { id:l.layout_id, name:l.name, revision:l.revision });
    if (store.get(GRID_BASE_KEY) === null && l.grid) store.set(GRID_BASE_KEY, gridCanonical(l.grid));
  }).catch(none);
  return Promise.race([read, new Promise<void>(end => setTimeout(() => { none(); end() }, FIRST_WAIT_MS))]);
}
/** the page starts for an alert that is in another layout: that layout, before anything is loaded, so the chart it would
    leave a moment later is never drawn nor read. Only with nothing to ask
    or save (the open layout as it was saved, or none and no chart worth keeping) and one chart before and after; null, or a
    promise that changed nothing: takeAlert's, once the page is built */
export function alertLayoutFirst(ticker: string | null): Promise<void> | null {
  const f = frame(), ask = f?.[HAND], open = activeLayoutId(store.get(ACTIVE_KEY)), now = snapshotOf(k => store.get(k));
  if (!f || !ask?.layout || ask.ticker !== ticker || open === ask.layout || store.get(REBASE_KEY) === '1') return null;
  if (gridHooks.layoutGrid?.get() || store.get(GRID_BASE_KEY)) return null;
  if (open ? canonical(now) !== store.get(BASE_KEY) : worthKeeping(now)) return null;
  let late = false;                                          // no answer in time: the page is built without it
  const read = layoutsApi.get(ask.layout).then(l => {
    if (late || l.grid || f[HAND] !== ask) return;
    delete f[HAND];
    layoutsApi.mark(l.layout_id, { opened:true }).catch(() => {});
    gridHooks.layoutGrid?.apply(null);
    storeLayout(l.state, { id:l.layout_id, name:l.name, revision:l.revision }, ask);
  }).catch(() => { /* gone, refused or no answer: said once the page is built */ });
  return Promise.race([read, new Promise<void>(done => setTimeout(() => { late = true; done() }, FIRST_WAIT_MS))]);
}

/** the toolbar's Layout button, after Price / Return, under the name of the layout this browser has open (ACTIVE_KEY) */
function layoutButton(): void {
  const anchor = $('modeGroup') as HTMLElement | null;
  if (!anchor || $('layoutBtn')) return;
  let name = 'Layout';
  try { const a = JSON.parse(store.get(ACTIVE_KEY) || 'null'); if (a && typeof a.id === 'string' && typeof a.name === 'string') name = a.name } catch { /* none open */ }
  const btn = document.createElement('button');
  btn.type = 'button'; btn.id = 'layoutBtn'; btn.className = 'lay-btn'; btn.setAttribute('aria-haspopup', 'menu'); btn.setAttribute('aria-expanded', 'false');
  btn.innerHTML = `<span class="lay-name">${esc(name)}</span>${ICON.chev}`;
  const sep = document.createElement('div'); sep.className = 'divider lay-div';
  anchor.after(sep, btn);
}

export function initLayouts(ctx: Ctx) {
  const pre = $('layoutBtn') as HTMLButtonElement | null;
  if (ctx.M.mode !== 'live' || pre?.dataset.live) return;   // this build's button is there already
  const read = <T>(k: string, d: T): T => { try { return JSON.parse(store.get(k) || 'null') ?? d } catch { return d } };
  let active: Active | null = read<Active | null>(ACTIVE_KEY, null);
  if (active && (typeof active.id !== 'string' || typeof active.name !== 'string')) active = null;
  let autosave = store.get(AUTO_KEY) !== '0';
  /* base: the saved state of the open layout. QA round 3 (M3): after a layout is opened it is the layout's own state, never
     what the page holds once it settles, so a change made while the page restores itself still counts as a change */
  let base = store.get(BASE_KEY) || '';
  let settling = store.get(REBASE_KEY) === '1', switching = false;
  /* UD538 A: after a sign-in the browser holds the mark and not what the layout holds (shared/workspace-account.ts): until the
     account said it, nothing counts as a change and nothing is saved (readSaved, below). `kept`: the chart was left with
     every change saved */
  let unread = !!active && store.get(BASE_KEY) === null;
  const kept = !store.get(WITH_KEY)?.endsWith(UNSAVED);
  const setActive = (a: Active | null) => { active = a; if (a) store.set(ACTIVE_KEY, JSON.stringify(a)); else { store.remove(ACTIVE_KEY); store.remove(WITH_KEY); unread = false } paint() };
  const setBase = (s: Record<string, string>) => { base = canonical(s); store.set(BASE_KEY, base); left(); paint() };
  const now = () => snapshotOf(k => store.get(k));
  /* step 1.5: the grid's part of a layout. EXEC-SYNC-15DES SY6: it is the principal's only while the hook says so (held:
     terminal.multichart, and no more charts than the plan's number; app/grid/rights.ts). Not held (a chart frame has no
     hook at all), nothing of it is compared or sent: a save names no grid, so the stored one stays as it is
     (apps/edge-bff/app/layouts.py), and the layout's line keeps saying the charts it holds. */
  const hook = gridHooks.layoutGrid || null;
  const G = () => hook && hook.held() ? hook : null;
  let gridBase = hook ? store.get(GRID_BASE_KEY) || '' : '', gridTouched = false;
  const gridNow = (): LayoutGrid | null => G()?.get() ?? null;
  const setGridBase = (g: LayoutGrid | null) => { if (!hook) return; gridBase = gridCanonical(g); gridBase ? store.set(GRID_BASE_KEY, gridBase) : store.remove(GRID_BASE_KEY) };
  const gridChanged = () => !!G() && gridCanonical(gridNow()) !== gridBase;
  /** the grid the open layout holds on the server, as far as this page read it (its base), for a save that sends none */
  const gridKept = (): LayoutGrid | null => { try { return gridBase ? JSON.parse(gridBase) : null } catch { return null } };
  /** what a save sends: chart 1's settings and, for a principal that holds the grid, the grid (null with one chart) */
  const snap = () => { const state = now(), sent = !!G(), grid = gridNow();
    return { state, grid, sent, body:{ state, summary:summaryOf(state, sent ? grid : gridKept()), ...(sent ? { grid } : {}) } } };
  /* QA round 4 (M1, M2): while an opened layout restores itself, the page writes its own settings (defaults, a normalised
     list); only a setting the user changed counts then. A write within GESTURE_MS of the user's pointer or key is the
     user's (touched); at settle every untouched setting is taken as the page wrote it */
  const GESTURE_MS = 1500, touched = new Set<string>(); let gestureAt = 0;
  addEventListener('pointerdown', () => { gestureAt = Date.now() }, true); addEventListener('keydown', () => { gestureAt = Date.now() }, true);
  const baseObj = (): Record<string, string> => { try { return Object.fromEntries(JSON.parse(base || '[]')) } catch { return {} } };
  const changed = () => { const n = now(), b = baseObj(); return LAYOUT_KEYS.filter(k => (n[k] ?? null) !== (b[k] ?? null)) };
  const dirty = () => !!active && !unread && (settling ? changed().some(k => touched.has(k)) || (gridTouched && gridChanged())
    : canonical(now()) !== base || gridChanged());
  /* QA round 4 (M4): another tab of this browser may open another layout (the settings are shared by the tabs); this tab
     then stops saving instead of writing that tab's chart into its own layout */
  let stale = false;
  const owns = () => { const a = read<Active | null>(ACTIVE_KEY, null); return !!active && !!a && a.id === active.id };
  /** the settings as this page leaves them are the open layout's (WITH_KEY) */
  const left = () => { if (active && !stale && owns()) store.set(WITH_KEY, fingerprint(now()) + ((unread ? !kept : dirty()) ? UNSAVED : '')) };
  /** QA round 3 (M4): with no layout open, a chart worth keeping (indicators, or a chart type or mode of its own) */
  const unsavedWork = () => worthKeeping(now()) || !!gridNow();
  const MAC = /Mac|iPhone|iPad/.test(navigator.platform || '');

  /* ---- the toolbar button, after Price / Return (the user's red box) ---- */
  layoutButton();
  const btn = $('layoutBtn') as HTMLButtonElement;
  btn.dataset.live = '1';
  /* QA round 3 (M6, L6): a message wraps and sits at the bottom (never over the menu); a failure stays until it is closed */
  const toast = document.createElement('div'); toast.className = 'lay-toast'; toast.setAttribute('role', 'status'); toast.setAttribute('aria-live', 'polite');
  document.body.appendChild(toast);
  let toastTimer: any = 0;
  const say = (t: string, error = false) => {
    toast.innerHTML = `<span>${esc(t)}</span>${error ? '<button type="button" class="lay-tx" aria-label="Close message">×</button>' : ''}`;
    toast.classList.toggle('err', error); toast.classList.add('show'); clearTimeout(toastTimer);
    if (!error) toastTimer = setTimeout(() => toast.classList.remove('show'), 2600);
  };
  const fail = (e: any, what: string) => say(e?.message || what, true);
  toast.addEventListener('click', e => { if ((e.target as HTMLElement).closest('.lay-tx')) toast.classList.remove('show') });
  function paint() {
    const d = dirty();
    btn.innerHTML = `<span class="lay-name">${esc(active ? active.name : 'Layout')}</span>${d ? '<i class="lay-dirty" title="Unsaved changes"></i>' : ''}${ICON.chev}`;
    btn.title = active ? `Layout: ${active.name}${stale ? ' (another tab opened a different layout: reload this tab)' : d ? ' (unsaved changes)' : autosave ? ' (saved automatically)' : ''}` : 'Save or open a chart layout';
    btn.setAttribute('aria-label', btn.title);
  }

  /* ---- saving ---- */
  let chain: Promise<unknown> = Promise.resolve(), timer: any = 0;
  let list: LayoutMeta[] = [], listError = '', listing = false;
  const fetchList = async () => { listing = true; try { list = (await layoutsApi.list()).layouts; listError = '' } catch (e: any) { list = []; listError = e?.message || 'Saved layouts could not be read.' } finally { listing = false } };
  const freeName = (want: string) => { const names = new Set(list.map(l => l.name)); if (!names.has(want)) return want; let k = 2; while (names.has(`${want} ${k}`)) k++; return `${want} ${k}` };
  const create = (name: string, body: Omit<LayoutBody, 'name'>) => layoutsApi.put(newLayoutId(), { name, ...body });
  /** save the chart into the open layout (none: ask for a name first). The chart wins over a newer revision saved from
      another tab or device, since it is what the user asked to keep; the stored name stays (QA round 3, M5) */
  /** ERRORS M1168: an answer about a layout is taken only while that layout is the one open here. A save under way when another layout was
      opened (its own page's, or one of an ended build of the page) answered after the new layout was stored, and wrote the old one, or
      nothing, over it: the page then opened without the layout that was asked for */
  const stillOpen = (id: string) => !switching && active?.id === id && owns();
  const save = (loud: boolean) => chain = chain.then(async () => {
    clearTimeout(timer); timer = 0;
    if (unread) { await readSaved(); if (unread) { if (loud) say('The layout could not be read, so nothing was saved. Try again in a minute; your chart is unchanged.', true); return } }
    if (!active) { await saveAs('Save layout', 'My layout'); return }
    if (stale || !owns()) { stale = true; paint(); say('Another tab opened a different layout. Reload this tab to work on it here; this tab no longer saves.', true); return }
    if (!dirty()) { if (loud) say(`“${active.name}” is already saved`); return }      // QA round 3 (L5): no write without a change
    const { state, grid, sent, body } = snap(), id = active.id;
    try {
      let r;
      try { r = await layoutsApi.put(active.id, { name:active.name, ...body, revision:active.revision }) }
      catch (e) {
        if (!(e instanceof LayoutApiError) || e.code !== 'REVISION_CONFLICT') throw e;
        const cur = await layoutsApi.get(id);
        r = await layoutsApi.put(id, { name:cur.name, ...body, revision:cur.revision });
      }
      if (!stillOpen(id)) return;                              // saved, and no longer the layout of this chart
      if (sent) setGridBase(grid);                             // a save without a grid left the stored one as it was
      setActive({ id:r.layout_id, name:r.name, revision:r.revision }); setBase(state);
      if (loud) say(`Saved “${r.name}”`);
    } catch (e: any) {
      if (!stillOpen(id)) return;
      if (e instanceof LayoutApiError && e.status === 404) gone();
      else fail(e, 'The layout could not be saved. Try again in a minute; your chart is unchanged.');
    }
  }).catch(() => {});
  const saveAs = async (title: string, suggest: string) => {
    await fetchList();
    const name = await askName(title, freeName(suggest), async n => {
      // RF36 (UD500 A): the new layout holds a copy of the drawings shown, once every change waiting is on the account
      await drawingScope.flush();
      const { state, grid, sent, body } = snap(), r = await create(n, { ...body, summary:summaryOf(state, sent ? grid : null),
        drawings_from:drawingScope.layout() ?? 'no_layout' });
      if (switching) return;                                   // another layout is being opened: the new one is saved, not opened
      setGridBase(sent ? grid : null);                         // a new layout holds what was sent: no grid when none was
      setActive({ id:r.layout_id, name:r.name, revision:r.revision }); setBase(state);
      drawingScope.set(r.layout_id);                           // its drawings from now on (the same, copied)
    });
    if (name && active) say(`Saved “${active.name}”`);
  };
  const gone = () => { setActive(null); forgetBase(); drawingScope.set(null, true); say('This layout was deleted on another device or tab. Use Save layout to keep this chart.', true) };
  /** UD538 A: what the open layout holds, once, after a sign-in: its name and revision now, its state to compare with. The
      chart stays as it is. Left with every change saved, it settles as an opened layout does (what the page writes by itself
      is no change); else the difference is the unsaved change it was. Not read (no connection): the next change asks again */
  let reading: Promise<void> | null = null;
  const readSaved = () => reading ||= layoutsApi.get(active!.id).then(l => {
    if (!unread || !stillOpen(l.layout_id)) return;
    unread = false; settling = kept; if (kept) store.set(REBASE_KEY, '1');
    setGridBase(l.grid ?? null); setActive({ id:l.layout_id, name:l.name, revision:l.revision }); setBase(l.state);
    if (kept) settle(); else schedule();
  }, e => { if (unread && e instanceof LayoutApiError) { if (e.status === 404) gone(); else if (e.access) { setActive(null); forgetBase() } } }).finally(() => { reading = null });
  const schedule = () => { if (unread) { readSaved(); return } if (autosave && active && !stale && dirty()) { clearTimeout(timer); timer = setTimeout(() => save(false), AUTOSAVE_MS) } };
  storeWatch.add(k => { if (!(LAYOUT_KEYS as readonly string[]).includes(k) || switching) return; if (Date.now() - gestureAt < GESTURE_MS) touched.add(k); left(); paint(); schedule() });
  /* the grid changed (the arrangement, a switch, Maximise, a ticker, a setting of charts 2-4): as a setting of chart 1 above */
  if (hook) { hook.watch(byUser => { if (switching) return; if (byUser) gridTouched = true; left(); paint(); schedule() }); onDispose(() => hook.watch(null)) }
  const forgetBase = () => { store.remove(BASE_KEY); base = ''; store.remove(GRID_BASE_KEY); gridBase = '' };
  addEventListener('storage', e => {
    if (e.key !== ACTIVE_KEY || !active || owns() || stale) return;
    stale = true; clearTimeout(timer); timer = 0; paint();
    say('Another tab opened a different layout. Reload this tab to work on it here; this tab no longer saves.', true);
  });
  /* after a layout is opened the page restores itself (each part writes its settings again); once it has settled, a
     difference from the layout is a change: shown, and saved when Autosave is on */
  const settled = () => {
    const n = now(), b = baseObj(), merged: Record<string, string> = {};
    for (const k of LAYOUT_KEYS) { const v = touched.has(k) ? b[k] : n[k]; if (v !== undefined) merged[k] = v }
    if (!gridTouched && G()) setGridBase(gridNow());                 // the charts wrote their settings again; a grid the user changed meanwhile stays a change
    settling = false; store.remove(REBASE_KEY); setBase(merged); schedule();
  };
  /* settled: the page's parts are built (the Flow Timeline's data is read) and, in a grid, every chart frame is */
  const settle = () => { const t0 = Date.now(), wait = () => ((window as any).__flowAll && (!G() || hook!.ready())) || Date.now() - t0 > SETTLE_MAX_MS ? setTimeout(settled, 600) : setTimeout(wait, 250); setTimeout(wait, 1500) };
  if (settling) settle();
  else if (unread || dirty()) schedule();                        // QA round 3 (L2): a change left unsaved by a reload
  /* a change still waiting for its autosave when the page goes away is sent on the way out */
  addEventListener('pagehide', () => {
    if (!timer || !active || stale || !owns() || !dirty()) return;
    layoutsApi.putOnLeave(active.id, { name:active.name, ...snap().body, revision:active.revision });
  });

  left();
  if (active) layoutsApi.prime();                                 // QA round 4 (L1): the token is there for a save on leave
  /* ---- switching layouts: the page reloads on the same ticker with the layout's settings ---- */
  /* QA round 4 (M3): before leaving, a change is saved when Autosave is on; one still unsaved (Autosave off, or a save
     that failed) is never dropped without asking */
  const flush = async () => { clearTimeout(timer); timer = 0; await chain; if (autosave && !stale && dirty()) await save(false) };
  const okToLeave = async () => {
    if (active) return stale || !dirty() || await confirmBox(`Discard the unsaved changes to “${active.name}”?`, 'Discard changes');
    return !unsavedWork() || await confirmBox('This chart is not saved as a layout. Discard it? (Save layout keeps it.)', 'Discard chart');
  };
  const load = async (state: Record<string, string>, a: Active, grid: LayoutGrid | null, ask?: AlertChart) => {
    switching = true; clearTimeout(timer); timer = 0;
    if (hook) { hook.apply(grid); grid ? store.set(GRID_BASE_KEY, gridCanonical(grid)) : store.remove(GRID_BASE_KEY) }   // the grid, its tickers, charts 2-4
    /* a layout of several charts (the check of 2026-12-23): the chart that shows the alert's ticker shows the alert, and the others stay
       as saved (chart 1 took the ticker, and the next save wrote it over the layout); none of them: chart 1 takes it, as the page */
    const at = ask && G() ? chartWith(grid, ask.ticker) : null;
    storeLayout(state, a, at === null ? ask : undefined);      // after the grid, which writes the main chart's ticker
    if (ask && at !== null) { hook!.start(at, ask.tf); markAlert(ask) }
    location.reload();
  };
  /* EXEC-ALERT-LAYOUTS L4: the Alerts panel names the layout an alert's line is in and opens it (app/alerts.ts focus) */
  ctx.layoutNameOf = async (id: string) => { if (!list.length) await fetchList(); return list.find(l => l.layout_id === id)?.name ?? null };
  ctx.openLayout = (id: string) => openLayout(id);
  const openLayout = async (id: string, ask?: AlertChart) => {
    if (active && id === active.id && !ask && !dirty()) { closeMenu(true); return }
    /* an alert's layout that no longer exists: nothing is left for it, so nothing is asked first (the check of 2026-12-23) */
    if (ask && dirty() && await layoutsApi.get(id).then(() => false, e => e instanceof LayoutApiError && e.status === 404)) { hand({ ...ask, layout:null, why:GONE }); takeAlert(); return }
    await flush(); if (!(await okToLeave())) return;
    try {
      const l = await layoutsApi.get(id);
      await layoutsApi.mark(id, { opened:true }).catch(() => {});
      await load(l.state, { id:l.layout_id, name:l.name, revision:l.revision }, l.grid ?? null, ask);
    } catch (e: any) {
      if (ask && e instanceof LayoutApiError && e.status === 404) { hand({ ...ask, layout:null, why:GONE }); takeAlert(); return }
      if (e instanceof LayoutApiError && e.status === 404) { await fetchList(); redrawOpen(); say('That layout no longer exists (deleted on another device or tab). The list is updated.', true) }
      else if (ask) { hand({ ...ask, layout:null, why:e?.message || 'The alert\'s layout could not be opened. Try again in a minute.' }); takeAlert() }   // refused or no answer: the ticker and the timeframe still open
      else fail(e, 'The layout could not be opened. Try again in a minute.');
    }
  };

  /* ---- an alert's chart (D17, above): the request read when the page is built and when the shell says so. The layout the
     alert names opens as from the menu; opened already, or none named, only the ticker and the timeframe change. A layout
     that no longer exists: the ticker and the timeframe, then a sentence. ---- */
  const hand = (ask: Asked) => { const f = frame(); if (f) f[HAND] = ask };
  const takeAlert = () => {
    const f = frame(), ask = f?.[HAND];
    if (!f || !ask) return;
    delete f[HAND];
    if (ask.layout && !(active?.id === ask.layout && !stale && owns())) { openLayout(ask.layout, ask); return }
    /* several charts: the one that shows the ticker is chosen and takes the timeframe, whichever was chosen before; none: chart 1 */
    const at = chartWith(gridNow(), ask.ticker);
    if (at !== null) { markAlert(ask); hook!.show(at, ask.tf); if (ask.why) say(`${ask.why} ${ask.ticker} is shown without it.`, true); return }
    if (gridNow()) hook!.show(0, null);
    const b = ask.tf ? document.querySelector<HTMLButtonElement>(`#timeframeGroup button[data-timeframe="${CSS.escape(ask.tf)}"]`) : null;
    const here = !!ask.tried || ask.ticker === ctx.SYMBOL, press = !ask.tried && !!b && !b.disabled && !b.classList.contains('active');
    // the page is built again (a reload on the ticker, the timeframe in place): the sentence is said on the new one, once
    if (ask.why && (!here || press)) hand({ ...ask, tried:true });
    else if (ask.why) { say(`${ask.why} ${ask.ticker} is shown without it.`, true); return }
    alertOn({ ...ask, tf:here ? null : ask.tf });
    if (!here) pickTicker(ask.ticker, ctx.SYMBOL, ask.tf);
    else if (press) b!.click();
    else if (ask.layout) ctx.alerts?.refresh();                // the chart stays: its alerts are read again, then the mark
  };
  const onHand = (e: MessageEvent) => { if (e.origin === location.origin && e.source === window.parent && e.data?.source === 'edge' && e.data.type === HAND_MESSAGE) takeAlert() };
  if (window.parent !== window) { addEventListener('message', onHand); takeAlert() }

  /* ---- the menu ---- */
  const menu = document.createElement('div');
  menu.className = 'lay-menu'; menu.hidden = true; menu.setAttribute('role', 'menu'); menu.setAttribute('aria-label', 'Layout');
  document.body.appendChild(menu);
  const ordered = () => [...list].sort((a, b) => Number(b.favorite) - Number(a.favorite) || (a.opened_at < b.opened_at ? 1 : a.opened_at > b.opened_at ? -1 : 0));
  const starBtn = (l: LayoutMeta, role = '') => `<button type="button" class="lay-star${l.favorite ? ' fav' : ''}"${role} data-star="${l.layout_id}" aria-pressed="${l.favorite}" aria-label="${esc(`${l.favorite ? 'Remove' : 'Add'} “${l.name}” ${l.favorite ? 'from' : 'to'} favourites`)}">${ICON.star}</button>`;
  /* QA round 3 (L3): the row is a group of two controls (open, star), the open layout marked with aria-current */
  const recentRow = (l: LayoutMeta) => { const on = !!active && l.layout_id === active.id;
    return `<div class="lay-item${on ? ' on' : ''}" role="none"><button type="button" class="lay-open" role="menuitem" data-open="${l.layout_id}"${on ? ' aria-current="true"' : ''}>
      <span class="lay-iname"><b>${esc(l.name)}</b><small>${esc(l.summary || '')}</small></span></button>${starBtn(l)}</div>` };
  const kbd = (t: string) => `<kbd>${t}</kbd>`;
  function renderMenu() {
    const recent = ordered().slice(0, RECENT), same = active && !dirty();
    menu.innerHTML = `<button type="button" class="lay-mi" role="menuitem" data-act="save"${same ? ' aria-disabled="true" title="No unsaved changes"' : ''}><span>Save layout</span>${kbd(MAC ? '⌘ S' : 'Ctrl + S')}</button>
      <label class="lay-mi lay-switch"><span>Autosave</span><input type="checkbox" role="menuitemcheckbox" ${autosave ? 'checked aria-checked="true"' : 'aria-checked="false"'} aria-label="Autosave"><i></i></label>
      <div class="lay-sep" role="separator"></div>
      <button type="button" class="lay-mi" role="menuitem" data-act="copy">${ICON.copy}<span>Make a copy…</span></button>
      <button type="button" class="lay-mi" role="menuitem" data-act="rename"${active ? '' : ' aria-disabled="true" title="Save the chart as a layout first"'}>${ICON.pen}<span>Rename…</span></button>
      <div class="lay-sep" role="separator"></div>
      <button type="button" class="lay-mi" role="menuitem" data-act="new">${ICON.plus}<span>Create new layout…</span></button>
      <div class="lay-sep" role="separator"></div>
      <div class="lay-head" role="presentation">Recently used</div>
      ${listing && !list.length ? '<div class="lay-msg">Loading…</div>' : listError ? `<div class="lay-msg">${esc(listError)}</div>` : recent.length ? recent.map(recentRow).join('') : '<div class="lay-msg">No saved layouts yet.</div>'}
      <div class="lay-sep" role="separator"></div>
      <button type="button" class="lay-mi" role="menuitem" data-act="open">${ICON.folder}<span>Open layout…</span>${kbd('.')}</button>`;
  }
  const place = () => { const r = btn.getBoundingClientRect(), w = menu.offsetWidth;
    menu.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px'; menu.style.top = (r.bottom + 6) + 'px';
    menu.style.maxHeight = Math.max(200, innerHeight - r.bottom - 16) + 'px' };
  /* the menu's focus order for the arrow keys (QA round 3, M1: the Autosave switch is its input) */
  const navItems = () => [...menu.querySelectorAll<HTMLElement>('.lay-mi:not(.lay-switch), .lay-switch input, .lay-open')];
  const keepFocus = (sel: string | null) => { if (sel) (menu.querySelector(sel) as HTMLElement | null)?.focus() };
  async function openMenu() {
    toast.classList.remove('show');
    listing = true; renderMenu();                                 // QA round 4 (L3): "Loading…" until the list is read
    menu.hidden = false; btn.setAttribute('aria-expanded', 'true'); place();
    navItems()[0]?.focus();
    await fetchList();
    if (menu.hidden) return;
    const f = document.activeElement as HTMLElement | null, sel = f && menu.contains(f) ? (f.dataset.act ? `[data-act="${f.dataset.act}"]` : f.dataset.open ? `[data-open="${f.dataset.open}"]` : f.dataset.star ? `[data-star="${f.dataset.star}"]` : f.matches('input') ? '.lay-switch input' : null) : null;
    renderMenu(); place(); keepFocus(sel);
  }
  function closeMenu(focus = false) { if (menu.hidden) return; menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); if (focus) btn.focus() }
  /* track guest: a principal without terminal.layouts (a visitor, the free plan) gets the box (sign in, or upgrade)
     instead of a menu whose every read and save the server refuses */
  btn.addEventListener('click', () => { if (ctx.M.locks?.feature('terminal.layouts')) { askLocked({ kind:'feature', id:'terminal.layouts' }); return }
    menu.hidden ? openMenu() : closeMenu() });
  document.addEventListener('pointerdown', e => { const t = e.target as Node; if (!menu.hidden && !menu.contains(t) && !btn.contains(t)) closeMenu() }, true);
  addEventListener('resize', () => { if (!menu.hidden) place() });
  // Escape closes the menu wherever the focus is (a star click redraws the menu)
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !menu.hidden && !document.querySelector('.lay-back')) closeMenu(true) });
  menu.addEventListener('keydown', e => {
    const t = e.target as HTMLElement;
    if (e.key === 'ArrowRight' && t.matches('.lay-open')) { e.preventDefault(); (t.parentElement?.querySelector('.lay-star') as HTMLElement | null)?.focus(); return }
    if (e.key === 'ArrowLeft' && t.matches('.lay-star')) { e.preventDefault(); (t.parentElement?.querySelector('.lay-open') as HTMLElement | null)?.focus(); return }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    const items = navItems(), at = t.matches('.lay-star') ? t.parentElement?.querySelector('.lay-open') : t, k = items.indexOf(at as HTMLElement);
    e.preventDefault();
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (k + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
    items[k < 0 && e.key === 'ArrowUp' ? items.length - 1 : k < 0 && e.key === 'ArrowDown' ? 0 : next]?.focus();
  });
  menu.addEventListener('change', e => {
    const box = e.target as HTMLInputElement; if (box.type !== 'checkbox') return;
    autosave = box.checked; box.setAttribute('aria-checked', String(autosave)); store.set(AUTO_KEY, autosave ? '1' : '0'); paint();
    if (autosave && dirty()) save(false);
  });
  const toggleStar = async (id: string, redraw: () => void, focusSel: string) => {
    const l = list.find(x => x.layout_id === id); if (!l) return;
    try { const r = await layoutsApi.mark(id, { favorite:!l.favorite }); l.favorite = r.favorite; redraw(); (document.querySelector(focusSel) as HTMLElement | null)?.focus() }
    catch (er: any) { if (er instanceof LayoutApiError && er.status === 404) { await fetchList(); redraw() } fail(er, 'The star could not be changed. Try again in a minute.') }
  };
  menu.addEventListener('click', async e => {
    const t = e.target as HTMLElement, star = t.closest('[data-star]') as HTMLElement | null;
    if (star) { e.stopPropagation(); const id = star.dataset.star!; toggleStar(id, renderMenu, `.lay-menu [data-star="${id}"]`); return }
    const row = t.closest('[data-open]') as HTMLElement | null;
    if (row) { closeMenu(); openLayout(row.dataset.open!); return }
    const item = t.closest('[data-act]') as HTMLElement | null, act = item?.dataset.act; if (!act) return;
    if (act === 'rename' && !active) { say('Save the chart as a layout first (Save layout), then it can be renamed.'); return }
    closeMenu();
    if (act === 'save') save(true);
    else if (act === 'copy') saveAs('Make a copy', active ? `${active.name} copy` : 'My layout');
    else if (act === 'rename') renameLayout();
    else if (act === 'new') newLayout();
    else if (act === 'open') openDialog();
  });

  async function renameLayout() {
    const was = active!;
    const name = await askName('Rename layout', was.name, async n => {
      const cur = await layoutsApi.get(was.id);
      const r = await layoutsApi.put(was.id, { name:n, state:cur.state, summary:cur.summary, revision:cur.revision });
      if (stillOpen(was.id)) setActive({ id:r.layout_id, name:r.name, revision:r.revision });
    });
    if (name) say(`Renamed to “${active!.name}”`);
  }
  async function newLayout() {
    await flush(); if (!(await okToLeave())) return;
    await fetchList();
    let k = 1; const names = new Set(list.map(l => l.name)); while (names.has(`Untitled ${k}`)) k++;
    await askName('Create new layout', `Untitled ${k}`, async n => {
      const r = await create(n, { state:{}, summary:summaryOf({}), ...(G() ? { grid:null } : {}) });   // a new layout is one empty chart
      await load({}, { id:r.layout_id, name:r.name, revision:r.revision }, null);
    });
  }

  /* ---- dialogs (QA round 3, M2): Escape closes them wherever the focus is, Tab stays inside, and the focus goes back to
     the Layout button (or what opened them, when it is still on screen) ---- */
  const modal = (inner: string, label: string, onClose?: () => void) => {
    const back = document.createElement('div'); back.className = 'lay-back';
    back.innerHTML = `<div class="lay-dlg" role="dialog" aria-modal="true" aria-label="${esc(label)}">${inner}</div>`;
    document.body.appendChild(back);
    const was = document.activeElement as HTMLElement | null;
    const opener = was && was !== document.body && was.isConnected && was.offsetParent !== null && !menu.contains(was) ? was : btn;
    const dlg = back.firstElementChild as HTMLElement;
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return }
      if (e.key !== 'Tab') return;
      const f = [...dlg.querySelectorAll<HTMLElement>('button:not([disabled]),input,[tabindex="0"]')].filter(x => x.offsetParent !== null);
      if (!f.length) return;
      const i = f.indexOf(document.activeElement as HTMLElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus() } else if (!e.shiftKey && (i === f.length - 1 || i < 0)) { e.preventDefault(); f[0].focus() }
    };
    const close = () => { document.removeEventListener('keydown', key, true); back.remove(); onClose?.(); opener.focus?.() };
    document.addEventListener('keydown', key, true);
    back.addEventListener('pointerdown', e => { if (e.target === back) close() });
    return { back, dlg, close };
  };
  /** a name, sent through `commit` (its refusal is shown under the field); resolves to the name, or null when cancelled */
  function askName(title: string, suggest: string, commit: (name: string) => Promise<void>) {
    return new Promise<string | null>(resolve => {
      let result: string | null = null;
      const { dlg, close } = modal(`<h3>${esc(title)}</h3><input class="lay-in" type="text" maxlength="120" value="${esc(suggest)}" aria-label="Layout name">
        <div class="lay-err" role="alert"></div><div class="lay-btns"><button type="button" class="lay-b2" data-x>Cancel</button><button type="button" class="lay-b1" data-ok>Save</button></div>`, title, () => resolve(result));
      const input = dlg.querySelector('input') as HTMLInputElement, err = dlg.querySelector('.lay-err') as HTMLElement, ok = dlg.querySelector('[data-ok]') as HTMLButtonElement;
      const go = async () => {
        const n = input.value.replace(/\s+/g, ' ').trim();
        if (!n) { err.textContent = 'Give the layout a name.'; input.focus(); return }
        ok.disabled = true; err.textContent = '';
        try { await commit(n); result = n; close() } catch (e: any) { err.textContent = e?.message || 'Not saved. Try again in a minute.'; ok.disabled = false; input.focus() }
      };
      ok.onclick = go; (dlg.querySelector('[data-x]') as HTMLElement).onclick = close;
      input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go() } });
      input.focus(); input.select();
    });
  }
  function confirmBox(text: string, yes: string) {
    return new Promise<boolean>(resolve => {
      let result = false;
      const { dlg, close } = modal(`<p>${esc(text)}</p><div class="lay-btns"><button type="button" class="lay-b2" data-x>Cancel</button><button type="button" class="lay-b1 warn" data-ok>${esc(yes)}</button></div>`, 'Confirm', () => resolve(result));
      (dlg.querySelector('[data-ok]') as HTMLElement).onclick = () => { result = true; close() };
      (dlg.querySelector('[data-x]') as HTMLElement).onclick = close;
      (dlg.querySelector('[data-x]') as HTMLElement).focus();
    });
  }
  let redrawOpen = () => {};
  async function openDialog() {
    if (document.querySelector('.lay-back')) return;
    const { dlg, close } = modal(`<h3>Open layout</h3><input class="lay-in" type="search" placeholder="Search layouts" aria-label="Search layouts">
      <div class="lay-list" role="listbox" aria-label="Saved layouts"><div class="lay-msg">Loading…</div></div>
      <div class="lay-btns"><button type="button" class="lay-b2" data-x>Close</button></div>`, 'Open layout', () => { redrawOpen = () => {} });
    dlg.classList.add('wide');
    const q = dlg.querySelector('input') as HTMLInputElement, box = dlg.querySelector('.lay-list') as HTMLElement;
    let armed = '', armedAlerts = 0;                // RF36: the second ask, naming the alerts that read the layout's drawings
    const day = (t: string) => dateFormat('en-GB', { day:'2-digit', month:'short', year:'numeric' }).format(new Date(t)).replace('Sept', 'Sep');
    const draw = (focus?: string) => {
      if (listError) { box.innerHTML = `<div class="lay-msg">${esc(listError)}</div>`; return }
      const f = q.value.trim().toLowerCase(), rows = ordered().filter(l => !f || l.name.toLowerCase().includes(f));
      box.innerHTML = rows.length ? rows.map(l => { const on = !!active && l.layout_id === active.id;
        return `<div class="lay-orow${on ? ' on' : ''}" role="option" tabindex="0" data-open="${l.layout_id}" aria-selected="${on}">
          ${starBtn(l)}
          <span class="lay-iname"><b title="${esc(l.name)}">${esc(l.name)}</b><small>${esc(l.summary || '')} · saved ${day(l.updated_at)}</small></span>
          <button type="button" class="lay-del${armed === l.layout_id ? ' armed' : ''}" data-del="${l.layout_id}" aria-label="${esc(armed !== l.layout_id ? `Delete “${l.name}”`
            : armedAlerts ? `Click again to delete “${l.name}” and ${armedAlerts === 1 ? 'the alert that uses' : `the ${armedAlerts} alerts that use`} its drawings` : `Click again to delete “${l.name}”`)}">${armed !== l.layout_id ? ICON.trash
            : armedAlerts ? `Delete with ${alertWords(armedAlerts)}?` : 'Delete?'}</button></div>` }).join('')
        : `<div class="lay-msg">${list.length ? 'No layout matches.' : 'No saved layouts yet. Use Save layout to keep this chart.'}</div>`;
      if (focus) (box.querySelector(focus) as HTMLElement | null)?.focus();
    };
    redrawOpen = () => draw();
    q.addEventListener('input', () => { armed = ''; armedAlerts = 0; draw() });
    (dlg.querySelector('[data-x]') as HTMLElement).onclick = close;
    dlg.addEventListener('keydown', e => {
      const t = e.target as HTMLElement;
      if (e.key === 'Enter' && t.matches('.lay-orow')) { e.preventDefault(); t.click(); return }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const rows = [...box.querySelectorAll<HTMLElement>('.lay-orow')]; if (!rows.length) return;
      const at = rows.indexOf(t.closest('.lay-orow') as HTMLElement);
      e.preventDefault(); rows[at < 0 ? (e.key === 'ArrowDown' ? 0 : rows.length - 1) : Math.max(0, Math.min(rows.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)))].focus();
    });
    box.addEventListener('click', async e => {
      const t = e.target as HTMLElement, star = t.closest('[data-star]') as HTMLElement | null, del = t.closest('[data-del]') as HTMLElement | null;
      if (star) { const id = star.dataset.star!; toggleStar(id, () => draw(), `.lay-list [data-star="${id}"]`); return }
      if (del) {
        const id = del.dataset.del!;
        if (armed !== id) { armed = id; armedAlerts = 0; draw(`[data-del="${id}"]`); return }
        try {
          const at = [...box.querySelectorAll('.lay-orow')].findIndex(r => (r as HTMLElement).dataset.open === id);
          try { await layoutsApi.remove(id, armedAlerts > 0) }
          catch (er) {
            /* RF36 (EXEC-TERMINAL-ALERTS A6, every removal of a drawing an alert reads asks first): the layout's drawings
               go with it, so the server names the alerts that read them; the button asks once more with their number */
            if (!(er instanceof LayoutApiError && er.code === 'LAYOUT_ALERTS') || armedAlerts) throw er;
            armedAlerts = Math.max(1, Number(er.details?.alerts) || 1);
            const l = list.find(x => x.layout_id === id);
            say(`The drawings or indicators of “${l?.name ?? 'this layout'}” are used in ${alertWords(armedAlerts)}: deleting the layout deletes ${armedAlerts === 1 ? 'it' : 'them'} too. Click Delete again to delete both.`);
            draw(`[data-del="${id}"]`); return;
          }
          list = list.filter(l => l.layout_id !== id); armed = ''; armedAlerts = 0;
          if (active && active.id === id) { setActive(null); forgetBase(); drawingScope.set(null, true) }
          draw(); say('Layout deleted');
          const rows = box.querySelectorAll<HTMLElement>('.lay-orow'); (rows[Math.min(at, rows.length - 1)] || q).focus();
        } catch (er: any) { if (er instanceof LayoutApiError && er.status === 404) { await fetchList(); draw() } fail(er, 'The layout could not be deleted. Try again in a minute.') }
        return;
      }
      const row = t.closest('[data-open]') as HTMLElement | null;
      if (row) { close(); openLayout(row.dataset.open!) }
    });
    q.focus();
    await fetchList(); draw();
  }

  /* ---- keys: Ctrl/Cmd + S saves; "." opens the list (not while typing or with a dialog open) ---- */
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 's') { e.preventDefault(); if (!document.querySelector('.lay-back')) save(true); return }
    if (e.key !== '.' || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
    const t = e.target as HTMLElement;
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName) || t.isContentEditable || t.closest('[role=dialog],.fl-pop,.cs-pop,.dr-menu')) return;
    if (document.querySelector('.idlg-back:not([hidden]),.lay-back')) return;
    e.preventDefault(); closeMenu(); openDialog();
  });
  paint();
  (window as any).marketLabLayouts = { snapshot:now, grid:gridNow, active:() => active, dirty };    // for the checks (verification/terminal_api/terminal_look)
}
