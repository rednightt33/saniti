/* EXEC-TERMINAL-MULTICHART (the user 2026-12-14: "go fase 0 dan 1 ... goal for now adalah BETA dulu"): where lab code
   (src/lab/index.ts, which only the lab build carries: edge-bff serves it to the admin on the beta) joins the page:
   `boot` once, before the page reads a stored setting; `life` after every build of the page (a timeframe switch builds
   it again); `cell` says the page is one chart of a multi-chart Terminal (a frame of the main page); `layoutGrid` is the
   grid's part of a saved layout (step 1.5: app/layouts.ts saves and opens it with chart 1's settings). The public build
   sets none of them, so it behaves as before. */
import type { Ctx } from './context';
import type { LayoutGrid } from '../data/layoutsApi';

export interface LayoutGridHook {
  /** what a layout holds of the grid now: null with one chart */
  get(): LayoutGrid | null;
  /** before the reload that opens a layout: its grid becomes the page's (null: one chart) */
  apply(grid: LayoutGrid | null): void;
  /** every chart of the grid is built, so its settings are as it wrote them */
  ready(): boolean;
  /** `fn` hears every change of what get() returns; byUser: within a moment of the user's pointer or key in any chart.
      One listener: a build of the page sets it and takes it away when it ends (null) */
  watch(fn: ((byUser: boolean) => void) | null): void;
}
/* `algo` (FUTURE_PLAN EDGE-ALGO-FLOW, app/algo/index.ts): the EDGE algo of the Flow Timeline, after the Flow Timeline is
   built; while it is set the page asks /bundle for the ticker's EDGE algo parts (data/live.ts) */
export const labHooks: { boot?: () => void; life?: (ctx: Ctx) => void; cell?: () => boolean; layoutGrid?: LayoutGridHook;
  algo?: (ctx: Ctx) => void } = {};
/** the page is chart 2, 3 or 4 of a multi-chart Terminal (lab build only) */
export const inCell = () => !!labHooks.cell?.();
