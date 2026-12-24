/* EXEC-REFINE-17DEC RF36 (ERRORS M990; the user 2026-12-19, UD500: "A Gambar per layout") and EXEC-REFINE-23DEC D27: the layout a
   page's drawings and its kept view belong to. The page learns it once, from the first part that asks: the open layout's mark
   (app/layouts.ts), while the plan holds layouts; a chart frame of a multi-chart Terminal takes its main page's, so the charts
   of one layout share a ticker's drawings. Save layout, Make a copy or the open layout deleted change it in place
   (drawingScope.onChange); opening a layout reloads the page. */
import type { Ctx } from './context';
import { drawingScope } from '../data/drawingsApi';
import { CELL } from './grid/cell';
import { openLayoutId } from './layouts';

export function learnScope(ctx: Ctx): void {
  const held = ctx.M.mode === 'live' && !ctx.M.locks?.guest && !ctx.M.locks?.feature('terminal.layouts');
  drawingScope.readFrom(() => !held ? null : CELL ? (() => { try { return (window.parent as any).__mlDrawingLayout?.() ?? null } catch { return null } })()
    : openLayoutId());
}
