/* EXEC-TERMINAL-MULTICHART: a page opened as chart 2, 3 or 4 of a multi-chart Terminal (/terminal-app/...?cell=<k>&s=<ticker>
   &tf=<timeframe>, a frame of the main page): its own settings under `mc.<k>.` (app/context.ts setStoreSpace), only its
   chart shown (html.ml-cell, grid.css), placed by the main page through the CSS variables of #mc-size. Its ticker is the
   frame address's `s` (app/tab.ts), so choosing another ticker in it changes that chart only.
   UD424 B (the user 2026-12-17): in a workspace tab its settings are the tab's own, under `mc.<tab>.<k>.` (syncState.ts
   cellSpace, seedPlan); the Terminal opened alone keeps `mc.<k>.`. */
import { setStoreSpace, store } from '../context';
import { edge } from '../../../../shared/edge-session';
import { WS_KEY, copyPairs, openTabs } from '../../../../shared/workspace-open';
import { GRID_BASE_KEY, applyState } from '../layouts';
import { layoutCell } from './layoutGrid';
import { isTimeframe } from '../../data/timeframe';
import { MAX_CHARTS } from './arrange';
import { CELL_SPACE, cellSpace, droppedTabs, fromOf, handOverGrid, seedPlan, tabOf, tabSpace } from './syncState';

/* read at import: the lab formulas' tests import src/lab/index.ts in Node, which has no page (no location, no window) */
const P = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
/** 1..3 for chart 2..4, 0 outside a chart frame */
export const CELL = (() => { if (typeof window === 'undefined') return 0; const k = +(P.get('cell') || 0); return Number.isInteger(k) && k >= 1 && k <= 3 && window.parent !== window ? k : 0 })();
export { CELL_SPACE, cellSpace };
/** the workspace tab the Terminal this chart frame belongs to is open in: the frame of the Terminal's own page (the main
    page's `window.frameElement`, the shell's frame with its `data-tab`, as coordinator.ts reads it), or null (the Terminal
    alone, or no chart frame) */
export function cellTab(): string | null {
  if (typeof window === 'undefined') return null;
  try { return window.parent !== window ? tabOf(window.parent.frameElement) : null } catch { return null }
}
/** UD439 B: the tab that workspace tab `tab` was duplicated from (the main page's frame `data-from`), or null */
export function cellFrom(tab: string | null): string | null {
  if (typeof window === 'undefined' || !tab) return null;
  try { return window.parent !== window ? fromOf(window.parent.frameElement, tab) : null } catch { return null }
}
/** UD424 B: the first read of chart `k`'s space in workspace tab `tab` starts it from the shared `mc.<k>.` (syncState.ts
    seedPlan), or (UD439 B) from the space of the tab it was duplicated from (`from`); later reads, and the Terminal alone,
    change nothing. Idempotent: the main page calls it before it reads a chart's space, the chart frame again when it
    starts.
    The check of 2026-12-23: with a saved multi-chart layout open, a new tab's chart starts from that layout's own settings,
    not the shared ones (another layout's, or none: chart 2 opened on 1H, and the open layout was saved with it). */
export function seedCell(tab: string | null, k: number, from: string | null = null) {
  if (!tab) return;
  try {
    const cellKeys = Object.keys(localStorage), plan = seedPlan(cellKeys, cellKey => localStorage.getItem(cellKey), tab, k, from);
    for (const [cellKey, value] of plan) localStorage.setItem(cellKey, value);
    const saved = plan.length && !from ? layoutCell(localStorage.getItem(GRID_BASE_KEY), k) : null, own = cellSpace(k, tab);
    if (saved) applyState(saved, (key, v) => localStorage.setItem(own + key, v), key => localStorage.removeItem(own + key));
  } catch { /* storage off or full: the chart starts on its defaults, as a new chart does */ }
}
/** UD444 C: the workspace tabs open now in any EDGE window of this browser (the shell's lists in its saved value,
    shared/workspace-open.ts); none for the Terminal opened alone or with storage off (then the TABS_KEPT written last are
    kept, as before) */
export function openNow(): Set<string> {
  try { return openTabs(localStorage.getItem(WS_KEY), Date.now()) } catch { return new Set() }
}
/** every chart space of the workspace tabs ml.grid let go (syncState.ts droppedTabs) */
export function dropTabSpaces(tabs: readonly string[]) {
  if (!tabs.length) return;
  try { for (const cellKey of Object.keys(localStorage)) if (tabs.some(t => cellKey.startsWith(tabSpace(t)))) localStorage.removeItem(cellKey) } catch { /* storage off */ }
}
/** UD439 B (the user 2026-12-18, "B"): the first page of a duplicated workspace tab (`tab`, copied from `from`) takes its
    source's own settings at once, before anything is read: the spaces of charts 2-4 (seedCell from the source's), then the
    source's arrangement as the copy's own entry of ml.grid (`gridKey`, syncState.ts handOverGrid), so the copy shows what
    the source showed and a later change in either tab stays that tab's. All at once, not chart by chart when first shown: a
    chart the copy shows later starts from what the source held now. Charts first: the grid's write may let the oldest tab
    go, the source among them, with its spaces (dropTabSpaces, as every write of ml.grid). Once: the marks and the copy's
    own entry stop a second copy; the shell forgets `from` once the copy's page has loaded.
    UD446 B (the user 2026-12-18): also run for another tab's copies, at the moment of Duplicate (takeCopies), so a copy
    that does not open at once holds what its source showed then. False when there is no copy to take. */
export function handOver(tab: string | null, from: string | null, gridKey: string): boolean {
  if (!tab || !from || tab === from) return false;
  for (let k = 1; k < MAX_CHARTS; k++) seedCell(tab, k, from);
  const was = store.get(gridKey), now = handOverGrid(was, tab, from, Date.now(), openNow());
  if (now !== null) { store.set(gridKey, now); dropTabSpaces(droppedTabs(was, now)) }
  return true;
}
/** UD446 B (the user 2026-12-18, "B, karena itulah arti duplikat yang biasa"): the copies the shell hands this page ("copy:source
    ...", shared/workspace-open.ts copyPairs: duplicated tabs that have not opened yet) take their sources' settings now,
    each as handOver; false when the text names none */
export function takeCopies(text: unknown, gridKey: string): boolean {
  let took = false;
  for (const [copy, from] of copyPairs(text)) took = handOver(copy, from, gridKey) || took;
  return took;
}
/** UD446 B: the copies offered to this page as it starts (its frame's `data-copies`, set by the shell for the copies still
    waiting when no loaded page took them at the Duplicate) take their sources' settings now, before the page reads or
    changes anything; the offer is removed to tell the shell they were taken (it reads that at the frame's load). False
    when nothing was offered. */
export function takeOffered(frameEl: { hasAttribute(n: string): boolean; getAttribute(n: string): string | null; removeAttribute(n: string): void } | null | undefined, gridKey: string): boolean {
  if (!frameEl?.hasAttribute('data-copies')) return false;
  takeCopies(frameEl.getAttribute('data-copies'), gridKey);
  frameEl.removeAttribute('data-copies');
  return true;
}

/* settings this chart starts on that nobody chose: the grid's own value for a new chart (its timeframe, the address's
   `tf`). EXEC-SYNC-15DES SY6: when the plan does not hold such a value the chart takes what the plan holds without asking
   for EDGE's box; the box is for what the user asks for. Told once: the next build of the page is the user's own. */
const OWN = new Set<string>();
export const ownDefault = (key: string) => OWN.delete(key);

export function cellBoot() {
  const tab = cellTab();
  seedCell(tab, CELL, cellFrom(tab));
  setStoreSpace(cellSpace(CELL, tab));
  /* ERRORS M703 (item B): the session chart 1's page reads (or is reading) is this chart's too, so it is not read again;
     the shared module runs its identity checks on it and reads its own when there is none to take (a visitor) */
  const opener = (() => { try { return (window.parent as any).__mcEdge || null } catch { return null } })();
  if (opener) edge.adopt(async () => { const s = await opener.session(); return s && !s.guest ? { raw:s.raw, version:opener.version } : null });
  document.documentElement.classList.add('ml-cell');
  /* EXEC-REFINE-17DEC RF19: `ts=1` says the address's timeframe is the one Sync Interval holds every chart to, so it wins
     over the chart's stored one (coordinator.ts frameSrc); else the stored one wins, the address's is a new chart's */
  const tf = P.get('tf');
  if (tf && isTimeframe(tf) && (P.get('ts') === '1' ? store.get('ml.tf') !== tf : !store.get('ml.tf'))) { store.set('ml.tf', tf); OWN.add('ml.tf') }
  if (!document.getElementById('mc-size')) { const st = document.createElement('style'); st.id = 'mc-size'; document.head.appendChild(st) }
}
