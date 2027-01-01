/* EXEC-TERMINAL-MULTICHART: where the multi-chart Terminal (app/grid/) joins the page: `boot` once, before the page
   reads a stored setting; `life` after every build of the page (a timeframe switch builds it again); `cell` says the
   page is one chart of a multi-chart Terminal (a frame of the main page); `layoutGrid` is the grid's part of a saved
   layout (step 1.5: app/layouts.ts saves and opens it with chart 1's settings). In every build since EXEC-SYNC-15DES SY6
   (the user 2026-12-16): who sees several charts is the plan's right (app/grid/rights.ts), not the build. A module of
   its own so the pages' modules (app/layouts.ts, data/live.ts) do not import the grid. */
import type { Ctx } from './context';
import type { LayoutGrid } from '../data/layoutsApi';

export interface LayoutGridHook {
  /** what a layout holds of the grid now: null with one chart */
  get(): LayoutGrid | null;
  /** before the reload that opens a layout: its grid becomes the page's (null: one chart) */
  apply(grid: LayoutGrid | null): void;
  /** every chart of the grid is built, so its settings are as it wrote them */
  ready(): boolean;
  /** the principal holds the grid as the page shows it (terminal.multichart, and no more charts than the plan's number):
      only then is the grid sent with a save; otherwise the save names no grid and the stored one stays as it is */
  held(): boolean;
  /** an alert's chart (EXEC-REFINE-23DEC D17): chart k is chosen and takes the timeframe. `start`: before the reload that opens its layout;
      `show`: on the page as it is, its alerts read again when nothing else is built */
  start(k: number, tf: string | null): void;
  show(k: number, tf: string | null): void;
  /** `fn` hears every change of what get() returns; byUser: within a moment of the user's pointer or key in any chart.
      One listener: a build of the page sets it and takes it away when it ends (null) */
  watch(fn: ((byUser: boolean) => void) | null): void;
}
export const gridHooks: { boot?: () => void; life?: (ctx: Ctx) => void;
  /** the chart in front of several, the page's own or a frame's; `onFront` hears each change of it (another chart chosen, or one of them built again) */
  front?: () => Ctx | null; onFront?: () => void;
  /** every chart of the page that is built, the one in front too; `onCharts` hears that one of them was built, built again or taken away */
  all?: () => Ctx[]; onCharts?: () => void;
  cell?: () => boolean; layoutGrid?: LayoutGridHook;
  /** this build of the page runs on the grid's own value of the setting (a new chart's timeframe), which nobody chose;
      answered once, for the first build after it was set */
  ownDefault?: (key: string) => boolean } = {};
/** the page is chart 2, 3 or 4 of a multi-chart Terminal */
export const inCell = () => !!gridHooks.cell?.();
