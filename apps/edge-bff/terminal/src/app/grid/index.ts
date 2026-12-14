/* EXEC-TERMINAL-MULTICHART: the multi-chart Terminal joins the page through app/labHooks.ts. This module is the alias
   '@edge-lab-page' of the lab build only (vite.config.ts; the public build gets src/lab/none.ts), so it is in the lab
   build alone, which edge-bff serves to the admin on the beta. It is not under src/lab: the workers import '@edge-lab'
   (src/lab/index.ts) in Node for the lab formulas, and this page module must not reach them. */
import './grid.css';
import { labHooks } from '../labHooks';
import type { Ctx } from '../context';
import { CELL, cellBoot } from './cell';
import { startGrid } from './coordinator';

const TFL: Record<string, string> = { '5m':'5M', '15m':'15M', '1h':'1H', '4h':'4H', D:'D', W:'W', M:'M' };
let grid: ReturnType<typeof startGrid> | null = null;
let label: HTMLStyleElement | null = null;

labHooks.cell = () => CELL > 0;
/* UD249 2B: the legend's own Session lines switch while several charts are shown (the main page's grid knows; a chart
   frame asks it) */
labHooks.multi = () => { if (!CELL) return (grid?.shownCount() ?? 1) > 1; try { return (window.parent as any).__mcShown?.() > 1 } catch { return true } };
labHooks.boot = () => {
  if (CELL) { cellBoot(); return }
  if (window.parent !== window && new URLSearchParams(location.search).has('cell')) return;   // never a grid inside a chart
  grid = startGrid();
  labHooks.layoutGrid = grid.layout;                         // step 1.5: a saved layout holds the grid (app/layouts.ts)
};
labHooks.life = (ctx: Ctx) => {
  (window as any).__mcChart = { ctx };                      // the grid's bridge to this chart (sync, the toolbar's state)
  if (CELL) {                                               // a chart frame names its ticker and timeframe in its legend
    if (!label) { label = document.createElement('style'); document.head.appendChild(label) }
    label.textContent = `#flowTip::before{content:"${ctx.SYMBOL}  ${TFL[(ctx.M as any).tf || 'D'] || ''}";font-weight:600;color:var(--text);margin-right:10px;white-space:pre}`;
    return;
  }
  grid?.life(ctx);
};
