/* EXEC-SELECT-HOVER W4 (the user 2026-12-05: "interaksi scatter plot tersebut, perhatikan hover state-nya, kemudian kalau di
   scroll, dia bisa zoom in and zoom out"; UD113 A, UD114 A, "go"): the chart interactions of the handoff
   "chart-hover-crosshair-zoom-handoff.md" v2 (EDGE Broker P&L, "Depth vs size"), Track 1, for the hand-drawn SVG charts of
   the Sector Analysis and Market Overview pages. Its constants, formulas, anchors, clamp rules, zone sizes and the
   `noClick` guard are kept; only names are mapped. One module for every page, so a chart never has its own variant.

   1A  the axis chip is the hover state of the tick label: same anchor, row and text-anchor as that axis's tick labels
       (which carry data-ax="yl" | "yr" | "x"), a dark box 16 px high; the tick label it covers is hidden while it shows.
       The crosshair is free: both dashed lines follow the pointer inside the plot box, the chips read the axes there.
   1B  a scatter: the wheel zooms both axes at the pointer, a drag pans (zoomed only), a drag on an axis stretches it, a
       double-click on an axis resets it, Reset zoom resets both. The window is a view, never a filter.
   1C  a date chart: the same, but the wheel zooms the dates only and only inside the chart's zones (elsewhere the page
       scrolls), Shift + wheel (or a sideways swipe) moves along time, an optional right axis has its own zone.
   The gestures are the mouse's (and a pen's): a finger keeps the page's scroll and the charts' own taps. */

export const MINUS = '−';
const SVGNS = 'http://www.w3.org/2000/svg';

/** a "nice" step for `n` intervals over `range` (1, 2, 2.5, 5 × 10^k) */
export function niceStep(range: number, n: number): number {
  const raw = (range || 1) / n, p = Math.pow(10, Math.floor(Math.log10(raw)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= raw) return m * p;
  return 10 * p;
}
/** the decimals a tick label needs for its step: 0 for a whole step, 1 when step × 10 is whole (2.5), else 2 */
export const stepDecimals = (st: number) => (Number.isInteger(+st.toFixed(6)) ? 0 : Number.isInteger(+(st * 10).toFixed(6)) ? 1 : 2);
/** the ticks of a window: the step `fixed` (the chart's own step at full view) or a nice step for `n` intervals */
export function winTicks(a0: number, a1: number, n: number, fixed?: number): { st: number; out: number[] } {
  const st = fixed || niceStep(a1 - a0 || 1, n), out: number[] = [];
  for (let v = Math.ceil(a0 / st - 1e-9) * st; v <= a1 + 1e-9; v += st) out.push(+v.toFixed(9));
  if (!fixed && out.length < 2 && n < 16) return winTicks(a0, a1, n * 2);      // a window always reads at least two labels
  return { st, out };
}
/** a window [a0, a1] kept inside the full [f0, f1] with its span (never wider than the full) */
export function clampWin(a0: number, a1: number, f0: number, f1: number): [number, number] {
  if (a1 - a0 >= f1 - f0) return [f0, f1];
  if (a0 < f0) { a1 += f0 - a0; a0 = f0 }
  if (a1 > f1) { a0 -= a1 - f1; a1 = f1 }
  return [Math.max(f0, a0), Math.min(f1, a1)];
}
/** the wheel's zoom factor: down (deltaY > 0) zooms out, up zooms in */
export const wheelFactor = (e: { deltaY: number; deltaX: number }) => ((e.deltaY || e.deltaX || 1) > 0 ? 1.18 : 0.84);
/** one axis zoomed by `f` around the value at fraction `fr` of the window (from its low end), at least `min` wide */
export function zoomAxis(a0: number, a1: number, f0: number, f1: number, f: number, fr: number, min = 0): [number, number] {
  const fs = f1 - f0, mn = Math.min(fs, Math.max(fs * 0.03, min)), ns = Math.max(mn, Math.min(fs, (a1 - a0) * f)), av = a0 + (a1 - a0) * fr;
  return clampWin(av - ns * fr, av + ns * (1 - fr), f0, f1);
}

/* ===================== 1A: the axis chips ===================== */
export interface Chip { ax: 'yl' | 'yr' | 'x'; x: number; y: number; a: 'start' | 'middle' | 'end'; t: string }
export interface AxLayer { show(o: { lines?: [number, number, number, number][]; chips?: Chip[] }): void; hide(): void }
/** the hover layer of a drawn svg (made again after every drawing: the tick labels change); `xr` = [plotLeft, plotRight]
    clamps the X chip inside the plot's width */
export function axHover(svg: SVGSVGElement, xr?: [number, number]): AxLayer {
  const g = document.createElementNS(SVGNS, 'g');
  g.setAttribute('pointer-events', 'none'); g.setAttribute('class', 'axh'); g.setAttribute('aria-hidden', 'true');
  svg.appendChild(g);
  const ticks = [...svg.querySelectorAll('text[data-ax]')] as SVGTextElement[];
  const mk = (tag: string, a: Record<string, string | number>, before?: Element) => {
    const e = document.createElementNS(SVGNS, tag); for (const k in a) e.setAttribute(k, String(a[k]));
    if (before) g.insertBefore(e, before); else g.appendChild(e); return e as SVGGraphicsElement;
  };
  const hit = (a: DOMRect | { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }) =>
    a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
  const clear = () => { g.replaceChildren(); ticks.forEach(t => (t.style.visibility = '')) };
  return {
    hide: clear,
    show({ lines = [], chips = [] }) {
      clear();
      lines.forEach(([x1, y1, x2, y2]) => mk('line', { x1, y1, x2, y2, stroke: 'var(--text-3)', 'stroke-width': 1, 'stroke-dasharray': '3 3' }));
      chips.forEach(c => {
        const t = mk('text', { x: c.x, y: c.y, 'text-anchor': c.a, 'font-size': 10.5, 'font-weight': 500, fill: 'var(--surface)', class: 'axc' });
        t.textContent = c.t;
        let b = t.getBBox();
        if (c.ax === 'x' && xr) {
          if (b.x < xr[0]) { t.setAttribute('x', String(xr[0])); t.setAttribute('text-anchor', 'start') }
          else if (b.x + b.width > xr[1]) { t.setAttribute('x', String(xr[1])); t.setAttribute('text-anchor', 'end') }
          b = t.getBBox();
        }
        const rc = { x: b.x - 4, y: c.y - 3.5 - 8, width: b.width + 8, height: 16 };
        mk('rect', { x: rc.x, y: rc.y, width: rc.width, height: rc.height, rx: 3, fill: 'var(--text)', class: 'axb' }, t);
        ticks.forEach(k => { if (k.dataset.ax !== c.ax) return; const q = k.getBBox(); if (hit(rc, { x: q.x - 2, y: q.y, width: q.width + 4, height: q.height })) k.style.visibility = 'hidden' });
      });
    },
  };
}

/* ===================== shared parts of the two gesture binders ===================== */
export interface Plot { L: number; R: number; T: number; B: number }
type Host = HTMLElement & { __noClick?: boolean; __zoomClick?: boolean; __onAxis?: (e: MouseEvent) => boolean };
/** the pointer in the svg's own pixels (the charts draw at their box's size, never scaled) */
const at = (svg: SVGSVGElement, e: MouseEvent): [number, number] => { const b = svg.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top] };
/** a drag never counts as a click: the click that ends it is stopped before the chart's own handlers see it. EXEC-BROKER-PNL
    (its audit D-04): also a press that moved 3 px or more where no pan starts (the full view, where a drag moves nothing),
    which ended as a click at the release point and picked the dot nearest to it */
function guardClick(host: Host) {
  if (host.__zoomClick) return; host.__zoomClick = true;
  /* UD188 (CHART_INTERACTIONS.md C5): a click on an axis belongs to the axis (a drag, a double-click); it never reaches the
     chart's own click (the first click of a double-click on the Rotation map's x axis picked the dot nearest to it) */
  host.addEventListener('click', e => { if (host.__onAxis?.(e)) { e.stopPropagation(); e.preventDefault() } }, true);
  let press: { x: number; y: number } | null = null;
  host.addEventListener('pointerdown', e => { press = isMouse(e) && e.button === 0 ? { x: e.clientX, y: e.clientY } : null }, true);
  host.addEventListener('pointerup', e => { if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) >= 3) host.__noClick = true; press = null }, true);
  host.addEventListener('click', e => { if (host.__noClick) { host.__noClick = false; e.stopPropagation(); e.preventDefault() } }, true);
}
/** the Reset zoom button: absolute in the host, at the plot's top right corner (4 px in); hidden at full view */
function resetButton(host: Host, label: string): HTMLButtonElement {
  let b = host.querySelector(':scope > .zrs') as HTMLButtonElement | null;
  if (!b) {
    b = document.createElement('button'); b.type = 'button'; b.className = 'zrs'; b.hidden = true; b.textContent = label;
    b.addEventListener('pointerdown', e => { host.__noClick = false; e.stopPropagation() });     // never a drag; its click always counts
    host.appendChild(b);
  }
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
  return b;
}
/** `above` (UD188, CHART_INTERACTIONS.md): a plot whose top right corner holds a label (a quadrant's name) has the button
    in the band above the plot, its right edge on the plot's, never over the label */
function placeReset(host: Host, svg: SVGSVGElement | null, p: Plot, b: HTMLButtonElement, above = false) {
  host.dataset.plot = [p.L, p.R, p.T, p.B].map(v => +v.toFixed(1)).join(',');      // the plot box in the svg's px (the browser checks read it)
  if (!svg || b.hidden) return;
  const h = host.getBoundingClientRect(), s = svg.getBoundingClientRect();
  b.style.top = Math.max(0, s.top - h.top + p.T + (above ? -(b.offsetHeight || 22) - 3 : 4)) + 'px';
  b.style.right = (h.right - s.left - p.R + (above ? 0 : 4)) + 'px';
}
const isMouse = (e: PointerEvent) => e.pointerType !== 'touch';
let lastWheel = 0;
const throttled = () => { const now = Date.now(); if (now - lastWheel < 8) return true; lastWheel = now; return false };

/* ===================== 1B: a scatter's window ===================== */
export interface Win { x0: number; x1: number; y0: number; y1: number }
const VIEWS = new Map<string, Win & { key: string }>();
/** the stored window of chart `id` (kept across redrawings, e.g. after a selection), reset when its `key` (the data and the
    filters behind it) changes; a new data snapshot clears every stored view (`clearViews`) */
export function scatterView(id: string, key: string, F: Win): Win {
  let z = VIEWS.get(id);
  if (!z || z.key !== key) { z = { key, ...F }; VIEWS.set(id, z) }
  return z;
}
export const isFullWin = (z: Win, F: Win) => z.x1 - z.x0 >= F.x1 - F.x0 - 1e-9 && z.y1 - z.y0 >= F.y1 - F.y0 - 1e-9;
/** the limits of a chart without its own default view (UD188, CHART_INTERACTIONS.md C4): its full window is the default,
    and a value axis may be stretched three of its spans either way beyond it */
export const STRETCH = 3;
export const widen = (a0: number, a1: number): [number, number] => { const sp = a1 - a0; return [a0 - STRETCH * sp, a1 + STRETCH * sp] };
/** the window's axis `a` is exactly the full window's (the default view): a chart keeps its own step and labels there; a
    zoomed or a stretched axis takes the window's ticks (winTicks) */
export const atAxis = (z: { [k: string]: number | undefined }, F: { [k: string]: number | undefined }, a: 'x' | 'y' | 'r') =>
  Math.abs((z[a + '0'] as number) - (F[a + '0'] as number)) < 1e-9 && Math.abs((z[a + '1'] as number) - (F[a + '1'] as number)) < 1e-9;
export const widenWin = (F: Win): Win => { const [x0, x1] = widen(F.x0, F.x1), [y0, y1] = widen(F.y0, F.y1); return { x0, x1, y0, y1 } };
/** the scatter window after a wheel step at fractions (rx from the left, ry from the top) of the plot (pure; the tests read
    it): F the limits, H the default view (F when none): the wheel narrows to 3 % of the default's span and widens to the
    default's span or what is shown when wider (an axis stretched wider stays so), never past the limits */
export function scatterWheel(z: Win, F: Win, f: number, rx: number, ry: number, H: Win = F): Win {
  const sx = z.x1 - z.x0, sy = z.y1 - z.y0, fx = F.x1 - F.x0, fy = F.y1 - F.y0, hx = H.x1 - H.x0, hy = H.y1 - H.y0;
  const nx = Math.max(hx * 0.03, Math.min(fx, Math.max(hx, sx), sx * f)), ny = Math.max(hy * 0.03, Math.min(fy, Math.max(hy, sy), sy * f));
  const axv = z.x0 + sx * rx, ayv = z.y1 - sy * ry;
  const [x0, x1] = clampWin(axv - nx * rx, axv + nx * (1 - rx), F.x0, F.x1), [y0, y1] = clampWin(ayv - ny * (1 - ry), ayv + ny * ry, F.y0, F.y1);
  return { x0, x1, y0, y1 };
}
export interface ScatterBind {
  /** the stored window (scatterView) and the full window */
  z: Win; F: Win;
  /** the drawn svg and its plot box (both change when the chart is drawn again) */
  svg(): SVGSVGElement | null; plot(): Plot;
  /** draws the chart for the window `z` (only the svg; the host keeps the Reset button) */
  paint(): void;
  /** the pointer is inside the plot (svg px): show the crosshair; returns true when it is over a dot (cursor pointer) */
  hover(mx: number, my: number): boolean;
  /** the pointer left the plot: hide the crosshair and the tooltip */
  leave(): void;
  reset: string;
  /** EXEC-BROKER-PNL (the user 2026-12-06: "ctrl + klik kiri hold akan buat kotak semi transparan di scatter ... untuk zoom
      in di area tersebut"): Ctrl (⌘ on a Mac) + a left drag draws a box (`.zbox`, styled by the page) and zooms both axes
      to it on release. Off unless a chart asks for it: only the Broker P&L's Depth vs size does so far */
  box?: boolean;
  /** the Reset button in the band above the plot (its corner holds a label); inside the corner by default */
  resetAbove?: boolean;
  /** the default view (Reset, a double-click on an axis); F is then the limits an axis may be stretched to (both ways) */
  home?: Win;
}
/** the window of a box drawn between (ax, ay) and (bx, by) in the svg's px, cut to the plot `p`, for the window `z` of the
    full `F` (pure; the tests read it): at least 3 % of the full span on each axis (the wheel's floor), kept inside the full;
    null for a box under 6 px on a side (a Ctrl-click, not a box) */
export function scatterBox(z: Win, F: Win, p: Plot, ax: number, ay: number, bx: number, by: number, H: Win = F): Win | null {
  const cx = (v: number) => Math.max(p.L, Math.min(p.R, v)), cy = (v: number) => Math.max(p.T, Math.min(p.B, v));
  const l = cx(Math.min(ax, bx)), r = cx(Math.max(ax, bx)), t = cy(Math.min(ay, by)), b = cy(Math.max(ay, by));
  if (r - l < 6 || b - t < 6) return null;
  const vx = (px: number) => z.x0 + ((px - p.L) / (p.R - p.L)) * (z.x1 - z.x0), vy = (py: number) => z.y1 - ((py - p.T) / (p.B - p.T)) * (z.y1 - z.y0);
  const fit = (a0: number, a1: number, f0: number, f1: number, h: number): [number, number] => {
    const mn = h * 0.03, c = (a0 + a1) / 2;
    return a1 - a0 < mn ? clampWin(c - mn / 2, c + mn / 2, f0, f1) : clampWin(a0, a1, f0, f1);
  };
  const [x0, x1] = fit(vx(l), vx(r), F.x0, F.x1, H.x1 - H.x0), [y0, y1] = fit(vy(b), vy(t), F.y0, F.y1, H.y1 - H.y0);
  return { x0, x1, y0, y1 };
}
/** binds the gestures of a scatter to its box (call after every full drawing of the card; the window lives in `z`) */
export function scatterZoom(host: Host, o: ScatterBind) {
  // UD188: without its own default view the full window is the default and the limits are three spans beyond it either way
  const z = o.z, H = o.home || { ...o.F }, F = o.home ? o.F : widenWin(o.F), rs = resetButton(host, o.reset);
  const atHome = () => Math.abs(z.x0 - H.x0) < 1e-9 && Math.abs(z.x1 - H.x1) < 1e-9 && Math.abs(z.y0 - H.y0) < 1e-9 && Math.abs(z.y1 - H.y1) < 1e-9;
  const zone = (mx: number, my: number) => { const p = o.plot(); return mx < p.L && my >= p.T && my <= p.B ? 'y' : my > p.B && mx >= p.L && mx <= p.R ? 'x' : mx >= p.L && mx <= p.R && my >= p.T && my <= p.B ? 'plot' : null };
  const sync = () => { rs.hidden = atHome(); placeReset(host, o.svg(), o.plot(), rs, o.resetAbove); host.style.cursor = atHome() ? 'crosshair' : 'grab' };
  const setWin = (x0: number, x1: number, y0: number, y1: number) => { [z.x0, z.x1] = clampWin(x0, x1, F.x0, F.x1); [z.y0, z.y1] = clampWin(y0, y1, F.y0, F.y1); o.paint(); sync() };
  let drag: { mode: string; x: number; y: number; V: Win; moved: boolean; id: number; sx?: number; sy?: number } | null = null;
  const move = (e: MouseEvent) => {
    const sv = o.svg(); if (!sv || drag) return;
    const [mx, my] = at(sv, e), zn = zone(mx, my);
    if (zn !== 'plot') { o.leave(); host.style.cursor = zn === 'y' ? 'ns-resize' : zn === 'x' ? 'ew-resize' : ''; return }
    host.style.cursor = o.hover(mx, my) ? 'pointer' : atHome() || (o.box && (e.ctrlKey || e.metaKey)) ? 'crosshair' : 'grab';
  };
  /* the box of a Ctrl/⌘ drag (o.box): a div over the plot, placed in the host's px from the svg's */
  let boxEl: HTMLDivElement | null = null;
  const boxAt = (sv: SVGSVGElement, a: [number, number], b: [number, number]) => {
    const p = o.plot(), h = host.getBoundingClientRect(), s = sv.getBoundingClientRect();
    const cx = (v: number) => Math.max(p.L, Math.min(p.R, v)), cy = (v: number) => Math.max(p.T, Math.min(p.B, v));
    const l = cx(Math.min(a[0], b[0])), r = cx(Math.max(a[0], b[0])), t = cy(Math.min(a[1], b[1])), bt = cy(Math.max(a[1], b[1]));
    if (!boxEl) { boxEl = document.createElement('div'); boxEl.className = 'zbox'; boxEl.setAttribute('aria-hidden', 'true'); host.appendChild(boxEl) }
    Object.assign(boxEl.style, { left: s.left - h.left + l + 'px', top: s.top - h.top + t + 'px', width: r - l + 'px', height: bt - t + 'px' });
  };
  const boxGone = () => { boxEl?.remove(); boxEl = null };
  host.__onAxis = e => { const sv = o.svg(); if (!sv) return false; const zn = zone(...at(sv, e)); return zn === 'x' || zn === 'y' };
  host.onmousemove = move;
  host.onpointerleave = e => { if (!drag && isMouse(e)) o.leave() };     // a finger's lift is no leave: the tapped crosshair stays
  host.onwheel = e => {
    const sv = o.svg(); if (!sv) return;
    e.preventDefault(); e.stopPropagation(); if (throttled()) return;
    const [mx, my] = at(sv, e), p = o.plot(), rx = Math.max(0, Math.min(1, (mx - p.L) / (p.R - p.L))), ry = Math.max(0, Math.min(1, (my - p.T) / (p.B - p.T)));
    const w = scatterWheel(z, F, wheelFactor(e), rx, ry, H); setWin(w.x0, w.x1, w.y0, w.y1); move(e);
  };
  host.onpointerdown = e => {
    host.__noClick = false; const sv = o.svg(); if (!sv) return;
    if (!isMouse(e)) { const [mx, my] = at(sv, e); if (zone(mx, my) === 'plot') o.hover(mx, my); else o.leave(); return }    // a tap shows the crosshair there
    if (e.button !== 0) return;
    const [px, py] = at(sv, e), zn = zone(px, py);
    if (zn === 'y' || zn === 'x') { drag = { mode: zn, x: e.clientX, y: e.clientY, V: { ...z }, moved: false, id: e.pointerId }; o.leave(); return }
    // a box at any zoom, the full view included (the page's text is not selected meanwhile)
    if (zn === 'plot' && o.box && (e.ctrlKey || e.metaKey)) { e.preventDefault(); drag = { mode: 'box', x: e.clientX, y: e.clientY, V: { ...z }, moved: false, id: e.pointerId, sx: px, sy: py }; o.leave(); return }
    if (zn !== 'plot' || atHome()) return;
    drag = { mode: 'pan', x: e.clientX, y: e.clientY, V: { ...z }, moved: false, id: e.pointerId }; o.leave();
  };
  host.onpointermove = e => {
    if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.abs(dx) < 3 && Math.abs(dy) < 3) return;
    if (!drag.moved) { drag.moved = true; try { host.setPointerCapture(drag.id) } catch { /* the pointer is gone */ } }
    const V = drag.V, p = o.plot(), iw = p.R - p.L, ih = p.B - p.T;
    if (drag.mode === 'box') { const sv = o.svg(); if (sv) boxAt(sv, [drag.sx as number, drag.sy as number], at(sv, e)); host.style.cursor = 'crosshair'; return }
    if (drag.mode === 'y') { const fy = F.y1 - F.y0, c = (V.y0 + V.y1) / 2, ns = Math.max((H.y1 - H.y0) * 0.03, Math.min(fy, (V.y1 - V.y0) * Math.exp(dy / 120))); setWin(V.x0, V.x1, c - ns / 2, c + ns / 2); host.style.cursor = 'ns-resize'; return }
    if (drag.mode === 'x') { const fx = F.x1 - F.x0, c = (V.x0 + V.x1) / 2, ns = Math.max((H.x1 - H.x0) * 0.03, Math.min(fx, (V.x1 - V.x0) * Math.exp(-dx / 120))); setWin(c - ns / 2, c + ns / 2, V.y0, V.y1); host.style.cursor = 'ew-resize'; return }
    const shx = -(dx / iw) * (V.x1 - V.x0), shy = (dy / ih) * (V.y1 - V.y0);
    setWin(V.x0 + shx, V.x1 + shx, V.y0 + shy, V.y1 + shy); host.style.cursor = 'grabbing';
  };
  const end = (e?: PointerEvent) => {
    if (!drag) return; const d = drag, moved = d.moved; try { host.releasePointerCapture(d.id) } catch { /* released */ } drag = null; host.style.cursor = ''; if (moved) host.__noClick = true;
    if (d.mode !== 'box') return;
    boxGone();
    const sv = o.svg(); if (!sv || !moved || !e || e.type !== 'pointerup') return;     // a cancel keeps the view
    const [bx, by] = at(sv, e), w = scatterBox(z, F, o.plot(), d.sx as number, d.sy as number, bx, by, H);
    if (w) setWin(w.x0, w.x1, w.y0, w.y1);
  };
  host.onpointerup = end; host.onpointercancel = end; host.onlostpointercapture = () => end();
  host.ondblclick = e => { const sv = o.svg(); if (!sv) return; const zn = zone(...at(sv, e)); if (zn === 'y') setWin(z.x0, z.x1, H.y0, H.y1); else if (zn === 'x') setWin(H.x0, H.x1, z.y0, z.y1) };
  rs.onclick = e => { e.stopPropagation(); setWin(H.x0, H.x1, H.y0, H.y1) };
  guardClick(host);
  sync();
}

/* ===================== 1C: a date chart's window ===================== */
/** x = session index (fractional), y = the left axis, r = an optional right axis */
export interface DWin { x0: number; x1: number; y0: number; y1: number; r0?: number; r1?: number }
const DVIEWS = new Map<string, DWin & { key: string }>();
export function dateView(id: string, key: string, F: DWin): DWin {
  let z = DVIEWS.get(id);
  if (!z || z.key !== key) { z = { key, ...F }; DVIEWS.set(id, z) }
  return z;
}
export const clearViews = () => { VIEWS.clear(); DVIEWS.clear() };
const AXES = ['x', 'y', 'r'] as const;
type Ax = typeof AXES[number];
const g0 = (w: DWin, a: Ax) => (w as any)[a + '0'] as number | undefined, g1 = (w: DWin, a: Ax) => (w as any)[a + '1'] as number | undefined;
export const isFullDate = (z: DWin, F: DWin) => AXES.every(a => g0(F, a) === undefined || (g1(z, a) as number) - (g0(z, a) as number) >= (g1(F, a) as number) - (g0(F, a) as number) - 1e-9);
export interface DateBind {
  /** the stored window (dateView) and the full window of the chart as drawn last; null before the first drawing */
  view(): { z: DWin; F: DWin } | null;
  svg(): SVGSVGElement | null; plot(): Plot;
  /** the smallest spans: x in sessions (the handoff's 4), y and r in their units */
  min?: { x?: number; y?: number; r?: number };
  paint(): void;
  /** inside the plot (svg px): show the crosshair; may return a cursor */
  hover(mx: number, my: number): string | void;
  leave(): void;
  /** after a change of the window by a gesture (a chart that stores its dates elsewhere keeps them here) */
  commit?(): void;
  /** whether the chart is at its default view (Reset hidden); the full window by default */
  atDefault?(): boolean;
  /** what Reset does; every axis to its full window by default */
  toDefault?(): void;
  reset: string;
  /** false: the plot never pans or zooms by gesture (a static example); the crosshair stays */
  gestures?: boolean;
  /** the default view of the axes (a double-click on an axis gives it back); F is then the limits an axis may be stretched to */
  home?(): DWin;
  /** the Reset button in the band above the plot (its corner holds a label); inside the corner by default */
  resetAbove?: boolean;
  /** CHART_INTERACTIONS.md C14 method B (EXEC-IR-TIDY, the user 2026-12-11: "klik kiri tahan"): a held left drag in the plot
      picks a range of dates (svg px of the press, then of the pointer); a press and release that did not move stays the
      chart's own click; Esc while dragging cancels. The plot then moves with Shift + drag (C3). */
  pick?: { start(mx: number): void; move(mx: number, my: number): void; end(mx: number): void; cancel(): void };
}
/** binds the gestures of a date chart to its box (once per drawing of the card; the drawing may come later) */
export function dateZoom(host: Host, o: DateBind) {
  const rs = resetButton(host, o.reset);
  const V = () => o.view();
  const zone = (mx: number, my: number) => {
    const v = V(); if (!v) return null;
    const p = o.plot(), inY = my >= p.T && my <= p.B, inX = mx >= p.L && mx <= p.R;
    if (inX && inY) return 'plot'; if (inY && mx < p.L && mx >= p.L - 48) return 'y'; if (v.F.r0 !== undefined && inY && mx > p.R && mx <= p.R + 48) return 'r';
    if (inX && my > p.B && my <= p.B + 24) return 'x'; return null;
  };
  const sp = (z: DWin, a: Ax) => (g1(z, a) as number) - (g0(z, a) as number);
  /* UD188 (CHART_INTERACTIONS.md C4): with its own default view (o.home) F is already the limits; without one the full
     window is the default and a value axis (y, r) may be stretched three of its spans beyond it either way (the dates never
     go past the data). The narrowest span is 3 % of the default view's */
  const lim = (v: { F: DWin }, a: Ax): [number, number] => { const f0 = g0(v.F, a) as number, f1 = g1(v.F, a) as number; return o.home || a === 'x' ? [f0, f1] : widen(f0, f1) };
  const set = (a: Ax, v0: number, v1: number) => { const v = V(); if (!v) return; const [l0, l1] = lim(v, a), [p, q] = clampWin(v0, v1, l0, l1); (v.z as any)[a + '0'] = p; (v.z as any)[a + '1'] = q };
  const zoomAx = (a: Ax, f: number, av: number, fr: number) => {
    // the narrowest span: 3 % of the default view's (CHART_INTERACTIONS.md C2), or the chart's own minimum when larger
    const v = V(); if (!v) return; const [l0, l1] = lim(v, a), fs = sp(v.F, a), hs = o.home ? sp(o.home(), a) : fs, mn = Math.min(fs, Math.max(hs * 0.03, (o.min && o.min[a]) || 0)), ns = Math.max(mn, Math.min(l1 - l0, sp(v.z, a) * f));
    set(a, av - ns * fr, av + ns * (1 - fr));
  };
  /* at the default view: with o.home, every axis at least as wide as F (as before); without, every axis on F exactly (an axis
     stretched wider than its data is not the default: Reset shows and the plot pans) */
  const full = () => { const v = V(); return !v || (o.home ? isFullDate(v.z, v.F) : AXES.every(a => g0(v.F, a) === undefined || (Math.abs((g0(v.z, a) as number) - (g0(v.F, a) as number)) < 1e-9 && Math.abs((g1(v.z, a) as number) - (g1(v.F, a) as number)) < 1e-9))) };
  const atDefault = () => (o.atDefault ? o.atDefault() : full());
  const sync = () => { rs.hidden = atDefault(); placeReset(host, o.svg(), o.plot(), rs, o.resetAbove) };
  const upd = () => { o.paint(); sync(); o.commit?.() };
  let drag: { m: string; x: number; y: number; V: DWin; moved: boolean; id: number; mx?: number; esc?: (e: KeyboardEvent) => void } | null = null, inPlot = false;
  const out = () => { if (inPlot) { inPlot = false; o.leave() } };
  const cur = (mx: number, my: number) => { const c = o.hover(mx, my); host.style.cursor = c || (o.gestures === false || o.pick || full() ? 'crosshair' : 'grab') };
  host.onmousemove = e => {
    const sv = o.svg(); if (drag || !sv) return; const [mx, my] = at(sv, e), zn = zone(mx, my);
    if (zn !== 'plot') { out(); host.style.cursor = o.gestures === false ? '' : zn === 'y' || zn === 'r' ? 'ns-resize' : zn === 'x' ? 'ew-resize' : ''; return }
    inPlot = true; cur(mx, my);
  };
  host.onpointerleave = e => { if (!drag && isMouse(e)) out() };     // a finger's lift is no leave: the tapped crosshair stays
  host.__onAxis = e => { const sv = o.svg(); if (!sv) return false; const zn = zone(...at(sv, e)); return zn === 'x' || zn === 'y' || zn === 'r' };
  guardClick(host);
  const tap = (e: PointerEvent) => { const sv = o.svg(); if (!sv) return; const [mx, my] = at(sv, e); if (zone(mx, my) === 'plot') { inPlot = true; o.hover(mx, my) } else out() };
  (host as any).__zoomSync = sync;
  if (o.gestures === false) { host.onpointerdown = host.onpointermove = e => { if (!isMouse(e)) tap(e) }; sync(); return }
  host.onwheel = e => {
    const sv = o.svg(), v = V(); if (!sv || !v) return; const [mx, my] = at(sv, e); if (!zone(mx, my)) return;
    e.preventDefault(); e.stopPropagation(); if (throttled()) return;
    const z = v.z;
    if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) { const d = (e.deltaX || e.deltaY) > 0 ? 1 : -1, st = sp(z, 'x') * 0.08 * d; set('x', z.x0 + st, z.x1 + st); upd() }
    else { const p = o.plot(), fr = Math.max(0, Math.min(1, (mx - p.L) / (p.R - p.L))); zoomAx('x', wheelFactor(e), z.x0 + sp(z, 'x') * fr, fr); upd() }
    if (zone(mx, my) === 'plot') { inPlot = true; cur(mx, my) }
  };
  host.onpointerdown = e => {
    host.__noClick = false; const sv = o.svg(), v = V(); if (!sv || !v) return;
    if (!isMouse(e)) { tap(e); return }        // a finger: the crosshair where it taps (the page keeps its scroll)
    if (e.button !== 0) return;
    const [px] = at(sv, e), zn = zone(...at(sv, e)); if (!zn) return;
    if (zn === 'plot' && o.pick && !e.shiftKey) {
      e.preventDefault();
      const esc = (k: KeyboardEvent) => { if (k.key !== 'Escape' || !drag || drag.m !== 'pick') return; k.preventDefault(); const d = drag; drag = null; document.removeEventListener('keydown', esc, true);
        try { host.releasePointerCapture(d.id) } catch { /* released */ } if (d.moved) host.__noClick = true; o.pick!.cancel() };
      document.addEventListener('keydown', esc, true);
      drag = { m: 'pick', x: e.clientX, y: e.clientY, V: { ...v.z }, moved: false, id: e.pointerId, mx: px, esc }; o.pick.start(px); return;
    }
    if (zn === 'plot' && full()) return;
    drag = { m: zn === 'plot' ? 'pan' : zn, x: e.clientX, y: e.clientY, V: { ...v.z }, moved: false, id: e.pointerId };
  };
  host.onpointermove = e => {
    if (!isMouse(e)) { tap(e); return }
    const v = V(); if (!drag || !v) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.abs(dx) < 3 && Math.abs(dy) < 3) return;
    if (drag.m === 'pick') {
      if (!drag.moved) { drag.moved = true; try { host.setPointerCapture(drag.id) } catch { /* gone */ } }
      const sv = o.svg(); if (!sv) return; const [mx, my] = at(sv, e), p = o.plot(); drag.mx = Math.max(p.L, Math.min(p.R, mx)); inPlot = true; o.pick!.move(drag.mx, Math.max(p.T, Math.min(p.B, my))); return;
    }
    if (!drag.moved) { drag.moved = true; try { host.setPointerCapture(drag.id) } catch { /* gone */ } out() }
    const W0 = drag.V, p = o.plot(), iw = p.R - p.L, ih = p.B - p.T; Object.assign(v.z, W0);
    if (drag.m === 'y' || drag.m === 'r') { const a = drag.m as Ax; zoomAx(a, Math.exp(dy / 120), ((g0(W0, a) as number) + (g1(W0, a) as number)) / 2, 0.5); host.style.cursor = 'ns-resize' }
    else if (drag.m === 'x') { zoomAx('x', Math.exp(-dx / 120), (W0.x0 + W0.x1) / 2, 0.5); host.style.cursor = 'ew-resize' }
    else {
      const sx = (dx / iw) * (W0.x1 - W0.x0); set('x', W0.x0 - sx, W0.x1 - sx);
      (['y', 'r'] as Ax[]).forEach(a => { if (g0(v.F, a) === undefined) return; const sy = (dy / ih) * ((g1(W0, a) as number) - (g0(W0, a) as number)); set(a, (g0(W0, a) as number) + sy, (g1(W0, a) as number) + sy) });
      host.style.cursor = 'grabbing';
    }
    upd();
  };
  const end = () => { if (!drag) return; const d = drag, mv = d.moved; drag = null; try { host.releasePointerCapture(d.id) } catch { /* released */ } host.style.cursor = ''; if (mv) host.__noClick = true;
    if (d.m === 'pick') { if (d.esc) document.removeEventListener('keydown', d.esc, true); if (mv) o.pick!.end(d.mx as number) } };
  host.onpointerup = end; host.onpointercancel = end; host.onlostpointercapture = end;
  host.ondblclick = e => { const sv = o.svg(), v = V(); if (!sv || !v) return; const zn = zone(...at(sv, e)); const Hm = o.home ? o.home() : v.F; if (zn && zn !== 'plot') { set(zn as Ax, g0(Hm, zn as Ax) as number, g1(Hm, zn as Ax) as number); upd() } };
  rs.onclick = e => { e.stopPropagation(); const v = V(); if (!v) return; if (o.toDefault) { o.toDefault(); return } AXES.forEach(a => { if (g0(v.F, a) !== undefined) set(a, g0(v.F, a) as number, g1(v.F, a) as number) }); upd() };
  sync();
}
/** after a chart drew itself outside a gesture (its first drawing, a highlight), the Reset button follows the window */
export const zoomSync = (host: HTMLElement) => (host as any).__zoomSync?.();

/* ===================== C3: the thin scrollbar under a date axis ===================== */
/** CHART_INTERACTIONS.md C3 (EXEC-IR-TIDY, the user 2026-12-11: "kasih scroll barnya tipis saja"): where the view sits in
    the data's dates. `view` gives the window and the full dates, `set` moves the window to x0..x1 (the chart redraws); the
    thumb is dragged, a click on the track centres the view there. Bind once per element; `sync` after each drawing. */
export interface ScrollBind { view(): { z: DWin; F: DWin } | null; set(x0: number, x1: number): void }
export function dateScrollbar(el: HTMLElement & { __sb?: ScrollBind }, o: ScrollBind): { sync(): void } {
  const fresh = !el.__sb; el.__sb = o;
  let th = el.querySelector(':scope > .zsb-th') as HTMLElement | null;
  if (!th) { el.classList.add('zsb'); el.setAttribute('role', 'scrollbar'); el.setAttribute('aria-orientation', 'horizontal'); th = document.createElement('div'); th.className = 'zsb-th'; el.appendChild(th) }
  const thumb = th;
  const sync = () => { const v = el.__sb!.view(), tw = el.clientWidth; if (!v || !tw) { el.hidden = !v; return } el.hidden = false;
    const f0 = v.F.x0, fs = v.F.x1 - f0 || 1, a = Math.max(0, (v.z.x0 - f0) / fs), w = Math.min(1, (v.z.x1 - v.z.x0) / fs);
    thumb.style.left = (a * tw).toFixed(1) + 'px'; thumb.style.width = Math.max(16, w * tw).toFixed(1) + 'px';
    el.setAttribute('aria-valuemin', '0'); el.setAttribute('aria-valuemax', '100'); el.setAttribute('aria-valuenow', String(Math.round(100 * a / Math.max(1e-9, 1 - w)))) };
  if (fresh) {
    thumb.addEventListener('pointerdown', e => { const v = el.__sb!.view(); if (!v || e.button !== 0) return; e.preventDefault(); e.stopPropagation(); thumb.setPointerCapture(e.pointerId); thumb.classList.add('drag');
      const x0 = e.clientX, z0 = { ...v.z }, per = (v.F.x1 - v.F.x0) / el.clientWidth;
      const mv = (ev: PointerEvent) => { const d = (ev.clientX - x0) * per; el.__sb!.set(z0.x0 + d, z0.x1 + d); sync() };
      const up = () => { thumb.classList.remove('drag'); thumb.removeEventListener('pointermove', mv); thumb.removeEventListener('pointerup', up); thumb.removeEventListener('pointercancel', up) };
      thumb.addEventListener('pointermove', mv); thumb.addEventListener('pointerup', up); thumb.addEventListener('pointercancel', up) });
    el.addEventListener('pointerdown', e => { if (e.target !== el || e.button !== 0) return; const v = el.__sb!.view(); if (!v) return; e.preventDefault();
      const at = v.F.x0 + (e.clientX - el.getBoundingClientRect().left) / el.clientWidth * (v.F.x1 - v.F.x0), n = v.z.x1 - v.z.x0; el.__sb!.set(at - n / 2, at + n / 2); sync() });
  }
  sync();
  return { sync };
}
