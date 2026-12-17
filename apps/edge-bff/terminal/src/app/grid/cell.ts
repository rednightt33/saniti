/* EXEC-TERMINAL-MULTICHART: a page opened as chart 2, 3 or 4 of a multi-chart Terminal (/terminal-app/...?cell=<k>&s=<ticker>
   &tf=<timeframe>, a frame of the main page): its own settings under `mc.<k>.` (app/context.ts setStoreSpace), only its
   chart shown (html.ml-cell, grid.css), placed by the main page through the CSS variables of #mc-size. Its ticker is the
   frame address's `s` (app/tab.ts), so choosing another ticker in it reloads that chart only.
   UD424 B (the user 2026-12-17): in a workspace tab its settings are the tab's own, under `mc.<tab>.<k>.` (syncState.ts
   cellSpace, seedPlan); the Terminal opened alone keeps `mc.<k>.`. */
import { setStoreSpace, store } from '../context';
import { edge } from '../../../../shared/edge-session';
import { TF_LIST } from './interval';
import { CELL_SPACE, cellSpace, seedPlan, tabOf, tabSpace } from './syncState';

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
/** UD424 B: the first read of chart `k`'s space in workspace tab `tab` starts it from the shared `mc.<k>.` (syncState.ts
    seedPlan); later reads, and the Terminal alone, change nothing. Idempotent: the main page calls it before it reads a
    chart's space, the chart frame again when it starts. */
export function seedCell(tab: string | null, k: number) {
  if (!tab) return;
  try {
    const cellKeys = Object.keys(localStorage);
    for (const [cellKey, value] of seedPlan(cellKeys, cellKey => localStorage.getItem(cellKey), tab, k)) localStorage.setItem(cellKey, value);
  } catch { /* storage off or full: the chart starts on its defaults, as a new chart does */ }
}
/** every chart space of the workspace tabs ml.grid let go (syncState.ts droppedTabs) */
export function dropTabSpaces(tabs: readonly string[]) {
  if (!tabs.length) return;
  try { for (const cellKey of Object.keys(localStorage)) if (tabs.some(t => cellKey.startsWith(tabSpace(t)))) localStorage.removeItem(cellKey) } catch { /* storage off */ }
}

/* settings this chart starts on that nobody chose: the grid's own value for a new chart (its timeframe, the address's
   `tf`). EXEC-SYNC-15DES SY6: when the plan does not hold such a value the chart takes what the plan holds without asking
   for EDGE's box; the box is for what the user asks for. Told once: the next build of the page is the user's own. */
const OWN = new Set<string>();
export const ownDefault = (key: string) => OWN.delete(key);

export function cellBoot() {
  const tab = cellTab();
  seedCell(tab, CELL);
  setStoreSpace(cellSpace(CELL, tab));
  /* ERRORS M703 (item B): the session chart 1's page reads (or is reading) is this chart's too, so it is not read again;
     the shared module runs its identity checks on it and reads its own when there is none to take (a visitor) */
  const opener = (() => { try { return (window.parent as any).__mcEdge || null } catch { return null } })();
  if (opener) edge.adopt(async () => { const s = await opener.session(); return s && !s.guest ? { raw:s.raw, version:opener.version } : null });
  document.documentElement.classList.add('ml-cell');
  /* EXEC-REFINE-17DEC RF19: `ts=1` says the address's timeframe is the one Sync Interval holds every chart to, so it wins
     over the chart's stored one (coordinator.ts frameSrc); else the stored one wins, the address's is a new chart's */
  const tf = P.get('tf');
  if (tf && TF_LIST.includes(tf) && (P.get('ts') === '1' ? store.get('ml.tf') !== tf : !store.get('ml.tf'))) { store.set('ml.tf', tf); OWN.add('ml.tf') }
  if (!document.getElementById('mc-size')) { const st = document.createElement('style'); st.id = 'mc-size'; document.head.appendChild(st) }
}
