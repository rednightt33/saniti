/* EXEC-TERMINAL-MULTICHART step 1.6, the page's part (EXEC-SYNC-15DES SY6, the user 2026-12-16: "boleh", "A"; the plan
   values 2026-12-15: "free 4, paid 4", a visitor one chart): what the principal holds of the grid, read from the access
   the session answer carries. The server is the guarantee (apps/edge-bff/app/layouts.py: a grid needs
   terminal.multichart, at most the plan's terminal.charts_max charts and never more than 4; each chart reads its data
   under the same plan); the page only shows what the plan holds: one chart and a locked button without the right, the
   arrangements above the plan's number locked.
   Pure functions (tests/data/multichart.test.ts); the coordinator reads the session and applies them. */
import { ARRANGEMENTS, MAX_CHARTS, count, type Arrangement } from './arrange';

export const MULTICHART = 'terminal.multichart', CHARTS_KEY = 'terminal.charts_max';
export interface GridRights {
  /** the session has been read: before that the page opens as it was left (the charts start loading with the page,
      ERRORS M703) and keeps nothing; the answer then confirms or takes the charts away */
  known: boolean;
  /** terminal.multichart is held */
  on: boolean;
  /** how many charts at once: 1 without the right, else the plan's number, at most MAX_CHARTS */
  max: number;
}
export const PENDING: GridRights = Object.freeze({ known:false, on:true, max:MAX_CHARTS });
const ALL: GridRights = Object.freeze({ known:true, on:true, max:MAX_CHARTS });

/** `access` is the session answer's (shared/edge-session.ts access()). None (a server that sends no access) locks
    nothing, as every other lock of the page (data/live.ts lockRules). `*` holds every right. The number is the server's
    Principal.capped: the plan's limit, at most MAX_CHARTS; no number means MAX_CHARTS. */
export function rightsOf(access: { capabilities: readonly string[]; limits?: Record<string, unknown> } | null | undefined): GridRights {
  if (!access) return ALL;
  if (access.capabilities.includes('*')) return ALL;
  if (!access.capabilities.includes(MULTICHART)) return { known:true, on:false, max:1 };
  const n = access.limits?.[CHARTS_KEY];
  return { known:true, on:true, max:typeof n === 'number' && Number.isFinite(n) ? Math.max(1, Math.min(MAX_CHARTS, Math.floor(n))) : MAX_CHARTS };
}
/** the arrangement shown: the chosen one when the plan holds that many charts, else one chart (the choice itself is
    kept, so a plan that holds more shows it again) */
export const shownArrangement = (a: Arrangement, r: GridRights): Arrangement => count(a) <= r.max ? a : ARRANGEMENTS[0];
/** an arrangement of the picker the plan does not hold: it asks for the box instead of being chosen */
export const lockedArrangement = (a: Arrangement, r: GridRights) => count(a) > r.max;
/** what the box is asked about: the right itself, or more charts than the plan's number */
export const lockOf = (r: GridRights) => r.on ? { id:CHARTS_KEY, name:'More charts at once' } : { id:MULTICHART, name:'Multi-chart' };
