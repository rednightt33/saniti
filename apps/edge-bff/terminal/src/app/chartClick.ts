/* EXEC-REFINE-23DEC D28, D29 (the user 2026-12-24): one click on the price chart's panes, for every part that answers one (a
   broker's line, a candle's distance label). A click is a press and a release at one place: a drag of the chart is none, nor a
   press a drawing took (its layer keeps the event, app/drawings.ts) or one that places a point of an armed tool. The parts are
   asked in their order (`first` before the others) and the first that answers takes the click; what it gives back undoes it, so
   the first half of a double click (it maximises a pane) leaves nothing. */
import type { Ctx } from './context';
import { drawToolArmed } from './smoothNav';

/** a click in pane `pane`: px from the pane's plot, `add` with Ctrl or Cmd */
export interface ChartClick { x: number; y: number; pane: number; add: boolean }
export type ClickPart = (c: ChartClick) => (() => void) | null;
const STILL_PX = 4;

export function chartClicks(ctx: Ctx): (part: ClickPart, first?: boolean) => void {
  const el = ctx.container, parts: ClickPart[] = [];
  let at: { x: number; y: number } | null = null, undo: (() => void) | null = null;
  el.addEventListener('pointerdown', e => { at = e.button === 0 && !drawToolArmed() ? { x:e.clientX, y:e.clientY } : null });
  el.addEventListener('click', e => {
    const p = at; at = null;
    if (e.detail > 1) { undo?.(); undo = null; return }
    undo = null;
    if (!p || Math.hypot(e.clientX - p.x, e.clientY - p.y) > STILL_PX || (e.target as Element).closest('button,a,input,select')) return;
    const x = e.clientX - el.getBoundingClientRect().left - ctx.chart.priceScale('left').width();
    if (x < 0 || x > ctx.chart.timeScale().width()) return;
    const rects = ctx.chart.panes().map(n => n.getHTMLElement()?.getBoundingClientRect()), pane = rects.findIndex(r => !!r && e.clientY >= r.top && e.clientY <= r.bottom);
    if (pane < 0) return;
    for (const part of parts) { undo = part({ x, y:e.clientY - rects[pane]!.top, pane, add:e.ctrlKey || e.metaKey }); if (undo) return }
  });
  return (part, first) => { if (first) parts.unshift(part); else parts.push(part) };
}
