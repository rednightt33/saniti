/* EXEC-TERMINAL-MULTICHART (the user 2026-12-14: "go fase 0 dan 1 ... goal for now adalah BETA dulu"): where lab code
   (src/lab/index.ts, which only the lab build carries: edge-bff serves it to the admin on the beta) joins the page:
   `boot` once, before the page reads a stored setting; `life` after every build of the page (a timeframe switch builds
   it again); `cell` says the page is one chart of a multi-chart Terminal (a frame of the main page). The public build
   sets none of them, so it behaves as before. */
import type { Ctx } from './context';

export const labHooks: { boot?: () => void; life?: (ctx: Ctx) => void; cell?: () => boolean } = {};
/** the page is chart 2, 3 or 4 of a multi-chart Terminal (lab build only) */
export const inCell = () => !!labHooks.cell?.();
