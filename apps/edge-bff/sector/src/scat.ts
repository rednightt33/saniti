/* EXEC-SELECT-HOVER W4 (the user 2026-12-05, UD114 A): the three scatters of the page (Overview "Momentum: horizon vs
   horizon", Rotation "Rotation map" and "stock momentum quadrant") keep a zoom window each (handoff v2 1B) and a free
   crosshair: inside the plot both dashed lines follow the pointer and the chips read the axes there; a dot near the pointer
   shows its own hint (data-tip), the crosshair never snaps to it. Each card draws its svg for the window; this file holds
   what the three share: the window, the ticks of a window, the clip of the plot, the binding. */
import { keepFocus } from './morph.ts';
import * as M from './model.ts';
import { W } from './words.ts';
import { tipHide } from './ui.ts';
import { atAxis, axHover, isFullWin, scatterView, scatterZoom, stepDecimals, viewMoving, winTicks, EASE_MS, type AxLayer, type Plot, type Win } from '../../shared/chart-zoom.ts';
import { onCanvas, smoothDraw, smoothRepaint, type Ink } from '../../shared/smooth-scatter.ts';
export type { Ink };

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
  /* SMOOTH-SCATTER-PERF (the user 2026-12-14: "Saya cek kayaknya belum works deh"): the overlay holds only the dots' invisible
     targets and the hover layer (the picture is the canvas); while the view glides or is dragged it stays as it is, and the
     chart draws it once more when the view settles (scatter: 'glideend', 'dragend'). Made new every frame, it cost a slower
     machine 33-67 ms frames */
  const cur = box.querySelector(':scope > svg') as SVGSVGElement | null;
  /* only where the picture is a canvas: a date chart's svg is its picture and is drawn every frame (M704: the Pair ratio and
     Breadth vs price charts did not follow a zoom when it was kept) */
  if (cur && onCanvas(box) && viewMoving(box)) { (box as any).__svgLate = true; return cur }
  (box as any).__svgLate = false;
  box.classList.remove('hv'); delete box.dataset.hot; tipHide();         // and its hint: the next move over a dot shows the new one
  // SECTOR-QA-20261214 (J-05): a dot or tile focused by the keyboard stays focused in the new picture (morph.ts keepFocus)
  return keepFocus(box, () => {
    box.querySelector(':scope > svg')?.remove();
    box.insertAdjacentHTML('afterbegin', svg);
    return box.querySelector(':scope > svg') as SVGSVGElement;
  });
}
export interface ScatCfg {
  /** the window's id (one per card and per window) and its key (the data and the filters behind the chart) */
  id: string; key: string; F: Win; plot: Plot;
  /** the baseline of the x tick labels (their row; the X chip takes it), B + 14 by default */
  xBase?: number;
  /** EXEC-SMOOTH-SCATTER (opsi B, go 2026-12-14): for the window, puts the svg (putSvg) with only what a pointer, a keyboard
      or a screen reader reaches (each dot a transparent target with its role, name and hint) and returns the picture the
      canvas draws (`ink`, shared/smooth-scatter.ts) and the centres of the dots it drew */
  draw(z: Win, full: boolean): { dots: [number, number][]; ink(k: Ink): void };
  /** how a value at the pointer reads on each axis (the hover chips) */
  fx(v: number): string; fy(v: number): string;
  /** the selected point's values (CHART_INTERACTIONS.md C6a opsi 2, the standard since the user 2026-12-13 "1A"): filled in
      ink, a dashed line from each axis stopping at it, its values held as chips while the pointer is away. `r`: the point's
      own radius (the ink dot takes its size, as the Leaderboard's Net foreign vs price: EXEC-TERMINAL-REFINE R14, the user
      2026-12-15 "harus sama seperti ... Net foreign vs price"; the card draws no larger dot, halo or ring under it); `at`: its
      place in the svg's px where the card draws it off the plain map of the window (a dot clamped to the edge, a band less
      than the plot) */
  sel?(): { x: number; y: number; r?: number; at?: [number, number] } | null;
}
/** the dot a card's target names while the pointer is on it (`data-n` of its target): the canvas reads it to fade the others
    (box.dataset.hot) */
export function hotWire(box: HTMLElement, sel: string, key = 'n') {
  box.querySelectorAll<SVGGElement>(':scope > svg ' + sel).forEach(g => {
    g.addEventListener('mouseenter', () => { box.dataset.hot = g.dataset[key] || ''; smoothRepaint(box) });
    g.addEventListener('mouseleave', () => { delete box.dataset.hot; smoothRepaint(box) });
  });
}
/** draws a scatter for its stored window and binds the crosshair and the zoom (handoff v2 1A + 1B); the picture on a canvas
    (opsi B: the grid moves with the dots, the numbers fade, the dots grow, a zoom glides 350 ms) */
export function scatter(box: HTMLElement, cfg: ScatCfg): Win {
  const { F, plot: p } = cfg, z = scatterView(cfg.id, cfg.key, F);
  let ax: AxLayer | null = null, axSv: SVGSVGElement | null = null, dots: [number, number][] = [];
  const at = (v: { x: number; y: number }) => [p.L + ((v.x - z.x0) / (z.x1 - z.x0)) * (p.R - p.L), p.T + (1 - (v.y - z.y0) / (z.y1 - z.y0)) * (p.B - p.T)];
  const inPlot = (X: number, Y: number) => X >= p.L - 0.5 && X <= p.R + 0.5 && Y >= p.T - 0.5 && Y <= p.B + 0.5;
  /* opsi 2: the selected point in ink on the canvas; its guides and chips in the hover layer while the pointer is away (the
     pointer's crosshair takes their place while it is in the plot) */
  const drawSel = () => {
    ax?.hide();
    const v = cfg.sel?.(); if (!v) return;
    const [X, Y] = v.at ?? at(v); if (!inPlot(X, Y)) return;
    ax?.show({ lines: [[p.L, Y, X, Y], [X, Y, X, p.B]], chips: [{ ax: 'yl', x: p.L - 6, y: Y + 3.5, a: 'end', t: cfg.fy(v.y) }, { ax: 'x', x: X, y: cfg.xBase ?? p.B + 14, a: 'middle', t: cfg.fx(v.x) }] });
  };
  // `full`: the default view exactly (UD188: an axis stretched past the data is not it: the window's ticks, Reset's room)
  const paint = () => {
    const r = cfg.draw(z, atAxis(z as never, F as never, 'x') && atAxis(z as never, F as never, 'y')); dots = r.dots;
    const sv = box.querySelector(':scope > svg') as SVGSVGElement | null;
    if (sv) smoothDraw(box, sv, +(sv.getAttribute('width') || box.clientWidth), +(sv.getAttribute('height') || box.clientHeight), p, z, F, k => {
      r.ink(k);
      const v = cfg.sel?.(); if (!v) return; const [X, Y] = v.at ?? at(v);
      if (inPlot(X, Y)) k.dot(X, Y, Math.max(4.5, k.r(v.r ?? 5)), { fill: 'var(--text)', stroke: 'var(--surface)', sw: 1.5, tag: 'selo' });
    });
    // a new overlay gets its hover layer; one kept while the view moves keeps its own (putSvg)
    if (sv !== axSv) { ax = sv ? axHover(sv, [p.L, p.R]) : null; axSv = sv }
    drawSel();
  };
  paint();
  // the view settled: the overlay kept while it moved is drawn for the window it shows now (once)
  const settle = () => { if ((box as any).__svgLate && box.isConnected) paint() };
  const bx = box as HTMLElement & { __settle?: () => void };
  if (!bx.__settle) { box.addEventListener('glideend', () => bx.__settle?.()); box.addEventListener('dragend', () => bx.__settle?.()) }
  bx.__settle = settle;
  scatterZoom(box, {
    z, F, plot: () => p, svg: () => box.querySelector(':scope > svg') as SVGSVGElement | null, paint, reset: W.zoom.reset, ease: EASE_MS,
    hover: (mx, my) => {
      const vx = z.x0 + ((mx - p.L) / (p.R - p.L)) * (z.x1 - z.x0), vy = z.y0 + ((p.B - my) / (p.B - p.T)) * (z.y1 - z.y0);
      ax?.show({ lines: [[mx, p.T, mx, p.B], [p.L, my, p.R, my]], chips: [{ ax: 'yl', x: p.L - 6, y: my + 3.5, a: 'end', t: cfg.fy(vy) }, { ax: 'x', x: mx, y: cfg.xBase ?? p.B + 14, a: 'middle', t: cfg.fx(vx) }] });
      return dots.some(([x, y]) => (x - mx) ** 2 + (y - my) ** 2 < 196);      // within 14 px: the dot's own hint shows
    },
    leave: () => { ax?.hide(); drawSel() },
  });
  return z;
}
export { isFullWin };
