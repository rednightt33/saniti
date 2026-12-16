/* FUTURE_PLAN EDGE-ALGO-FLOW: where the EDGE algo of the Flow Timeline (app/algo/, the alias '@edge-lab-algo' of the lab
   build only; the public build gets src/lab/none.ts) joins the page: `algo` runs after the Flow Timeline is built, and
   while it is set the page asks /bundle for the ticker's EDGE algo parts (data/live.ts). The public build sets nothing, so
   it behaves as before. A module of its own, as app/gridHooks.ts is for the multi-chart Terminal (which since
   EXEC-SYNC-15DES SY6 joins every build). */
import type { Ctx } from './context';

export const algoHooks: { algo?: (ctx: Ctx) => void } = {};
