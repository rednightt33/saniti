/* EXEC-TERMINAL-MULTICHART: the multi-chart Terminal joins the page through app/gridHooks.ts. In every build since
   EXEC-SYNC-15DES SY6 (the user 2026-12-16: "boleh"): who sees several charts is the plan's right (rights.ts:
   terminal.multichart and terminal.charts_max, which the server enforces), not the build. It is not under src/lab: the
   workers import '@edge-lab' (src/lab/index.ts) in Node for the lab formulas, and this page module must not reach them. */
import { pickTicker } from '../pick';
import './grid.css';
import { gridHooks } from '../gridHooks';
import type { Ctx } from '../context';
import { cssText, labelOf } from '../context';
import { tfText } from '../../data/timeframe';
import { CELL, cellBoot, ownDefault } from './cell';
import { startGrid } from './coordinator';

let grid: ReturnType<typeof startGrid> | null = null;
let label: HTMLStyleElement | null = null;

gridHooks.cell = () => CELL > 0;
gridHooks.ownDefault = ownDefault;
/* UD249 2B: the legend's own Session lines switch while several charts are shown (the main page's grid knows; a chart
   frame asks it) */
gridHooks.boot = () => {
  if (CELL) { cellBoot(); return }
  if (window.parent !== window && new URLSearchParams(location.search).has('cell')) return;   // never a grid inside a chart
  grid = startGrid();
  gridHooks.layoutGrid = grid.layout;                         // step 1.5: a saved layout holds the grid (app/layouts.ts)
};
gridHooks.life = (ctx: Ctx) => {
  // the grid's bridge to this chart (sync, the toolbar's state; `pick`: another ticker, in place)
  (window as any).__mcChart = { ctx, pick:(t: string) => pickTicker(t, ctx.SYMBOL) };
  if (CELL) {                                               // a chart frame names its ticker and timeframe in its legend
    if (!label) { label = document.createElement('style'); document.head.appendChild(label) }
    label.textContent = `#flowTip::before{content:"${cssText(labelOf(ctx.SYMBOL))}  ${tfText((ctx.M as any).tf || 'D')}";font-weight:600;color:var(--text);margin-right:10px;white-space:pre}`;
    return;
  }
  grid?.life(ctx);
};
