/* EXEC-SELECT-HOVER W4 (the user 2026-12-05, UD114 A): the three scatters of the page (Overview "Momentum: horizon vs
   horizon", Rotation "Rotation map" and "stock momentum quadrant") keep a zoom window each (handoff v2 1B) and a free
   crosshair: inside the plot both dashed lines follow the pointer and the chips read the axes there; a dot near the pointer
   shows its own hint (data-tip), the crosshair never snaps to it. Each card draws its svg for the window; this file holds
   what the three share: the window, the ticks of a window, the clip of the plot, the binding, and which dot the pointer is
   on (dotAt, the expand windows' too: xv.ts). */
import { keepFocus } from './morph.ts';
import * as M from './model.ts';
import { TOUCH, W } from './words.ts';
import { tipHide, tipRead, tipShow } from './ui.ts';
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
/** a dot as it is drawn: its middle in the svg's px and its radius */
export interface Dot { x: number; y: number; r: number }
/** the dot a pointer at (mx, my) is on, the one rule of every scatter of the page for its hint, its click and its cursor
    (ERRORS M1462: a card took the topmost of its dots' transparent circles, a window let a later dot replace a nearer one, so
    one seen dot in eight picked its neighbour). `dots` in the order drawn. A dot whose ink is under the pointer, of several the
    one with the nearest middle (within a pixel of as near, which a pointer on whole pixels cannot tell apart, the one drawn on
    top); on no ink, the dot whose edge is nearest among those within their `reach` (px from the middle). So the middle of a
    dot that is seen picks that dot, and a large dot is hit on all its ink */
export function dotAt<T extends Dot>(dots: readonly T[], mx: number, my: number, reach: (d: T) => number): T | null {
  const away = dots.map(d => Math.hypot(d.x - mx, d.y - my)), least = Math.min(...away.filter((q, i) => q <= dots[i].r));
  let on: T | null = null, by: T | null = null, bd = Infinity;
  dots.forEach((d, i) => { const q = away[i];
    if (q <= d.r) { if (q <= least + 1) on = d } else if (q <= reach(d) && q - d.r <= bd) { by = d; bd = q - d.r } });
  return on || by;
}
/** the reach of a dot on a touch screen: a 44 px circle around it (UD72 "3A"), up to half way to the next dot as the nearest wins */
export const TOUCH_REACH = 22;
/** a card's dot: the item its target in the svg names (`data-n` or `data-t`), its radius at the default view and its reach */
export interface CardDot extends Dot { id: string; reach: number }
export interface ScatCfg {
  /** the dots' targets in the svg (role, name, hint, keys): the pointer does not reach them (sector.css), it is read by dotAt;
      a click on the picked dot goes to its target as a click, so a keyboard, a screen reader and a mouse end in one handler */
  targets: string;
  /** the dot under the pointer fades the others (the canvas reads box.dataset.hot) */
  fade?: boolean;
  /** the window's id (one per card and per window) and its key (the data and the filters behind the chart) */
  id: string; key: string; F: Win; plot: Plot;
  /** the baseline of the x tick labels (their row; the X chip takes it), B + 14 by default */
  xBase?: number;
  /** EXEC-SMOOTH-SCATTER (opsi B, go 2026-12-14): for the window, puts the svg (putSvg) with only what a pointer, a keyboard
      or a screen reader reaches (each dot a transparent target with its role, name and hint) and returns the picture the
      canvas draws (`ink`, shared/smooth-scatter.ts) and the dots it drew */
  draw(z: Win, full: boolean): { dots: CardDot[]; ink(k: Ink): void };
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
/** draws a scatter for its stored window and binds the crosshair and the zoom (handoff v2 1A + 1B); the picture on a canvas
    (opsi B: the grid moves with the dots, the numbers fade, the dots grow, a zoom glides 350 ms) */
export function scatter(box: HTMLElement, cfg: ScatCfg): Win {
  const { F, plot: p } = cfg, z = scatterView(cfg.id, cfg.key, F);
  let ax: AxLayer | null = null, axSv: SVGSVGElement | null = null, dots: CardDot[] = [], grown = (r: number) => r;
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
      grown = k.r;                                         // the dots grow a little as the view zooms in: picked at the size drawn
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
  /* the dot under the pointer. On a touch screen a finger's reach is larger, except on another hint of the chart (a trail's
     weekly point) */
  const pick = (mx: number, my: number, other = false): CardDot | null => {
    const now = dots.map(d => ({ ...d, r: grown(d.r) }));
    return dotAt(now, mx, my, d => Math.max(d.reach, d.r + 1)) || (TOUCH && !other ? dotAt(now, mx, my, () => TOUCH_REACH) : null);
  };
  bindPick(box, cfg, pick);
  scatterZoom(box, {
    z, F, plot: () => p, svg: () => box.querySelector(':scope > svg') as SVGSVGElement | null, paint, reset: W.zoom.reset, ease: EASE_MS,
    hover: (mx, my) => {
      const vx = z.x0 + ((mx - p.L) / (p.R - p.L)) * (z.x1 - z.x0), vy = z.y0 + ((p.B - my) / (p.B - p.T)) * (z.y1 - z.y0);
      ax?.show({ lines: [[mx, p.T, mx, p.B], [p.L, my, p.R, my]], chips: [{ ax: 'yl', x: p.L - 6, y: my + 3.5, a: 'end', t: cfg.fy(vy) }, { ax: 'x', x: mx, y: cfg.xBase ?? p.B + 14, a: 'middle', t: cfg.fx(vx) }] });
      return !!pick(mx, my);                                // the hand where a click picks a dot
    },
    leave: () => { ax?.hide(); drawSel() },
  });
  /* a click past the plot's edge is the axis' (chart-zoom.ts), except on a dot's own ink: a stock beyond the axis range is
     drawn on the edge, half of it outside, and its hint showed there while the click did nothing */
  const h = box as HTMLElement & { __onAxis?: (e: MouseEvent) => boolean }, axis = h.__onAxis;
  h.__onAxis = e => { if (!axis?.(e)) return false; const sv = box.querySelector(':scope > svg'); if (!sv) return true;
    const b = sv.getBoundingClientRect(); return !dotAt(dots.map(d => ({ ...d, r: grown(d.r) })), e.clientX - b.left, e.clientY - b.top, () => 0) };
  return z;
}
/** the pointer on a card's dots (once per box; the newest drawing's `pick` answers): the picked dot shows its target's hint and
    fades the others, and a click goes to its target. A click sent to a target itself (Enter, a screen reader, a test) is the
    target's own and is not read again here */
function bindPick(box: HTMLElement, cfg: ScatCfg, pick: (mx: number, my: number, other: boolean) => CardDot | null) {
  const bx = box as HTMLElement & { __pick?: typeof pick };
  const bound = !!bx.__pick; bx.__pick = pick; if (bound) return;
  const on = (e: MouseEvent): SVGGElement | null => {
    const sv = box.querySelector(':scope > svg'); if (!sv || box.dataset.drag) return null;
    const b = sv.getBoundingClientRect(), d = bx.__pick!(e.clientX - b.left, e.clientY - b.top, !!(e.target as Element).closest?.('[data-tip]'));
    return d ? [...sv.querySelectorAll<SVGGElement>(cfg.targets)].find(g => (g.dataset.n ?? g.dataset.t) === d.id) || null : null;
  };
  const hot = (g: SVGGElement | null) => { const n = g?.dataset.n; if (!cfg.fade || n === box.dataset.hot) return;
    if (n) box.dataset.hot = n; else delete box.dataset.hot; smoothRepaint(box) };
  const read = (e: MouseEvent) => { const g = on(e); hot(g); if (g) { tipShow(g.dataset.tip as string, e, undefined, 'c'); tipRead(e) } };
  box.addEventListener('mousemove', read);
  box.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') read(e) });
  box.addEventListener('mouseleave', () => hot(null));
  box.addEventListener('click', e => {
    if ((e.target as Element).closest?.(cfg.targets)) return;
    const g = on(e); if (!g) return; e.stopPropagation();
    g.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: e.ctrlKey, metaKey: e.metaKey, clientX: e.clientX, clientY: e.clientY }));
  });
}
export { isFullWin };
