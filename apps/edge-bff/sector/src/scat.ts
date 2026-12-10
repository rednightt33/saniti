/* EXEC-SELECT-HOVER W4 (the user 2026-12-05, UD114 A): the three scatters of the page (Overview "Momentum: horizon vs
   horizon", Rotation "Rotation map" and "stock momentum quadrant") keep a zoom window each (handoff v2 1B) and a free
   crosshair: inside the plot both dashed lines follow the pointer and the chips read the axes there; a dot near the pointer
   shows its own hint (data-tip), the crosshair never snaps to it. Each card draws its svg for the window; this file holds
   what the three share: the window, the ticks of a window, the clip of the plot, the binding. */
import * as M from './model.ts';
import { W } from './words.ts';
import { tipHide } from './ui.ts';
import { atAxis, axHover, isFullWin, scatterView, scatterZoom, stepDecimals, winTicks, type AxLayer, type Plot, type Win } from '../../shared/chart-zoom.ts';

export type { Win };
/** the ticks of one axis: at full view the card's own ticks (as before W4), zoomed a nice step for the window */
export function axisTicks(a0: number, a1: number, n: number, full: boolean, own: () => number[]): { v: number[]; f: (x: number) => string } {
  if (full) return { v: own(), f: x => M.axPct(x) };
  const t = winTicks(a0, a1, n), dp = stepDecimals(t.st);
  return { v: t.out, f: x => (Math.abs(x) < 1e-9 ? '0%' : M.sign(x) + Math.abs(x).toFixed(dp) + '%') };
}
/** a clip path of the plot (its id is new for every drawing) */
export function plotClip(p: Plot): { defs: string; ref: string } {
  const id = `sc${Math.random().toString(36).slice(2, 8)}`;
  return { defs: `<defs><clipPath id="${id}"><rect x="${p.L}" y="${p.T}" width="${p.R - p.L}" height="${p.B - p.T}"/></clipPath></defs>`, ref: `url(#${id})` };
}
/** puts a drawn svg in the box, in place of the last one only (the Reset button stays). The box's "a dot is hovered" mark
    (.hv, which fades the other dots) belonged to the old drawing's dot: it goes with it, or a zoom under the pointer leaves
    every dot faded (beta check of W4, 2026-12-05) */
export function putSvg(box: HTMLElement, svg: string): SVGSVGElement {
  box.classList.remove('hv'); tipHide();         // and its hint: the next move over a dot shows the new one
  box.querySelector(':scope > svg')?.remove();
  box.insertAdjacentHTML('afterbegin', svg);
  return box.querySelector(':scope > svg') as SVGSVGElement;
}
export interface ScatCfg {
  /** the window's id (one per card and per window) and its key (the data and the filters behind the chart) */
  id: string; key: string; F: Win; plot: Plot;
  /** the baseline of the x tick labels (their row; the X chip takes it), B + 14 by default */
  xBase?: number;
  /** draws the svg for the window (with putSvg) and binds its dots; returns the centres of the dots it drew */
  draw(z: Win, full: boolean): [number, number][];
  /** how a value at the pointer reads on each axis (the hover chips) */
  fx(v: number): string; fy(v: number): string;
}
/** draws a scatter for its stored window and binds the crosshair and the zoom (handoff v2 1A + 1B) */
export function scatter(box: HTMLElement, cfg: ScatCfg): Win {
  const { F, plot: p } = cfg, z = scatterView(cfg.id, cfg.key, F);
  let ax: AxLayer | null = null, dots: [number, number][] = [];
  // `full`: the default view exactly (UD188: an axis stretched past the data is not it: the window's ticks, Reset's room)
  const paint = () => { dots = cfg.draw(z, atAxis(z as never, F as never, 'x') && atAxis(z as never, F as never, 'y')); const sv = box.querySelector(':scope > svg') as SVGSVGElement | null; ax = sv ? axHover(sv, [p.L, p.R]) : null };
  paint();
  scatterZoom(box, {
    z, F, plot: () => p, svg: () => box.querySelector(':scope > svg') as SVGSVGElement | null, paint, reset: W.zoom.reset,
    hover: (mx, my) => {
      const vx = z.x0 + ((mx - p.L) / (p.R - p.L)) * (z.x1 - z.x0), vy = z.y0 + ((p.B - my) / (p.B - p.T)) * (z.y1 - z.y0);
      ax?.show({ lines: [[mx, p.T, mx, p.B], [p.L, my, p.R, my]], chips: [{ ax: 'yl', x: p.L - 6, y: my + 3.5, a: 'end', t: cfg.fy(vy) }, { ax: 'x', x: mx, y: cfg.xBase ?? p.B + 14, a: 'middle', t: cfg.fx(vx) }] });
      return dots.some(([x, y]) => (x - mx) ** 2 + (y - my) ** 2 < 196);      // within 14 px: the dot's own hint shows
    },
    leave: () => ax?.hide(),
  });
  return z;
}
export { isFullWin };
