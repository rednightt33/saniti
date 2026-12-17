/* EXEC-TERMINAL-MULTICHART: a page opened as chart 2, 3 or 4 of a multi-chart Terminal (/terminal-app/...?cell=<k>&s=<ticker>
   &tf=<timeframe>, a frame of the main page): its own settings under `mc.<k>.` (app/context.ts setStoreSpace), only its
   chart shown (html.ml-cell, grid.css), placed by the main page through the CSS variables of #mc-size. Its ticker is the
   frame address's `s` (app/tab.ts), so choosing another ticker in it reloads that chart only. */
import { setStoreSpace, store } from '../context';
import { edge } from '../../../../shared/edge-session';
import { TF_LIST } from './interval';

/* read at import: the lab formulas' tests import src/lab/index.ts in Node, which has no page (no location, no window) */
const P = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
/** 1..3 for chart 2..4, 0 outside a chart frame */
export const CELL = (() => { if (typeof window === 'undefined') return 0; const k = +(P.get('cell') || 0); return Number.isInteger(k) && k >= 1 && k <= 3 && window.parent !== window ? k : 0 })();
export const CELL_SPACE = 'mc.';
export const cellSpace = (k: number) => `${CELL_SPACE}${k}.`;

/* settings this chart starts on that nobody chose: the grid's own value for a new chart (its timeframe, the address's
   `tf`). EXEC-SYNC-15DES SY6: when the plan does not hold such a value the chart takes what the plan holds without asking
   for EDGE's box; the box is for what the user asks for. Told once: the next build of the page is the user's own. */
const OWN = new Set<string>();
export const ownDefault = (key: string) => OWN.delete(key);

export function cellBoot() {
  setStoreSpace(cellSpace(CELL));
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
