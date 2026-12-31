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
/** EXEC-CHART-PATTERNS F3 (the user 2026-12-17: an open right edge "pure kayak di bagian terminal"): the dates of a window
    whose right end is open, as the Terminal's main chart: the window keeps its span (at most `maxSpan`), never starts before
    `f0`, and may move right past the data into empty sessions without end while at least `keep` sessions of the data
    (indices up to `last`) stay in view: its start is at most `last - keep` */
export function clampOpenRight(a0: number, a1: number, f0: number, maxSpan: number, last: number, keep = 3): [number, number] {
  const sp = Math.min(Math.max(0, a1 - a0), maxSpan), cap = Math.max(f0, last - keep);
  const p = Math.max(f0, Math.min(cap, a0));
  return [p, p + sp];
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
  /* the chips' boxes, told to a canvas drawn under the svg (shared/smooth-scatter.ts draws its tick labels itself: a label
     under a chip is left out there, as an svg label is hidden here; SECTOR-QA-20261214 D-11) */
  const tell = (rects: { x: number; y: number; width: number; height: number; ax: string }[]) => svg.dispatchEvent(new CustomEvent('axchips', { bubbles: true, detail: { layer: g, rects } }));
  let told = false;
  /* SMOOTH-SCATTER-PERF: the layer's elements are kept and moved, not made again: a glide or a drag shows the layer every
     frame (the selection's chips, the hover's cross), and making its lines and chips anew each frame, with a getBBox per
     chip and per tick label, took most of a frame's script on a slow machine. A chip's text box is measured once per text
     (the font is fixed); a tick label's box once per layer (the layer is made again after every drawing); an attribute or
     a style is written only when its value changes */
  const lines: SVGGraphicsElement[] = [], chipEls: { r: SVGGraphicsElement; t: SVGGraphicsElement; tx: string }[] = [];
  const TW = new Map<string, { w: number; dy: number; h: number }>();
  const tickBox = new Map<SVGTextElement, { x: number; y: number; width: number; height: number }>();
  const hidden = new Set<SVGTextElement>();
  const set = (e: Element, a: Record<string, string | number>) => { for (const k in a) { const v = String(a[k]); if (e.getAttribute(k) !== v) e.setAttribute(k, v) } };
  const show1 = (e: Element, on: boolean) => { if (on) { if (!e.parentNode) g.appendChild(e) } else if (e.parentNode) e.remove() };
  const unhide = (keep?: Set<SVGTextElement>) => hidden.forEach(t => { if (keep?.has(t)) return; t.style.visibility = ''; hidden.delete(t) });
  const clear = () => { lines.forEach(l => show1(l, false)); chipEls.forEach(c => { show1(c.r, false); show1(c.t, false) }); unhide(); if (told) { told = false; tell([]) } };
  /** the text box of a chip's text at anchor `a` and baseline (x, y): measured once per text */
  const box = (t: SVGGraphicsElement, text: string, x: number, y: number, a: string) => {
    let m = TW.get(text);
    if (!m) { const b = t.getBBox(); m = { w: b.width, dy: b.y - y, h: b.height }; if (b.width > 0) TW.set(text, m) }
    return { x: a === 'start' ? x : a === 'end' ? x - m.w : x - m.w / 2, y: y + m.dy, width: m.w, height: m.h };
  };
  /* a hide followed by a show in the same task (a frame that redraws the selection's chips: hide, then show) moves the kept
     elements and removes nothing: the hide waits for the end of the task and a show cancels it */
  let pend = false;
  return {
    hide() { if (pend) return; pend = true; queueMicrotask(() => { if (pend) { pend = false; clear() } }) },
    show({ lines: ls = [], chips = [] }) {
      pend = false;
      const rects: { x: number; y: number; width: number; height: number; ax: string }[] = [], hide = new Set<SVGTextElement>();
      ls.forEach(([x1, y1, x2, y2], i) => {
        const l = lines[i] ||= mk('line', { stroke: 'var(--text-3)', 'stroke-width': 1, 'stroke-dasharray': '3 3' });
        set(l, { x1, y1, x2, y2 }); if (!l.parentNode) g.insertBefore(l, g.firstChild);      // the lines under the chips
      });
      for (let i = ls.length; i < lines.length; i++) show1(lines[i], false);
      chips.forEach((c, i) => {
        let ce = chipEls[i];
        if (!ce) { const t = mk('text', { 'font-size': 10.5, 'font-weight': 500, class: 'axc' }) as SVGTextElement; t.style.fill = 'var(--surface)';      // a style, not a fill attribute: a page's `svg text{fill}` beats the attribute (ERRORS M890's rule; two windows drew these chips' text grey, 2026-12-23)
          ce = chipEls[i] = { t, r: mk('rect', { rx: 3, fill: 'var(--text)', class: 'axb' }, t), tx: '' } }
        show1(ce.r, true); show1(ce.t, true); if (ce.r.nextSibling !== ce.t) g.insertBefore(ce.r, ce.t);
        let x = c.x, a: string = c.a;
        set(ce.t, { x, y: c.y, 'text-anchor': a });
        if (ce.tx !== c.t) { ce.t.textContent = c.t; ce.tx = c.t }
        let b = box(ce.t, c.t, x, c.y, a);
        if (c.ax === 'x' && xr) {
          if (b.x < xr[0]) { x = xr[0]; a = 'start' } else if (b.x + b.width > xr[1]) { x = xr[1]; a = 'end' }
          if (a !== c.a) { set(ce.t, { x, 'text-anchor': a }); b = box(ce.t, c.t, x, c.y, a) }
        }
        const rc = { x: b.x - 4, y: c.y - 3.5 - 8, width: b.width + 8, height: 16 };
        set(ce.r, { x: rc.x, y: rc.y, width: rc.width, height: rc.height });
        ticks.forEach(k => { if (k.dataset.ax !== c.ax) return; let q = tickBox.get(k); if (!q) { const bb = k.getBBox(); q = { x: bb.x - 2, y: bb.y, width: bb.width + 4, height: bb.height }; tickBox.set(k, q) }
          if (hit(rc, q)) hide.add(k) });
        rects.push({ ...rc, ax: c.ax });
      });
      for (let i = chips.length; i < chipEls.length; i++) { show1(chipEls[i].r, false); show1(chipEls[i].t, false) }
      unhide(hide); hide.forEach(k => { if (!hidden.has(k)) { k.style.visibility = 'hidden'; hidden.add(k) } });
      if (rects.length || told) { told = rects.length > 0; tell(rects) }
    },
  };
}

/* ===================== shared parts of the two gesture binders ===================== */
export interface Plot { L: number; R: number; T: number; B: number }
type Host = HTMLElement & { __noClick?: boolean; __zoomClick?: boolean; __onAxis?: (e: MouseEvent) => boolean; __fingers?: Fingers; __fingersOn?: boolean };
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
function placeReset(host: Host, svg: SVGSVGElement | null, p: Plot, b: HTMLButtonElement | null, above = false) {
  const pb = [p.L, p.R, p.T, p.B].map(v => +v.toFixed(1)).join(',');
  if (host.dataset.plot !== pb) host.dataset.plot = pb;      // the plot box in the svg's px (the browser checks read it); written when it changes (SMOOTH-SCATTER-PERF)
  if (!svg || !b || b.hidden) return;
  /* while the view moves (a glide, a drag) the boxes stay where they are: the place is read once (reading it each frame forced
     a layout per frame; SMOOTH-SCATTER-PERF) */
  const key = `${pb}|${above}`, bb = b as HTMLButtonElement & { __at?: { svg: SVGSVGElement; key: string } };
  if (viewMoving(host) && bb.__at && bb.__at.svg === svg && bb.__at.key === key) return;
  bb.__at = { svg, key };
  const h = host.getBoundingClientRect(), s = svg.getBoundingClientRect();
  const top = Math.max(0, s.top - h.top + p.T + (above ? -(b.offsetHeight || 22) - 3 : 4)) + 'px', right = (h.right - s.left - p.R + (above ? 0 : 4)) + 'px';
  if (b.style.top !== top) b.style.top = top;
  if (b.style.right !== right) b.style.right = right;
}
const isMouse = (e: PointerEvent) => e.pointerType !== 'touch';
/** the host's cursor, written only when it changes (SMOOTH-SCATTER-PERF: a write per pointer move restyled the chart's box
    every frame of a drag) */
const cursorOf = (host: HTMLElement, c: string) => { if (host.style.cursor !== c) host.style.cursor = c };
const hideOf = (e: HTMLElement, h: boolean) => { if (e.hidden !== h) e.hidden = h };

/* ===================== C15: smooth (the user 2026-12-12, the smooth navigation guide; 2026-12-13 "2A": every chart of this
   module) ===================== */
/** the guide's constants (taken from Coinglass' chart): the chase's time constant, the throw's friction per second, the
    throw window after the last move, the speed (px/ms) under which a throw stops */
export const SMOOTH = { TAU: 70, FRICTION: 4.5, THROW_MS: 80, STOP: 0.02 };
/** EXEC-SMOOTH-SCATTER (opsi B, the user 2026-12-13 "Catat kita akan pakai opsi B ya untuk scatterplot", go 2026-12-14): a
    scatter's zoom, box and reset glide a fixed time with an ease-out (cubic), not the chase above */
export const EASE_MS = 350;
export const easeOut = (t: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
/** the next value of a chase toward `to` after dt ms (exp(-dt/tau): the same feel at 60 Hz and at 144 Hz) */
export const chase = (cur: number, to: number, dt: number, tau = SMOOTH.TAU) => cur + (to - cur) * (1 - Math.exp(-dt / tau));
/** the wheel's zoom factor by how far it turned: a notch (100 px) 18 %, a trackpad's small steps in proportion, a pinch
    (Ctrl + wheel) at a capped speed; down zooms out */
export function wheelZoom(e: { deltaY: number; deltaX: number; deltaMode?: number; ctrlKey?: boolean }): number {
  const u = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1, d = (Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * u;
  if (e.ctrlKey) return Math.exp(Math.max(-25, Math.min(25, d)) * 0.01);
  return Math.pow(1.18, Math.max(-300, Math.min(300, d)) / 100);
}
/** the pixels a wheel moved sideways (Shift + wheel, a trackpad's swipe) */
export const wheelPx = (e: { deltaY: number; deltaX: number; deltaMode?: number; shiftKey?: boolean }) =>
  (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1) * (Math.abs(e.deltaX) > Math.abs(e.deltaY) || !e.shiftKey ? e.deltaX || e.deltaY : e.deltaY);
export const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
type Wd = Record<string, number | undefined>;
/* one glide per chart host, kept across its redrawings (a binder runs again after every drawing): `z` the window it moves
   (the binder's latest), `frame` draws it, `pan` moves it by pixels (a throw); `tgt` where a zoom goes, (vx, vy) a throw */
/* `ease` (ms, opsi B): a zoom goes from `from` to `tgt` in that time along easeOut, started at `t0`; 0 chases (C15) */
interface Glide { host: HTMLElement; z(): Wd | null; frame(): void; pan(dx: number, dy: number): void; ref: unknown; raf: number; tgt: Wd | null; vx: number; vy: number; last: number; ease: number; from: Wd | null; t0: number }
const glideOf = (host: any): Glide => host.__glide || (host.__glide = { host, z: () => null, frame: () => {}, pan: () => {}, ref: null, raf: 0, tgt: null, vx: 0, vy: 0, last: 0, ease: 0, from: null, t0: 0 });
/* `data-glide` on the host while the window moves by itself (the browser checks wait for its end) */
const moving = (g: Glide, on: boolean) => {
  if (on) { g.host.dataset.glide = '1'; return }
  if (!('glide' in g.host.dataset)) return;
  delete g.host.dataset.glide; g.host.dispatchEvent(new Event('glideend', { bubbles: true }));     // a page may hold a layout change till then
};
/** SMOOTH-SCATTER-PERF (the user 2026-12-14: "belum works"): the view of a chart moves (a glide, or a drag of the scatter
    binder) */
export const viewMoving = (host: HTMLElement) => !!(host.dataset.glide || host.dataset.drag);
/** `fn` now when the host's view rests, else once when it comes to rest (the last call wins): a list, a count or an overlay
    that follows the view is made once per gesture, not every frame of it (a table filtered every frame of a glide cost
    the frame) */
export function atRest(host: HTMLElement, fn: () => void) {
  const h = host as HTMLElement & { __rest?: () => void; __restOn?: boolean };
  if (!viewMoving(host)) { h.__rest = undefined; fn(); return }
  h.__rest = fn;
  if (h.__restOn) return; h.__restOn = true;
  const run = () => { if (viewMoving(host)) return; const f = h.__rest; h.__rest = undefined; f?.() };
  host.addEventListener('glideend', run); host.addEventListener('dragend', run);
}
/* one glide per window object: a card drawn again puts its chart in a new host while the old host's glide still runs on
   the same window (scatterView/dateView keep it), and the two would pull it two ways for ever; the newest host owns it */
const OWNER = new WeakMap<object, Glide>();
const own = (g: Glide, z: unknown) => {
  if (!z || typeof z !== 'object') return; const prev = OWNER.get(z); OWNER.set(z, g);
  if (!prev || prev === g) return;
  // the new host carries the glide on: its target and a throw's speed (a card drawn again mid-glide, e.g. its foot changed)
  const tgt = prev.tgt, vx = prev.vx, vy = prev.vy, from = prev.from, t0 = prev.t0; halt(prev);
  if (tgt || vx || vy) { g.tgt = tgt; g.vx = vx; g.vy = vy; g.from = from; g.t0 = t0; glideRun(g) }
};
const halt = (g: Glide) => { if (g.raf) cancelAnimationFrame(g.raf); g.raf = 0; g.tgt = null; g.vx = g.vy = 0; moving(g, false) };
function glideStep(g: Glide) {
  g.raf = 0; const t = performance.now(), dt = Math.min(64, Math.max(1, t - g.last)); g.last = t;
  const z = g.z(); if (!z) { halt(g); return }
  /* a host taken off the page pauses with its target and speed kept: the card drawn again binds a new host, which takes
     them over (own); nothing runs while no host shows the chart */
  if (!g.host.isConnected) { g.raf = 0; moving(g, false); return }
  let busy = false;
  if (g.tgt && g.ease && g.from) {
    const e = easeOut((t - g.t0) / g.ease);
    for (const k in g.tgt) if (z[k] !== undefined && g.from[k] !== undefined) z[k] = (g.from[k] as number) + ((g.tgt[k] as number) - (g.from[k] as number)) * e;
    if (e >= 1) { Object.assign(z, g.tgt); g.tgt = null; g.from = null } else busy = true;
  } else if (g.tgt) {
    let done = true;
    for (const a of ['x', 'y', 'r']) {
      const k0 = a + '0', k1 = a + '1', t0 = g.tgt[k0], t1 = g.tgt[k1]; if (t0 === undefined || t1 === undefined || z[k0] === undefined) continue;
      const tol = Math.abs(t1 - t0) * 1e-4 || 1e-9;
      z[k0] = chase(z[k0] as number, t0, dt); z[k1] = chase(z[k1] as number, t1, dt);
      if (Math.abs((z[k0] as number) - t0) > tol || Math.abs((z[k1] as number) - t1) > tol) done = false;
    }
    if (done) { Object.assign(z, g.tgt); g.tgt = null } else busy = true;
  } else if (g.vx || g.vy) {
    g.pan(g.vx * dt, g.vy * dt);
    const f = Math.exp(-SMOOTH.FRICTION * dt / 1000); g.vx *= f; g.vy *= f;
    if (Math.hypot(g.vx, g.vy) < SMOOTH.STOP) g.vx = g.vy = 0; else busy = true;
  }
  try { g.frame() } catch (e) { halt(g); throw e }
  if (busy) g.raf = requestAnimationFrame(() => glideStep(g)); else moving(g, false);
}
const glideRun = (g: Glide) => { moving(g, true); if (!g.raf) { g.last = performance.now(); g.raf = requestAnimationFrame(() => glideStep(g)) } };
/** the window glides to `target` (a zoom, a box, a reset); with reduced motion it is there at once */
function glideTo(host: any, target: Wd) {
  /* ERRORS M673: a glide starts from the window the chart holds now (g.z() takes it). A chart that put a new window object
     in place since its last glide (the Terminal's Broker inventory does on every drawing while it follows the chart) would
     otherwise see it on the first frame as new data and drop this glide: a double-click on its axis did nothing */
  const g = glideOf(host); g.z(); g.vx = g.vy = 0;
  if (reducedMotion()) { const z = g.z(); if (z) Object.assign(z, target); g.tgt = null; g.frame(); return }
  /* SECTOR-QA-20261214 (F-06; C15a "each turn adds to the glide"): a new target while the glide runs starts its ease one frame
     back, so the frame after a wheel turn moves on as the ones around it (it moved about 0: a one-frame hitch per notch) */
  const flying = !!g.raf && !!g.from;
  g.tgt = { ...target };
  if (g.ease) { const z = g.z(); g.from = z ? { ...z } : null; g.t0 = performance.now() - (flying ? 16 : 0) }
  glideRun(g);
}
/** a drag released while moving glides on at its speed (px/ms) and slows down; a slow release does not */
function glideThrow(host: any, vx: number, vy: number) {
  const g = glideOf(host); g.z(); g.tgt = null;                     // from the window held now, as glideTo (M673)
  if (reducedMotion() || Math.hypot(vx, vy) < 0.06) return;
  g.vx = vx; g.vy = vy; glideRun(g);
}
/** a press stops a glide where it is (the window on screen is the one the gesture starts from) */
function glideStop(host: any) { const g = host.__glide as Glide | undefined; if (g) halt(g) }
const glideTarget = (host: any): Wd | null => (host.__glide as Glide | undefined)?.tgt || null;
/** the speed of a drag (px/ms), smoothed as the guide's (60 % the last speed, 40 % this move) */
interface Track { vx?: number; vy?: number; lx?: number; ly?: number; lt?: number }
const track = (d: Track, x: number, y: number) => {
  const t = performance.now();
  if (d.lt !== undefined) { const dt = Math.max(1, t - d.lt); d.vx = (d.vx || 0) * 0.6 + ((x - (d.lx as number)) / dt) * 0.4; d.vy = (d.vy || 0) * 0.6 + ((y - (d.ly as number)) / dt) * 0.4 }
  d.lx = x; d.ly = y; d.lt = t;
};
const thrown = (d: { lt?: number }) => d.lt !== undefined && performance.now() - d.lt < SMOOTH.THROW_MS;
/** the box of a Ctrl/⌘ drag: a div over the plot in C14's blues (a page may style .zbox further) */
function boxDiv(host: HTMLElement): HTMLDivElement {
  const b = document.createElement('div'); b.className = 'zbox'; b.setAttribute('aria-hidden', 'true');
  Object.assign(b.style, { position: 'absolute', pointerEvents: 'none', zIndex: '5', background: 'rgba(0,112,243,.1)', border: '1px solid rgba(0,112,243,.6)', boxSizing: 'border-box' });
  host.appendChild(b); return b;
}

/* ===================== C12: fingers (the user 2026-12-30: "Kerjakan 6 dulu", a chart moved by a finger on a phone) ===================== */
/** what a binder gives the gestures of a finger; every place is in the svg's px */
interface FingerBind {
  at(e: PointerEvent): [number, number] | null;
  /** what a slide that begins here does: moves the view, or stretches the dates (on their axis); null: there is nothing to move, so the crosshair goes with the finger */
  slide(mx: number, my: number): string | null;
  /** the value axis here, which a finger that goes up or down stretches as the mouse does (C4; the user 2026-12-31: "chart lainnya samakan juga"); null elsewhere */
  axis(mx: number, my: number): string | null;
  /** a finger begins to stretch a value axis */
  byHand?(): void;
  /** the crosshair here; false: outside of the plot, and it is gone. `held`: a finger that has it takes it to the edge of the plot and no farther */
  read(mx: number, my: number, held?: boolean): boolean;
  leave(): void;
  /** keeps the view a gesture starts from; `move` and `pinch` are told from there. `f`: how much wider the view becomes round (mx, my), which has gone (dx, dy) since */
  begin(): void; move(how: string, dx: number, dy: number): void; pinch(f: number, mx: number, my: number, dx: number, dy: number): void;
}
type Finger = { x: number; y: number };
/** a gesture under way, kept on the host: a chart drawn again in the middle of it binds anew and goes on */
interface Fingers extends Track { o: FingerBind; on: Map<number, Finger>; how: 'wait' | 'read' | 'pinch' | 'none' | 'move'; as: string; /** the value axis the finger was laid on */ ax: string | null; /** the last tap on an axis */ axTap: number; x: number; y: number; from: [number, number]; far: number; calm: boolean; held: number }
const inside = (p: Plot, mx: number, my: number): [number, number] => [Math.max(p.L, Math.min(p.R, mx)), Math.max(p.T, Math.min(p.B, my))];
/** the last tap in a plot, on the screen. What it also chooses (a line, a dot, a day, a broker) draws the chart again, in the same box or in a new one, and the crosshair comes back where it was tapped */
let TAP = { at: -Infinity, x: 0, y: 0 };
const tappedHere = (host: Host) => { if (performance.now() - TAP.at < 800) requestAnimationFrame(() => { const s = host.__fingers, p = s && host.isConnected && host.contains(document.elementFromPoint(TAP.x, TAP.y)) && s.o.at({ clientX: TAP.x, clientY: TAP.y } as PointerEvent); if (p) s.o.read(...p) }) };
/** px a finger goes before it is a slide; ms it rests before a slide reads instead (the Terminal's main chart: lightweight-charts' own long tap) */
const SLIDE = 6, HELD_MS = 240, TAPS_MS = 320;
/** as on the Terminal's main chart: one finger sideways moves the view and a quick one lets it glide on, two zoom it between them, a tap shows the crosshair and keeps it, and a finger that rests a moment first takes
    the crosshair along instead. Up and down in the plot is the page's scroll, always (`touch-action`), and so is what the browser takes for one; on a value axis it
    stretches the axis, and two taps on an axis give it back (what a double-click does there, the chart's own part of it included) */
function fingers(host: Host, o: FingerBind): void {
  host.style.touchAction = 'pan-y'; const s: Fingers = host.__fingers ||= { o, on: new Map(), how: 'none', as: '', ax: null, axTap: -Infinity, x: 0, y: 0, from: [0, 0], far: 1, calm: false, held: 0 }; s.o = o; if (host.__fingersOn) return; host.__fingersOn = true; tappedHere(host);
  const two = () => { const [a, b] = [...s.on.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(24, Math.hypot(a.x - b.x, a.y - b.y)) } };
  const starts = (how: Fingers['how'], as: string, x: number, y: number) => { s.how = how; s.as = as; s.x = x; s.y = y; s.lt = undefined; s.vx = s.vy = 0; s.o.leave(); s.o.begin(); host.dataset.drag = '1' };
  const rests = () => { if (!host.dataset.drag) return; delete host.dataset.drag; host.__noClick = true; setTimeout(() => { if (!s.on.size) host.__noClick = false }, 400); host.dispatchEvent(new Event('dragend', { bubbles: true })) };        // a short slide may still be told as a click
  const down = (e: PointerEvent) => {
    if (isMouse(e)) return; clearTimeout(s.held); if (e.isPrimary) s.on.clear(); const p = s.o.at(e); if (!p || s.on.size > 1) return; s.ax = s.on.size ? null : s.o.axis(...p); glideStop(host); s.on.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (s.on.size === 1) { s.how = 'wait'; s.calm = false; s.x = e.clientX; s.y = e.clientY; s.from = p; s.held = window.setTimeout(() => { if (s.how === 'wait' && s.o.read(...s.from)) s.how = 'read' }, HELD_MS); return }
    const c = two(), q = s.o.at({ clientX: c.x, clientY: c.y } as PointerEvent); if (!q) return; s.from = q; s.far = c.d; s.calm = true; starts('pinch', '', c.x, c.y); try { for (const id of s.on.keys()) host.setPointerCapture(id) } catch { /* a finger is gone */ }
  };
  const move = (e: PointerEvent) => {
    const f = s.on.get(e.pointerId); if (!f) return; f.x = e.clientX; f.y = e.clientY;
    if (s.how === 'wait') {
      const dx = f.x - s.x, dy = f.y - s.y; if (Math.hypot(dx, dy) < SLIDE) return; clearTimeout(s.held);
      if (s.ax && Math.abs(dy) >= Math.abs(dx)) { try { host.setPointerCapture(e.pointerId) } catch { /* the finger is gone */ } s.o.byHand?.(); starts('move', s.ax, f.x, f.y); return }
      if (Math.abs(dy) > Math.abs(dx)) { s.how = 'none'; return }        // the page's scroll: the browser takes it from here
      const as = s.o.slide(...s.from); try { host.setPointerCapture(e.pointerId) } catch { /* the finger is gone */ }
      if (as === null) s.how = 'read'; else starts('move', as, f.x, f.y);
    }
    if (s.how === 'read') { const p = s.o.at(e); if (p) s.o.read(...p, true) } else if (s.how === 'move') { track(s, f.x, f.y); s.o.move(s.as, f.x - s.x, f.y - s.y) } else if (s.how === 'pinch' && s.on.size === 2) { const c = two(); s.o.pinch(s.far / c.d, ...s.from, c.x - s.x, c.y - s.y) }
  };
  const up = (e: PointerEvent) => {
    if (!s.on.delete(e.pointerId)) return; clearTimeout(s.held); const was = s.how, off = e.type !== 'pointerup';
    if (was === 'pinch' && s.on.size === 1) { const [f] = s.on.values(); starts('move', s.o.slide(...s.from) ?? '', f.x, f.y); return }        // one finger lifted: the other goes on
    s.how = 'none'; if (!off && Math.hypot(e.clientX - s.x, e.clientY - s.y) < SLIDE && (was === 'wait' || was === 'read')) { TAP = { at: performance.now(), x: s.x, y: s.y }; s.o.read(...s.from);
      if (host.__onAxis?.(e)) { const t = performance.now(), twice = t - s.axTap < TAPS_MS; s.axTap = twice ? -Infinity : t; if (twice) host.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true, clientX: e.clientX, clientY: e.clientY })) } }
    if (was === 'move' && !off && !s.calm && thrown(s)) glideThrow(host, s.as === 'pan' ? s.vx || 0 : 0, s.as === 'pan' ? s.vy || 0 : 0); if (was === 'move' || was === 'pinch') rests();
  };
  host.addEventListener('pointerdown', down); host.addEventListener('pointermove', move); host.addEventListener('pointerup', up); host.addEventListener('pointercancel', up);
  /* along a value axis: the browser is told at every move that it is no scroll, before it takes the finger away. Told from the very element the finger was laid on: the chart
     is drawn again at each move, that element is then in no document any more, and its touches reach nobody above it */
  const mine = (e: TouchEvent) => { const t = e.touches[0]; if (s.ax && e.cancelable && e.touches.length === 1 && (s.how === 'move' || s.how === 'wait' && Math.abs(t.clientY - s.y) >= Math.abs(t.clientX - s.x))) e.preventDefault() };
  host.addEventListener('touchstart', e => { const at = e.target; if (s.ax && at && !(at as any).__axis) { (at as any).__axis = true; at.addEventListener('touchmove', mine as EventListener, { passive: false }) } }, { passive: true });
  host.addEventListener('touchmove', () => {}, { passive: false });      // so that a touch here waits for an answer at all
  host.addEventListener('click', () => tappedHere(host));
}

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
      in di area tersebut"): Ctrl (⌘ on a Mac) + a left drag draws a box (`.zbox`) and zooms both axes to it on release.
      On for every scatter since C15 (smooth, the user 2026-12-13 "2A"); false turns it off */
  box?: boolean;
  /** the Reset button in the band above the plot (its corner holds a label); inside the corner by default */
  resetAbove?: boolean;
  /** the default view (Reset, a double-click on an axis); F is then the limits an axis may be stretched to (both ways) */
  home?: Win;
  /** a zoom, a box, a double-click and Reset glide this many ms along easeOut (opsi B: EASE_MS); without it they chase (C15) */
  ease?: number;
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
/** a drag that pans or stretches a chart never paints the page's text selection over its axis words (EXEC-REFINE-23DEC D12: two
    axis labels of the panel's Broker inventory chart turned blue after a drag) */
const noSelect = (host: HTMLElement) => { host.style.userSelect = 'none'; host.style.setProperty('-webkit-user-select', 'none') };
/** binds the gestures of a scatter to its box (call after every full drawing of the card; the window lives in `z`) */
export function scatterZoom(host: Host, o: ScatterBind) {
  noSelect(host);
  // UD188: without its own default view the full window is the default and the limits are three spans beyond it either way
  const z = o.z, H = o.home || { ...o.F }, F = o.home ? o.F : widenWin(o.F), rs = resetButton(host, o.reset), boxOn = o.box !== false;
  const atHome = () => Math.abs(z.x0 - H.x0) < 1e-9 && Math.abs(z.x1 - H.x1) < 1e-9 && Math.abs(z.y0 - H.y0) < 1e-9 && Math.abs(z.y1 - H.y1) < 1e-9;
  const zone = (mx: number, my: number) => { const p = o.plot(); return mx < p.L && my >= p.T && my <= p.B ? 'y' : my > p.B && mx >= p.L && mx <= p.R ? 'x' : mx >= p.L && mx <= p.R && my >= p.T && my <= p.B ? 'plot' : null };
  const sync = () => { hideOf(rs, atHome()); placeReset(host, o.svg(), o.plot(), rs, o.resetAbove); if (!drag) cursorOf(host, atHome() ? 'crosshair' : 'grab') };   // a drag keeps its own cursor (it flipped grab/grabbing each move)
  const setWin = (x0: number, x1: number, y0: number, y1: number) => { [z.x0, z.x1] = clampWin(x0, x1, F.x0, F.x1); [z.y0, z.y1] = clampWin(y0, y1, F.y0, F.y1); o.paint(); sync() };
  /* C15: the window glides to a zoom, a box or a reset, and a throw glides on (one glide per host, across redrawings; a new
     window object, e.g. new data, stops the old glide) */
  const clampW = (w: Win): Win => { const [x0, x1] = clampWin(w.x0, w.x1, F.x0, F.x1), [y0, y1] = clampWin(w.y0, w.y1, F.y0, F.y1); return { x0, x1, y0, y1 } };
  const gl = glideOf(host); if (gl.ref !== z) { glideStop(host); gl.ref = z } own(gl, z); gl.ease = o.ease || 0;
  gl.z = () => z as unknown as Wd; gl.frame = () => { o.paint(); hideOf(rs, atHome()); placeReset(host, o.svg(), o.plot(), rs, o.resetAbove) };   // the cursor stays the pointer's (an axis' resize cursor)
  gl.pan = (dx, dy) => { const p = o.plot(), iw = p.R - p.L, ih = p.B - p.T, shx = -(dx / iw) * (z.x1 - z.x0), shy = (dy / ih) * (z.y1 - z.y0);
    [z.x0, z.x1] = clampWin(z.x0 + shx, z.x1 + shx, F.x0, F.x1); [z.y0, z.y1] = clampWin(z.y0 + shy, z.y1 + shy, F.y0, F.y1) };
  const goTo = (w: Win) => glideTo(host, clampW(w) as unknown as Wd);
  let drag: { mode: string; x: number; y: number; V: Win; moved: boolean; id: number; sx?: number; sy?: number; vx?: number; vy?: number; lx?: number; ly?: number; lt?: number } | null = null;
  const move = (e: MouseEvent) => {
    const sv = o.svg(); if (!sv || drag) return;
    const [mx, my] = at(sv, e), zn = zone(mx, my);
    if (zn !== 'plot') { o.leave(); cursorOf(host, zn === 'y' ? 'ns-resize' : zn === 'x' ? 'ew-resize' : ''); return }
    cursorOf(host, o.hover(mx, my) ? 'pointer' : atHome() || (boxOn && (e.ctrlKey || e.metaKey)) ? 'crosshair' : 'grab');
  };
  /* the box of a Ctrl/⌘ drag (o.box): a div over the plot, placed in the host's px from the svg's */
  let boxEl: HTMLDivElement | null = null;
  const boxAt = (sv: SVGSVGElement, a: [number, number], b: [number, number]) => {
    const p = o.plot(), h = host.getBoundingClientRect(), s = sv.getBoundingClientRect();
    const cx = (v: number) => Math.max(p.L, Math.min(p.R, v)), cy = (v: number) => Math.max(p.T, Math.min(p.B, v));
    const l = cx(Math.min(a[0], b[0])), r = cx(Math.max(a[0], b[0])), t = cy(Math.min(a[1], b[1])), bt = cy(Math.max(a[1], b[1]));
    if (!boxEl) boxEl = boxDiv(host);
    Object.assign(boxEl.style, { left: s.left - h.left + l + 'px', top: s.top - h.top + t + 'px', width: r - l + 'px', height: bt - t + 'px' });
  };
  const boxGone = () => { boxEl?.remove(); boxEl = null };
  host.__onAxis = e => { const sv = o.svg(); if (!sv) return false; const zn = zone(...at(sv, e)); return zn === 'x' || zn === 'y' };
  host.onmousemove = move;
  host.onpointerleave = e => { if (!drag && isMouse(e)) o.leave() };     // a finger's lift is no leave: the tapped crosshair stays
  host.onwheel = e => {
    const sv = o.svg(); if (!sv) return;
    e.preventDefault(); e.stopPropagation();
    const [mx, my] = at(sv, e), p = o.plot(), rx = Math.max(0, Math.min(1, (mx - p.L) / (p.R - p.L))), ry = Math.max(0, Math.min(1, (my - p.T) / (p.B - p.T)));
    // C15: each turn adds to where the glide is going, so a fast wheel zooms as far as its turns, never in steps
    const base = (glideTarget(host) as unknown as Win | null) || { ...z };
    goTo(scatterWheel(base, F, wheelZoom(e), rx, ry, H)); move(e);
  };
  host.onpointerdown = e => {
    host.__noClick = false; const sv = o.svg(); if (!sv) return;
    if (!isMouse(e)) return;                              // `fingers` below
    if (e.button !== 0) return;
    glideStop(host);                                       // a press holds the view where it is
    const [px, py] = at(sv, e), zn = zone(px, py);
    if (zn === 'y' || zn === 'x') { drag = { mode: zn, x: e.clientX, y: e.clientY, V: { ...z }, moved: false, id: e.pointerId }; o.leave(); return }
    // a box at any zoom, the full view included (the page's text is not selected meanwhile)
    if (zn === 'plot' && boxOn && (e.ctrlKey || e.metaKey)) { e.preventDefault(); drag = { mode: 'box', x: e.clientX, y: e.clientY, V: { ...z }, moved: false, id: e.pointerId, sx: px, sy: py }; o.leave(); return }
    if (zn !== 'plot' || atHome()) return;
    drag = { mode: 'pan', x: e.clientX, y: e.clientY, V: { ...z }, moved: false, id: e.pointerId }; o.leave();
  };
  /** the window `W` with one axis stretched around its middle: down widens the values, left the other axis (C4) */
  const stretch = (W: Win, a: string, dx: number, dy: number) => { const y = a === 'y', [w0, w1, f0, f1, h0, h1] = y ? [W.y0, W.y1, F.y0, F.y1, H.y0, H.y1] : [W.x0, W.x1, F.x0, F.x1, H.x0, H.x1];
    const c = (w0 + w1) / 2, ns = Math.max((h1 - h0) * 0.03, Math.min(f1 - f0, (w1 - w0) * Math.exp((y ? dy : -dx) / 120))); if (y) setWin(W.x0, W.x1, c - ns / 2, c + ns / 2); else setWin(c - ns / 2, c + ns / 2, W.y0, W.y1) };
  host.onpointermove = e => {
    if (!drag || !isMouse(e)) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.abs(dx) < 3 && Math.abs(dy) < 3) return;
    if (!drag.moved) { drag.moved = true; host.dataset.drag = '1'; try { host.setPointerCapture(drag.id) } catch { /* the pointer is gone */ } }
    const V = drag.V, p = o.plot(), iw = p.R - p.L, ih = p.B - p.T;
    if (drag.mode === 'box') { const sv = o.svg(); if (sv) boxAt(sv, [drag.sx as number, drag.sy as number], at(sv, e)); cursorOf(host, 'crosshair'); return }
    if (drag.mode === 'y' || drag.mode === 'x') { stretch(V, drag.mode, dx, dy); cursorOf(host, drag.mode === 'y' ? 'ns-resize' : 'ew-resize'); return }
    const shx = -(dx / iw) * (V.x1 - V.x0), shy = (dy / ih) * (V.y1 - V.y0);
    track(drag, e.clientX, e.clientY);
    setWin(V.x0 + shx, V.x1 + shx, V.y0 + shy, V.y1 + shy); cursorOf(host, 'grabbing');
  };
  const end = (e?: PointerEvent) => {
    if (!drag) return; const d = drag, moved = d.moved; try { host.releasePointerCapture(d.id) } catch { /* released */ } drag = null; cursorOf(host, ''); if (moved) host.__noClick = true;
    if (d.mode === 'pan' && moved && e?.type === 'pointerup' && thrown(d)) glideThrow(host, d.vx || 0, d.vy || 0);   // C15: a throw glides on
    // SMOOTH-SCATTER-PERF (the user 2026-12-14: "belum works"): the drag's end, for a chart that leaves its overlay as it is while
    // the view moves (sector/src/scat.ts putSvg); a throw's glide ends with 'glideend'
    if (moved) { delete host.dataset.drag; host.dispatchEvent(new Event('dragend', { bubbles: true })) }
    if (d.mode !== 'box') return;
    boxGone();
    const sv = o.svg(); if (!sv || !moved || !e || e.type !== 'pointerup') return;     // a cancel keeps the view
    const [bx, by] = at(sv, e), w = scatterBox(z, F, o.plot(), d.sx as number, d.sy as number, bx, by, H);
    if (w) goTo(w);
  };
  host.onpointerup = end; host.onpointercancel = end; host.onlostpointercapture = () => end();
  host.ondblclick = e => { const sv = o.svg(); if (!sv) return; const zn = zone(...at(sv, e)), b = (glideTarget(host) as unknown as Win | null) || z;
    if (zn === 'y') goTo({ x0: b.x0, x1: b.x1, y0: H.y0, y1: H.y1 }); else if (zn === 'x') goTo({ x0: H.x0, x1: H.x1, y0: b.y0, y1: b.y1 }) };
  let V0: Win = { ...z }; const shift = (w: Win, dx: number, dy: number) => { const p = o.plot(), sx = -(dx / (p.R - p.L)) * (w.x1 - w.x0), sy = (dy / (p.B - p.T)) * (w.y1 - w.y0); setWin(w.x0 + sx, w.x1 + sx, w.y0 + sy, w.y1 + sy) };
  fingers(host, {
    at: e => { const sv = o.svg(); return sv ? at(sv, e) : null }, slide: (mx, my) => { const zn = zone(mx, my); return zn === 'x' ? 'x' : zn === 'plot' && !atHome() ? 'pan' : null }, axis: (mx, my) => (zone(mx, my) === 'y' ? 'y' : null), read: (mx, my, held) => { const at = held ? inside(o.plot(), mx, my) : [mx, my] as const, on = zone(...at) === 'plot'; if (on) o.hover(...at); else o.leave(); return on }, leave: () => o.leave(), begin: () => { V0 = { ...z } }, move: (as, dx, dy) => { if (as === 'x' || as === 'y') stretch(V0, as, dx, dy); else if (as) shift(V0, dx, dy) },
    pinch: (f, mx, my, dx, dy) => { const p = o.plot(); shift(scatterWheel(V0, F, f, Math.max(0, Math.min(1, (mx - p.L) / (p.R - p.L))), Math.max(0, Math.min(1, (my - p.T) / (p.B - p.T))), H), dx, dy) },
  });
  rs.onclick = e => { e.stopPropagation(); goTo({ ...H }) };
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
  /** what Reset does; every axis to its full window by default. A window returned (EXEC-CHART-PATTERNS F3, Pattern Scan:
      the chart's own default view) is where Reset glides to (C15), each axis kept inside its limits; nothing returned:
      the chart moved itself (as before) */
  toDefault?(): void | DWin;
  /** EXEC-CHART-PATTERNS F3 (the user 2026-12-17: "pure kayak di bagian terminal"): the dates' right end is open, as the
      Terminal's main chart: a pan, a throw, a wheel or a box may move the view right past F.x1 into empty sessions without
      end while at least `keep` (3) sessions of the data, its indices up to `last`, stay in view; F.x1 - F.x0 is then the
      widest span (clampOpenRight). Off by default: every other chart keeps its dates inside F */
  openRight?: { last: number; keep?: number };
  reset: string;
  /** EXEC-CHART-PATTERNS PS-R4 (CP64, the user 2026-12-18: "Pattern Scan saja"): false draws no reset control (`reset`
      is then unused); the chart offers the reset elsewhere (Pattern Scan: its right-click menu, Alt+R, 0) and calls
      zoomReset(host), which does what the control's click does. Every other chart keeps its control (the default) */
  resetControl?: boolean;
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
  /** the chart fits its value axes to the dates in view now (an automatic axis, until a person stretches it): a wheel, a move
      or a throw then changes the dates alone. A gesture carried the axis of its first frame along, so the axis read as
      stretched and the lines ran out of the plot (ERRORS M1021, KS-04) */
  autoY?(): boolean;
  /** a finger begins to stretch a value axis: a chart that keeps an automatic axis of its own ends it here and holds the range drawn (what its own press of the mouse does) */
  byHand?(): void;
  /** a Ctrl box chosen, before the view goes there: a chart whose value axis is told from the dates in view (or whose lines
      count from the view's first date) says the box's values in the new view's terms */
  boxed?(w: DWin): void;
}
/** binds the gestures of a date chart to its box (once per drawing of the card; the drawing may come later) */
export function dateZoom(host: Host, o: DateBind) {
  noSelect(host);
  const rs = o.resetControl === false ? null : resetButton(host, o.reset);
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
  /* `w` the window changed: the drawn one (v.z) by default, or a target a glide goes to (C15) */
  const set = (a: Ax, v0: number, v1: number, w?: DWin) => { const v = V(); if (!v) return; const [l0, l1] = lim(v, a), t = (w || v.z) as any;
    // EXEC-CHART-PATTERNS F3: an open right edge (o.openRight) keeps the span and the first sessions of the data in view only
    const [p, q] = a === 'x' && o.openRight ? clampOpenRight(v0, v1, l0, l1 - l0, o.openRight.last, o.openRight.keep ?? 3) : clampWin(v0, v1, l0, l1);
    t[a + '0'] = p; t[a + '1'] = q };
  /** the narrowest span of an axis: 3 % of the default view's (CHART_INTERACTIONS.md C2), or the chart's own minimum when larger */
  const minSp = (v: { F: DWin }, a: Ax) => { const fs = sp(v.F, a), hs = o.home ? sp(o.home(), a) : fs; return Math.min(fs, Math.max(hs * 0.03, (o.min && o.min[a]) || 0)) };
  const zoomAx = (a: Ax, f: number, av: number, fr: number, w?: DWin) => {
    const v = V(); if (!v) return; const [l0, l1] = lim(v, a), ns = Math.max(minSp(v, a), Math.min(l1 - l0, sp(w || v.z, a) * f));
    set(a, av - ns * fr, av + ns * (1 - fr), w);
  };
  /* at the default view: with o.home, every axis at least as wide as F (as before); without, every axis on F exactly (an axis
     stretched wider than its data is not the default: Reset shows and the plot pans) */
  const full = () => { const v = V(); return !v || (o.home ? isFullDate(v.z, v.F) : AXES.every(a => g0(v.F, a) === undefined || (Math.abs((g0(v.z, a) as number) - (g0(v.F, a) as number)) < 1e-9 && Math.abs((g1(v.z, a) as number) - (g1(v.F, a) as number)) < 1e-9))) };
  const atDefault = () => (o.atDefault ? o.atDefault() : full());
  const sync = () => { if (rs) hideOf(rs, atDefault()); placeReset(host, o.svg(), o.plot(), rs, o.resetAbove) };
  const upd = () => { o.paint(); sync(); o.commit?.() };
  /* C15: the window glides to a zoom, a box, a reset or a double-click, and a throw glides on (one glide per host, across
     redrawings; a new window object, e.g. new data, stops the old glide) */
  const gl = glideOf(host), z0 = V()?.z; if (z0 && gl.ref !== z0) { glideStop(host); gl.ref = z0 } own(gl, z0);
  gl.z = () => { const v = V(); if (v && gl.ref !== v.z) { gl.ref = v.z; gl.tgt = null; gl.vx = gl.vy = 0; own(gl, v.z) } return (v?.z as unknown as Wd) || null };
  gl.frame = upd;
  const vals = (): Ax[] => (o.autoY?.() ? [] : ['y', 'r']);              // the value axes a move carries
  gl.pan = (dx, dy) => { const v = V(); if (!v) return; const p = o.plot(), iw = p.R - p.L, ih = p.B - p.T, z = v.z, sx = (dx / iw) * (z.x1 - z.x0);
    set('x', z.x0 - sx, z.x1 - sx);
    vals().forEach(a => { if (g0(v.F, a) === undefined) return; const sy = (dy / ih) * ((g1(z, a) as number) - (g0(z, a) as number)); set(a, (g0(z, a) as number) + sy, (g1(z, a) as number) + sy) }) };
  /** the target of a gesture: where the glide is going, else the window on screen */
  const base = (): DWin | null => { const v = V(); if (!v) return null; const t = glideTarget(host) as unknown as DWin | null; return t && gl.ref === v.z ? { ...v.z, ...t } : { ...v.z } };
  let drag: { m: string; x: number; y: number; V: DWin; moved: boolean; id: number; mx?: number; sx?: number; sy?: number; esc?: (e: KeyboardEvent) => void; vx?: number; vy?: number; lx?: number; ly?: number; lt?: number } | null = null, inPlot = false;
  let boxEl: HTMLDivElement | null = null;
  const boxAt = (sv: SVGSVGElement, a: [number, number], b: [number, number]) => {
    const p = o.plot(), h = host.getBoundingClientRect(), s2 = sv.getBoundingClientRect();
    const cx = (q: number) => Math.max(p.L, Math.min(p.R, q)), cy = (q: number) => Math.max(p.T, Math.min(p.B, q));
    const l = cx(Math.min(a[0], b[0])), r = cx(Math.max(a[0], b[0])), t = cy(Math.min(a[1], b[1])), bt = cy(Math.max(a[1], b[1]));
    if (!boxEl) boxEl = boxDiv(host);
    Object.assign(boxEl.style, { left: s2.left - h.left + l + 'px', top: s2.top - h.top + t + 'px', width: r - l + 'px', height: bt - t + 'px' });
  };
  /** the window of a Ctrl box (svg px of its corners): its dates and its values on every value axis, at least the narrowest spans */
  const boxWin = (ax: number, ay: number, bx: number, by: number): DWin | null => {
    const v = V(); if (!v) return null; const p = o.plot(), z = v.z;
    const cx = (q: number) => Math.max(p.L, Math.min(p.R, q)), cy = (q: number) => Math.max(p.T, Math.min(p.B, q));
    const l = cx(Math.min(ax, bx)), r = cx(Math.max(ax, bx)), t = cy(Math.min(ay, by)), b = cy(Math.max(ay, by));
    if (r - l < 8 || b - t < 8) return null;
    const w: DWin = { ...z }, fx = (q: number) => z.x0 + (q - p.L) / (p.R - p.L) * (z.x1 - z.x0);
    const fit = (a: Ax, lo: number, hi: number) => { const mn = minSp(v, a), c = (lo + hi) / 2; if (hi - lo < mn) { lo = c - mn / 2; hi = c + mn / 2 } set(a, lo, hi, w) };
    fit('x', fx(l), fx(r));
    (['y', 'r'] as Ax[]).forEach(a => { if (g0(v.F, a) === undefined) return; const a0 = g0(z, a) as number, a1 = g1(z, a) as number, fy = (q: number) => a1 - (q - p.T) / (p.B - p.T) * (a1 - a0); fit(a, fy(b), fy(t)) });
    return w;
  };
  const out = () => { if (inPlot) { inPlot = false; o.leave() } };
  const cur = (mx: number, my: number) => { const c = o.hover(mx, my); cursorOf(host, c || (o.gestures === false || o.pick || full() ? 'crosshair' : 'grab')) };
  host.onmousemove = e => {
    const sv = o.svg(); if (drag || !sv) return; const [mx, my] = at(sv, e), zn = zone(mx, my);
    if (zn !== 'plot') { out(); cursorOf(host, o.gestures === false ? '' : zn === 'y' || zn === 'r' ? 'ns-resize' : zn === 'x' ? 'ew-resize' : ''); return }
    inPlot = true; cur(mx, my);
  };
  host.onpointerleave = e => { if (!drag && isMouse(e)) out() };     // a finger's lift is no leave: the tapped crosshair stays
  host.__onAxis = e => { const sv = o.svg(); if (!sv) return false; const zn = zone(...at(sv, e)); return zn === 'x' || zn === 'y' || zn === 'r' };
  guardClick(host);
  const tap = (e: PointerEvent) => { const sv = o.svg(); if (!sv) return; const [mx, my] = at(sv, e); if (zone(mx, my) === 'plot') { inPlot = true; o.hover(mx, my) } else out() };
  (host as any).__zoomSync = sync;
  if (o.gestures === false) { host.onpointerdown = host.onpointermove = e => { if (!isMouse(e)) tap(e) }; sync(); return }        // a still picture: a finger reads it
  host.onwheel = e => {
    const sv = o.svg(), v = V(); if (!sv || !v) return; const [mx, my] = at(sv, e); if (!zone(mx, my)) return;
    e.preventDefault(); e.stopPropagation();
    // C15: each turn adds to where the glide is going (a fast wheel zooms as far as its turns, never in steps)
    const w = base() as DWin, p = o.plot();
    if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) { const st = wheelPx(e) * sp(w, 'x') / Math.max(1, p.R - p.L); set('x', w.x0 + st, w.x1 + st, w) }
    else { const fr = Math.max(0, Math.min(1, (mx - p.L) / (p.R - p.L))); zoomAx('x', wheelZoom(e), w.x0 + sp(w, 'x') * fr, fr, w) }
    glideTo(host, (o.autoY?.() ? { x0: w.x0, x1: w.x1 } : w) as unknown as Wd);
    if (zone(mx, my) === 'plot') { inPlot = true; cur(mx, my) }
  };
  host.onpointerdown = e => {
    host.__noClick = false; const sv = o.svg(), v = V(); if (!sv || !v) return;
    if (!isMouse(e)) return;                               // `fingers` below
    if (e.button !== 0) return;
    const [px, py] = at(sv, e), zn = zone(px, py); if (!zn) return;
    glideStop(host);                                       // a press holds the view where it is
    if (zn === 'plot' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); drag = { m: 'box', x: e.clientX, y: e.clientY, V: { ...v.z }, moved: false, id: e.pointerId, sx: px, sy: py }; out(); return }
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
  /** the view a gesture started from, and it moved by so many px since: the dates, and the value axes that are not automatic */
  const back = (v: { z: DWin }, W0: DWin) => { Object.assign(v.z, o.autoY?.() ? { x0: W0.x0, x1: W0.x1 } : W0) };
  const shift = (v: { F: DWin }, W0: DWin, dx: number, dy: number) => {
    const p = o.plot(), sx = (dx / (p.R - p.L)) * (W0.x1 - W0.x0); set('x', W0.x0 - sx, W0.x1 - sx);
    vals().forEach(a => { if (g0(v.F, a) === undefined) return; const sy = (dy / (p.B - p.T)) * ((g1(W0, a) as number) - (g0(W0, a) as number)); set(a, (g0(W0, a) as number) + sy, (g1(W0, a) as number) + sy) });
  };
  host.onpointermove = e => {
    const v = V(); if (!drag || !v || !isMouse(e)) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.abs(dx) < 3 && Math.abs(dy) < 3) return;
    if (drag.m === 'pick') {
      if (!drag.moved) { drag.moved = true; try { host.setPointerCapture(drag.id) } catch { /* gone */ } }
      const sv = o.svg(); if (!sv) return; const [mx, my] = at(sv, e), p = o.plot(); drag.mx = Math.max(p.L, Math.min(p.R, mx)); inPlot = true; o.pick!.move(drag.mx, Math.max(p.T, Math.min(p.B, my))); return;
    }
    if (!drag.moved) { drag.moved = true; try { host.setPointerCapture(drag.id) } catch { /* gone */ } out() }
    if (drag.m === 'box') { const sv = o.svg(); if (sv) boxAt(sv, [drag.sx as number, drag.sy as number], at(sv, e)); cursorOf(host, 'crosshair'); return }
    const W0 = drag.V; back(v, W0);
    if (drag.m === 'y' || drag.m === 'r') { const a = drag.m as Ax; zoomAx(a, Math.exp(dy / 120), ((g0(W0, a) as number) + (g1(W0, a) as number)) / 2, 0.5); cursorOf(host, 'ns-resize') }
    else if (drag.m === 'x') { zoomAx('x', Math.exp(-dx / 120), (W0.x0 + W0.x1) / 2, 0.5); cursorOf(host, 'ew-resize') }
    else { shift(v, W0, dx, dy); track(drag, e.clientX, e.clientY); cursorOf(host, 'grabbing') }
    upd();
  };
  const end = (e?: PointerEvent) => { if (!drag) return; const d = drag, mv = d.moved; drag = null; try { host.releasePointerCapture(d.id) } catch { /* released */ } cursorOf(host, ''); if (mv) host.__noClick = true;
    if (d.m === 'pan' && mv && e?.type === 'pointerup' && thrown(d)) glideThrow(host, d.vx || 0, d.vy || 0);   // C15: a throw glides on
    if (d.m === 'box') { boxEl?.remove(); boxEl = null; const sv = o.svg(); if (sv && mv && e?.type === 'pointerup') { const [bx, by] = at(sv, e), w = boxWin(d.sx as number, d.sy as number, bx, by); if (w) { o.boxed?.(w); glideTo(host, w as unknown as Wd) } } }
    if (d.m === 'pick') { if (d.esc) document.removeEventListener('keydown', d.esc, true); if (mv) o.pick!.end(d.mx as number) } };
  host.onpointerup = end; host.onpointercancel = end; host.onlostpointercapture = () => end();
  host.ondblclick = e => { const sv = o.svg(), v = V(); if (!sv || !v) return; const zn = zone(...at(sv, e)); const Hm = o.home ? o.home() : v.F;
    if (zn && zn !== 'plot') { const w = base() as DWin; set(zn as Ax, g0(Hm, zn as Ax) as number, g1(Hm, zn as Ax) as number, w); glideTo(host, w as unknown as Wd) } };
  let V0: DWin | null = null; fingers(host, {
    at: e => { const sv = o.svg(); return sv && V() ? at(sv, e) : null }, slide: (mx, my) => { const zn = zone(mx, my); return zn === 'x' ? 'x' : zn === 'plot' && !full() ? 'pan' : null },
    axis: (mx, my) => { const zn = zone(mx, my); return zn === 'y' || zn === 'r' ? zn : null }, byHand: () => o.byHand?.(),
    read: (mx, my, held) => { const at = held ? inside(o.plot(), mx, my) : [mx, my] as const; inPlot = zone(...at) === 'plot'; if (inPlot) o.hover(...at); else o.leave(); return inPlot }, leave: () => { inPlot = false; o.leave() }, begin: () => { const v = V(); V0 = v && { ...v.z } },
    move: (as, dx, dy) => { const v = V(); if (!v || !V0 || !as) return; back(v, V0); if (as === 'pan') shift(v, V0, dx, dy); else zoomAx(as as Ax, Math.exp((as === 'x' ? -dx : dy) / 120), ((g0(V0, as as Ax) as number) + (g1(V0, as as Ax) as number)) / 2, 0.5); upd() },
    /* as the wheel: the dates alone, and the one between the fingers stays between them */
    pinch: (f, mx, _my, dx) => { const v = V(); if (!v || !V0) return; back(v, V0); const p = o.plot(), of = (x: number) => Math.max(0, Math.min(1, (x - p.L) / (p.R - p.L))), [l0, l1] = lim(v, 'x'), n0 = sp(V0, 'x'), ns = Math.max(minSp(v, 'x'), Math.min(l1 - l0, n0 * f)), av = V0.x0 + n0 * of(mx), fr = of(mx + dx); set('x', av - ns * fr, av + ns * (1 - fr)); upd() },
  });
  const resetNow = () => { const v = V(); if (!v) return;
    if (o.toDefault) { glideStop(host); const h = o.toDefault(); if (!h) return;
      // a window returned: Reset glides there (C15), each axis kept inside its limits
      const w = { ...v.z }; AXES.forEach(a => { if (g0(v.F, a) !== undefined && g0(h, a) !== undefined) set(a, g0(h, a) as number, g1(h, a) as number, w) }); glideTo(host, w as unknown as Wd); return }
    const w = { ...v.z }; AXES.forEach(a => { if (g0(v.F, a) !== undefined) set(a, g0(v.F, a) as number, g1(v.F, a) as number, w) }); glideTo(host, w as unknown as Wd) };
  if (rs) rs.onclick = e => { e.stopPropagation(); resetNow() };
  (host as any).__zoomReset = resetNow;
  (host as any).__zoomShift = (d: number) => { for (const w of [drag?.V, V0, gl.tgt, gl.from] as ({ x0?: number; x1?: number } | null | undefined)[]) if (w && w.x0 !== undefined && w.x1 !== undefined) { w.x0 += d; w.x1 += d } };
  sync();
}
/** the dates of a date chart got other places (its data begins `d` places later or earlier): a drag, a finger or a glide under way goes on from where it stands, not from the place it began at (ERRORS M1940) */
export const zoomShift = (host: HTMLElement, d: number) => (host as any).__zoomShift?.(d);
/** after a chart drew itself outside a gesture (its first drawing, a highlight), the Reset button follows the window */
/** ends a glide where it is: a page's own keys start from the view that is drawn, as a press of the pointer does */
export const viewStop = (host: HTMLElement) => glideStop(host);
export const zoomSync = (host: HTMLElement) => (host as any).__zoomSync?.();
/** what the reset control's click does (C5, gliding back, C15), for a chart that offers it elsewhere (`resetControl: false`) */
export const zoomReset = (host: HTMLElement) => (host as any).__zoomReset?.();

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
  const sync = () => { const v = el.__sb!.view(), tw = el.clientWidth; if (!v || !tw) { hideOf(el, !v); return } hideOf(el, false);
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
