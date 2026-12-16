/* FUTURE_PLAN EDGE-ALGO-FLOW: the EDGE algo of the Flow Timeline joins the page through app/algoHooks.ts. This module is the
   alias '@edge-lab-algo' of the lab build only (vite.config.ts; the public build gets src/lab/none.ts), so it is in the lab
   build alone, which edge-bff serves to the admin on the beta (UD275: the user's draft; the marks stay lab until the large
   test). Setting algoHooks.algo also makes the page ask /bundle for the ticker's EDGE algo parts (data/live.ts). */
import './algo.css';
import { algoHooks } from '../algoHooks';
import type { Ctx } from '../context';
import { initEdgeAlgo } from './edgeAlgo';

algoHooks.algo = (ctx: Ctx) => { initEdgeAlgo(ctx) };
