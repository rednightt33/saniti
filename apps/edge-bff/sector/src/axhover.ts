/* EXEC-SELECT-HOVER W3 (the user 2026-11-30, UD110 A, UD111 "ya"; the example Price_Saniti_Terminal FX Scatter Plot Panel 5
   and the user's note "Axis Label / Hover Label", verification/select_hover/AXIS_HOVER_LABEL_USER_NOTE.txt): the hover of a
   chart marks its point on both axes. A dashed crosshair runs through the data point; the X chip sits on the x tick labels'
   row, centred on the point's x; the Y chip takes the y tick labels' anchor (on a left axis its right edge is their right
   edge, on a right axis its left edge is their left edge), centred on the value's y, so the label "turns into" a chip and
   covers the plain tick label under it. Both come from the axis coordinates of the point, never from the pointer. One helper
   for every SVG chart of the page; the read-out tooltip of each chart stays as it was (UD110 A). */

export const CHIP_H = 20;        // the chip's height (the example's 20 px)
export const CHIP_PX = 6;        // the text's padding inside the chip
export const CHIP_R = 4;         // --r-xs: the design system's small radius
export const OUT = 12;           // how far a Y chip may reach past the svg's side (--s-6, the narrowest card padding)
const SVGNS = 'http://www.w3.org/2000/svg';

/** a chart's axes: the plot (L..R, T..B), the svg's width, the vertical centre of the x tick labels' row (`xMid`), the
    right edge of the left axis's tick labels (`yEdge`, x of their text-anchor end) and the left edge of a right axis's
    labels (`yEdgeR`) */
export interface AxGeo { L: number; R: number; T: number; B: number; W: number; xMid: number; yEdge: number; yEdgeR?: number }
/** the point: its x and y in the plot, the two texts; `side` names the y axis the value belongs to ('l' by default) */
export interface AxPoint { x: number; y: number | null; xText: string; yText: string | null; side?: 'l' | 'r' }
export interface Rect { x: number; y: number; w: number; h: number }

/** the vertical centre of a tick label row from its text baseline (10.5 px digits: half their height above it) */
export const rowMid = (baseline: number) => baseline - 3.5;

/** the two chips' boxes for texts of the given widths (pure; the tests read it) */
export function chipRects(g: AxGeo, p: AxPoint, xw: number, yw: number): { xr: Rect; yr: Rect | null } {
  const xwB = xw + 2 * CHIP_PX;
  const xr: Rect = { x: Math.max(0, Math.min(g.W - xwB, p.x - xwB / 2)), y: g.xMid - CHIP_H / 2, w: xwB, h: CHIP_H };
  if (p.y == null || p.yText == null) return { xr, yr: null };
  const ywB = yw + 2 * CHIP_PX, cy = Math.max(CHIP_H / 2, Math.min(g.B + CHIP_H / 2, p.y));
  // the chip keeps the label's anchor even when it is wider than the label column (the svg shows it over the card's
  // padding); only past the card's narrowest content padding (12 px on a phone) is it held in
  const right = p.side === 'r' && g.yEdgeR != null;
  const x = right ? Math.min(g.W + OUT - ywB, g.yEdgeR as number) : Math.max(-OUT, g.yEdge - ywB);
  return { xr, yr: { x, y: cy - CHIP_H / 2, w: ywB, h: CHIP_H } };
}

function el<K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string | number>) {
  const e = document.createElementNS(SVGNS, name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
}
/** the hover layer of an svg, made once per drawing and kept on top */
function layer(svg: SVGSVGElement) {
  let g = svg.querySelector(':scope > g.axh') as SVGGElement | null;
  if (!g) {
    g = el('g', { class: 'axh', 'pointer-events': 'none', 'aria-hidden': 'true' });
    g.append(el('line', { class: 'axl v' }), el('line', { class: 'axl h' }));
    for (const k of ['x', 'y']) { const c = el('g', { class: `axc ${k}` }); c.append(el('rect', { rx: CHIP_R, height: CHIP_H }), el('text', { 'text-anchor': 'middle' })); g.append(c) }
  }
  svg.append(g);                                             // last: over the lines, the dots and the plain tick labels
  return g;
}
const textW = (t: SVGTextElement) => { try { return t.getComputedTextLength() } catch { return (t.textContent || '').length * 6 } };

/** shows the crosshair and the two chips for `p` */
export function axShow(svg: SVGSVGElement | null, g: AxGeo, p: AxPoint) {
  if (!svg) return;
  const grp = layer(svg), [v, h] = grp.querySelectorAll('line.axl') as unknown as SVGLineElement[];
  const cx = grp.querySelector('g.axc.x') as SVGGElement, cyG = grp.querySelector('g.axc.y') as SVGGElement;
  const tx = cx.lastChild as SVGTextElement, ty = cyG.lastChild as SVGTextElement;
  tx.textContent = p.xText; ty.textContent = p.yText ?? '';
  grp.removeAttribute('display');
  const { xr, yr } = chipRects(g, p, textW(tx), p.yText == null ? 0 : textW(ty));
  const set = (e: Element, a: Record<string, number>) => { for (const [k, x] of Object.entries(a)) e.setAttribute(k, x.toFixed(1)) };
  set(v, { x1: p.x, x2: p.x, y1: g.T, y2: g.B }); v.removeAttribute('display');
  set(cx.firstChild as Element, { x: xr.x, y: xr.y, width: xr.w }); set(tx, { x: xr.x + xr.w / 2, y: xr.y + CHIP_H / 2 + 3.5 });
  if (yr && p.y != null) {
    set(h, { x1: g.L, x2: g.R, y1: p.y, y2: p.y }); h.removeAttribute('display');
    set(cyG.firstChild as Element, { x: yr.x, y: yr.y, width: yr.w }); set(ty, { x: yr.x + yr.w / 2, y: yr.y + CHIP_H / 2 + 3.5 });
    cyG.removeAttribute('display');
  } else { h.setAttribute('display', 'none'); cyG.setAttribute('display', 'none') }
}
/** hides the crosshair and the chips */
export function axHide(svg: SVGSVGElement | null | undefined) {
  svg?.querySelector(':scope > g.axh')?.setAttribute('display', 'none');
}
/** the svg element of a chart box */
export const svgOf = (box: Element) => box.querySelector('svg') as SVGSVGElement | null;

/** a scatter's two linear scales (value -> px) and how its tick labels write a value: the free crosshair reads them back */
export interface AxScale { X(v: number): number; Y(v: number): number; fx(v: number): string; fy(v: number): string }
export const SNAP = 10;          // a dot within this many px past its edge takes the crosshair (the user's mockup, 2026-12-01)
const inv = (f: (v: number) => number) => { const a = f(0), b = f(1); return (px: number) => (px - a) / ((b - a) || 1) };
/** where the crosshair goes for the pointer at (px, py) (pure; the tests read it): outside the plot nothing; within SNAP px of
    a dot's edge that dot's point; else the pointer's own place with the values the scales read back there */
export function scatterAt(g: AxGeo, s: AxScale, px: number, py: number, dots: { p: AxPoint; r: number }[]): { p: AxPoint; dot: number } | null {
  if (px < g.L || px > g.R || py < g.T || py > g.B) return null;
  let best = -1, bd = Infinity;
  dots.forEach((d, k) => { if (d.p.y == null) return; const e = Math.hypot(d.p.x - px, d.p.y - py) - d.r; if (e < bd) { bd = e; best = k } });
  if (best >= 0 && bd <= SNAP) return { p: dots[best].p, dot: best };
  return { p: { x: px, y: py, xText: s.fx(inv(s.X)(px)), yText: s.fy(inv(s.Y)(py)) }, dot: -1 };
}

/* the dots of a scatter chart (EXEC-SELECT-HOVER W3b, the user 2026-12-01: "kalau mouse masuk ke scatter/ panel maka langsung
   ada axis"): while the mouse is inside the plot the crosshair and the chips follow it, reading the axes' values at the
   pointer; near a dot they snap to that dot. A dot focused by the keyboard or tapped shows its own. A tap usually draws the
   chart again (it locks the dot's sector or stock), so the tapped dot's key is kept and its chips are shown again on the new
   drawing; a tap elsewhere in the chart clears it. */
let tapped: string | null = null;
export function dotHover(box: HTMLElement, g: AxGeo, dots: Element[], key: (d: Element) => string, pt: (d: Element) => AxPoint | null, scale?: AxScale) {
  const svg = svgOf(box), show = (d: Element) => { const p = pt(d); if (p) axShow(svg, g, p) }, hide = () => axHide(svg);
  const geo = () => dots.map(d => { const p = pt(d), b = (d as SVGGraphicsElement).getBBox?.(); return { p: p as AxPoint, r: b ? Math.max(b.width, b.height) / 2 : 4 } }).filter(x => x.p);
  for (const d of dots) {
    d.addEventListener('focus', () => show(d));
    d.addEventListener('blur', hide);
    d.addEventListener('pointerdown', e => { if ((e as PointerEvent).pointerType !== 'mouse') { tapped = key(d); show(d) } });
  }
  if (scale && svg) {
    let cache: { p: AxPoint; r: number }[] | null = null;
    box.onpointermove = e => {
      if (e.pointerType !== 'mouse') return;
      const b = svg.getBoundingClientRect(), k = g.W / (b.width || g.W), at = scatterAt(g, scale, (e.clientX - b.left) * k, (e.clientY - b.top) * k, cache || (cache = geo()));
      if (at) axShow(svg, g, at.p); else hide();
    };
    box.onpointerleave = e => { if (e.pointerType === 'mouse') hide() };
  } else for (const d of dots) { d.addEventListener('mouseenter', () => show(d)); d.addEventListener('mouseleave', hide) }
  box.onpointerdown = e => { if (e.pointerType !== 'mouse' && !dots.some(d => d.contains(e.target as Node))) { tapped = null; hide() } };
  const again = tapped == null ? null : dots.find(d => key(d) === tapped);
  if (again) show(again);
}
