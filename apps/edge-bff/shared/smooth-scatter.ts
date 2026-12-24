/* EXEC-SMOOTH-SCATTER (opsi B; the user 2026-12-13: "Catat kita akan pakai opsi B ya untuk scatterplot", the targets "ok catat
   dulu", go 2026-12-14 "Sync with main, proceed."): a scatter drawn on a canvas, for the eight scatters of the target list
   (EXEC.md). What it adds to the shared gestures (chart-zoom.ts scatterZoom with `ease: EASE_MS`):
   - the grid moves with the points and an axis' numbers fade: a tick that comes into the set fades in, one that leaves fades
     out (each tick's alpha chases its goal with exp(-dt/140)), so a change of step never jumps;
   - the dots grow a little as the view zooms in (`ink.r`), capped;
   - the whole picture is one canvas under the chart's svg: the svg keeps only what a pointer, a keyboard or a screen reader
     reaches (the hover layer, the axis chips, a card's focusable dots) and draws nothing else.
   The chart draws through `Ink` for its window: the same function runs again for every frame of a glide (the binder's paint)
   and by itself while a fade still runs. Colours may be CSS (`var(--text)`, `color-mix(...)`): they are read once per theme. */
import { reducedMotion, type Plot, type Win } from './chart-zoom';

export type Align = 'start' | 'middle' | 'end';
export interface TextOpt {
  /** colour (CSS); font as "600 11px" (the page's family is added); anchor; halo width in px (the surface colour around the
      letters, as the svg's paint-order stroke); opacity; letter spacing in px */
  c?: string; font?: string; a?: Align; halo?: number; haloC?: string; op?: number; ls?: number;
  /** what the browser checks call it (Drawn) */
  tag?: string;
}
export interface AxisOpt {
  /** the ticks this window wants (the chart's own rule); their labels */
  ticks: number[]; fmt(v: number): string;
  /** the x axis: its labels' baseline (px); the y axis: its labels' right edge (px) */
  at: number;
  /** the grid line's colour (none without it), its dash, its span across the plot (default the plot) */
  grid?: string | null; dash?: number[]; span?: [number, number];
  /** the line at a tick of 0 (a base line) instead of the grid's colour; `noZero`: none there (the chart draws its own) */
  zero?: string; noZero?: boolean;
  /** a y label's baseline below its tick (default 3.5 px) */
  dy?: number;
  /** a short mark from the axis line, outward, px (rq's x axis) */
  mark?: [number, string];
  font?: string; c?: string;
  /** an x label's anchor (default middle) */
  align?(v: number): Align;
  /** a tick drawn only where this holds (its px) */
  keep?(px: number): boolean;
  /** only the grid or only the labels (a chart that clips its grid to the plot calls both; the fade steps once a frame) */
  part?: 'grid' | 'labels';
}
export interface Ink {
  ctx: CanvasRenderingContext2D; W: number; H: number; P: Plot; z: Win;
  X(v: number): number; Y(v: number): number;
  /** a dot's radius at this zoom: r × (zoom)^¼ of the default view, never past max(r, 7) (opsi B "titik membesar sedikit") */
  r(r: number): number;
  c(css: string): string;
  font(spec: string): string;
  textW(t: string, spec?: string): number;
  axis(a: 'x' | 'y', o: AxisOpt): void;
  /** draws inside the plot (or a box) only */
  clip(fn: () => void, b?: Plot, rx?: number): void;
  dot(x: number, y: number, r: number, o: { fill?: string; op?: number; stroke?: string; sw?: number; sop?: number; n?: string; tag?: string }): void;
  line(x1: number, y1: number, x2: number, y2: number, o: { c: string; w?: number; dash?: number[]; op?: number }): void;
  rect(x: number, y: number, w: number, h: number, o: { fill?: string; op?: number; stroke?: string; sw?: number; rx?: number }): void;
  /** `smooth`: a curve through the points (its tension divisor, 6 for Catmull-Rom; true = 6) */
  /** `n`: the item the line belongs to (a sector's tail: the browser checks read it from host.__drawn) */
  poly(pts: [number, number][], o: { c: string; w?: number; op?: number; smooth?: boolean | number; n?: string }): void;
  text(t: string, x: number, y: number, o?: TextOpt): void;
  /** the text rotated a quarter turn left around (x, y) (a y axis' title) */
  vtext(t: string, x: number, y: number, o?: TextOpt): void;
}
/** what the last frame drew, for the browser checks (a canvas has no elements to read): a tick is [value, label, opacity, px];
    a text keeps its canvas font and letter spacing (a check measures its box), `seq` the order things were drawn in */
export interface Drawn { dots: { x: number; y: number; r: number; fill: string; op: number; n?: string; tag?: string; seq: number }[]; /** the lines drawn (a tail), with their colour, width and opacity */ polys: { n?: string; c: string; w: number; op: number; seq: number }[]; texts: { t: string; x: number; y: number; a: Align; op: number; tag?: string; font: string; ls: number; seq: number }[]; ticks: { x: [number, string, number, number][]; y: [number, string, number, number][] } ; /** axis labels a hover chip covers: not painted (SECTOR-QA K6), listed for the checks */ covered?: { t: string; x: number; y: number; a: Align; font: string; ax: 'x' | 'y' }[] }

const FADE_TAU = 140;
const GROW_CAP = 7 / 3.4;

/* colours: a probe element resolves a CSS colour (a variable, color-mix) to what the canvas takes; kept per theme */
const COLS = new Map<string, string>();
let colKey = '', probe: HTMLElement | null = null;
function colour(css: string): string {
  const root = document.documentElement, key = root.className + '|' + (root.dataset.theme || '') + '|' + (root.style.colorScheme || '');
  if (key !== colKey) { COLS.clear(); colKey = key }
  let v = COLS.get(css); if (v) return v;
  if (!/var\(|color-mix|currentcolor/i.test(css)) { COLS.set(css, css); return css }
  if (!probe || !probe.isConnected) { probe = document.createElement('i'); probe.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;visibility:hidden'; document.body.appendChild(probe) }
  probe.style.color = ''; probe.style.color = css;
  v = getComputedStyle(probe).color || css; COLS.set(css, v); return v;
}
let family = '';
const famOf = (host: HTMLElement) => family || (family = getComputedStyle(host).fontFamily || 'Inter, system-ui, sans-serif');
let measure: CanvasRenderingContext2D | null = null;
/* SMOOTH-SCATTER-PERF: a text's width depends only on its font and its letters: measured once, not every frame of a glide
   (measuring every label and tick label each frame took a large part of a frame's script on a slow machine) */
const WIDTHS = new Map<string, number>();
export function widthOf(fontCss: string, t: string): number {
  const k = fontCss + '|' + t; let w = WIDTHS.get(k); if (w !== undefined) return w;
  if (!measure) measure = document.createElement('canvas').getContext('2d');
  const m = measure as CanvasRenderingContext2D; if (m.font !== fontCss) m.font = fontCss; w = m.measureText(t).width;
  if (WIDTHS.size > 20000) WIDTHS.clear(); WIDTHS.set(k, w); return w;
}

interface Layer {
  cv: HTMLCanvasElement; ctx: CanvasRenderingContext2D; W: number; H: number; dpr: number;
  fade: { x: Map<string, { v: number; a: number; on: boolean }>; y: Map<string, { v: number; a: number; on: boolean }> };
  last: number; lastZ: string; raf: number; fn: ((k: Ink) => void) | null; geo: { P: Plot; z: Win; home: Win } | null; moving: boolean;
  /* the hover layers' chips (axHover's 'axchips'), the tick labels' boxes of the last frame, and which of them the chips hide */
  chips: Map<object, { x: number; y: number; width: number; height: number; ax: string }[]>; boxes: { a: 'x' | 'y'; k: string; x0: number; y0: number; x1: number; y1: number }[]; hidSig: string;
}
const LAYERS = new WeakMap<HTMLElement, Layer>();
/** the host's picture is a canvas of this module (its svg is then an overlay of hit targets and the hover layer only) */
export const onCanvas = (host: HTMLElement) => { const L = LAYERS.get(host); return !!L && L.cv.parentElement === host };

/** the canvas of a host, made once and sized to (W, H) at the device's pixel ratio; placed at (left, top) in the host */
function layerOf(host: HTMLElement, W: number, H: number, left: number, top: number): Layer {
  let L = LAYERS.get(host);
  if (!L || !L.cv.isConnected || L.cv.parentElement !== host) {
    const cv = document.createElement('canvas'); cv.className = 'ssc'; cv.setAttribute('aria-hidden', 'true');
    cv.style.cssText = 'position:absolute;pointer-events:none';
    host.insertBefore(cv, host.firstChild);
    L = { cv, ctx: cv.getContext('2d') as CanvasRenderingContext2D, W: 0, H: 0, dpr: 0, fade: { x: new Map(), y: new Map() }, last: 0, lastZ: '', raf: 0, fn: null, geo: null, moving: false, chips: new Map(), boxes: [], hidSig: '' };
    LAYERS.set(host, L);
    /* C1 (SECTOR-QA-20261214 D-11): a tick label under an axis chip is left out while the chip shows; the canvas is drawn
       again only when the set of hidden labels changes */
    if (!(host as any).__axchips) {
      (host as any).__axchips = true;
      host.addEventListener('axchips', e => { const Lh = LAYERS.get(host); if (!Lh) return; const d = (e as CustomEvent).detail; if (d.rects.length) Lh.chips.set(d.layer, d.rects); else Lh.chips.delete(d.layer);
        const sig = hiddenSig(Lh); if (sig !== Lh.hidSig && Lh.fn && Lh.geo) paintLayer(host, Lh, false) });
    }
  }
  const dpr = window.devicePixelRatio || 1;
  if (L.W !== W || L.H !== H || L.dpr !== dpr) { L.cv.width = Math.round(W * dpr); L.cv.height = Math.round(H * dpr); L.cv.style.width = W + 'px'; L.cv.style.height = H + 'px'; L.W = W; L.H = H; L.dpr = dpr }
  L.cv.style.left = left + 'px'; L.cv.style.top = top + 'px';
  return L;
}

/** draws a scatter on its host's canvas for the window `z` (`home` the default view, for the dots' growth), lined up with
    the chart's svg `sv` (the overlay that keeps the pointer's and the keyboard's parts). `fn` draws; it runs again by itself
    while an axis' numbers still fade. Returns what it drew (for the browser checks: host.__drawn). */
export function smoothDraw(host: HTMLElement, sv: SVGSVGElement | null, W: number, H: number, P: Plot, z: Win, home: Win, fn: (k: Ink) => void): Drawn {
  let left = 0, top = 0;
  /* SMOOTH-SCATTER-PERF: the overlay's place in the host is read once per overlay and size, not every frame of a glide (two
     reads of the layout a frame made a slower machine drop frames) */
  const at0 = (host as any).__ovAt as { sv: SVGSVGElement; W: number; H: number; left: number; top: number } | undefined;
  if (sv && at0 && at0.sv === sv && at0.W === W && at0.H === H) { left = at0.left; top = at0.top }
  else if (sv) { const hb = host.getBoundingClientRect(), sb = sv.getBoundingClientRect(), sc = hb.width && host.offsetWidth ? hb.width / host.offsetWidth : 1;
    left = (sb.left - hb.left) / sc - host.clientLeft; top = (sb.top - hb.top) / sc - host.clientTop;
    // the overlay above the canvas: both positioned, the svg later in the box (the Reset button and a tip after both)
    if (getComputedStyle(sv).position === 'static') sv.style.position = 'relative';
    (host as any).__ovAt = { sv, W, H, left, top } }
  const L = layerOf(host, W, H, left, top);
  // the canvas just before the svg in the box, so the svg (and what follows it) paints over it
  if (sv && sv.parentElement === host && L.cv.nextSibling !== sv) host.insertBefore(L.cv, sv);
  L.fn = fn; L.geo = { P, z: { ...z }, home };
  return paintLayer(host, L, false);
}
/** the host's canvas drawn again with the same picture (a selection or a hover that the canvas shows), no fade step */
export function smoothRepaint(host: HTMLElement) { const L = LAYERS.get(host); if (L && L.fn && L.geo) paintLayer(host, L, false) }
/** the host's canvas removed (the chart shows no data) */
export function smoothClear(host: HTMLElement) { const L = LAYERS.get(host); if (L) { cancelAnimationFrame(L.raf); L.cv.remove(); LAYERS.delete(host) } }

const covered = (L: Layer, b: { a: 'x' | 'y'; x0: number; y0: number; x1: number; y1: number }) => {
  for (const rs of L.chips.values()) for (const r of rs) if ((r.ax === 'x') === (b.a === 'x') && b.x0 - 2 < r.x + r.width && b.x1 + 2 > r.x && b.y0 < r.y + r.height && b.y1 > r.y) return true;
  return false;
};
const hiddenSig = (L: Layer) => L.boxes.filter(b => covered(L, b)).map(b => b.a + b.k).join('|');
/* SECTOR-QA-20261214 (zoom_hover W4): a chart drawn again replaces its svg, and the old hover layer's "clear" no longer reaches
   the host (it bubbles from a detached svg): the chips of a layer that left the page are forgotten, so no label stays hidden
   under a chip nobody sees */
const prune = (L: Layer) => { for (const k of L.chips.keys()) if (!(k as Node).isConnected) L.chips.delete(k) };
function paintLayer(host: HTMLElement, L: Layer, self: boolean): Drawn {
  prune(L);
  const { P, home } = L.geo as { P: Plot; z: Win; home: Win }, z = (L.geo as { z: Win }).z, now = performance.now();
  const zk = `${z.x0}|${z.x1}|${z.y0}|${z.y1}`;
  /* the numbers fade only while the view moves (a glide, a drag, its fade's own frames): a drawing for new data or a
     selection, the first drawing and reduced motion put them in place at once */
  const moved = zk !== L.lastZ, cont = now - L.last < 250 || 'glide' in host.dataset;
  const fading = !reducedMotion() && (self || (moved && cont && L.lastZ !== ''));
  const dt = Math.min(64, Math.max(1, now - L.last));
  if (moved) L.lastZ = zk;
  L.last = now; L.moving = false; L.boxes = [];
  const ctx = L.ctx, fam = famOf(host);
  ctx.setTransform(L.dpr, 0, 0, L.dpr, 0, 0); ctx.clearRect(0, 0, L.W, L.H); ctx.globalAlpha = 1; ctx.setLineDash([]);
  const drawn: Drawn = { dots: [], polys: [], texts: [], ticks: { x: [], y: [] }, covered: [] };
  let seq = 0;      // the drawing order of the dots and texts (what lies over what)
  const X = (v: number) => P.L + ((v - z.x0) / (z.x1 - z.x0)) * (P.R - P.L), Y = (v: number) => P.T + (1 - (v - z.y0) / (z.y1 - z.y0)) * (P.B - P.T);
  const kz = Math.sqrt(Math.max(1e-9, ((home.x1 - home.x0) / Math.max(1e-12, z.x1 - z.x0)) * ((home.y1 - home.y0) / Math.max(1e-12, z.y1 - z.y0))));
  const g = Math.max(0.85, Math.min(GROW_CAP, Math.pow(kz, 0.25)));
  const font = (spec: string) => (/px\s*$/.test(spec.trim()) ? `${spec} ${fam}` : spec);
  const setText = (o: TextOpt) => { ctx.font = font(o.font || '10.5px'); ctx.textAlign = o.a === 'end' ? 'right' : o.a === 'middle' ? 'center' : 'left'; ctx.textBaseline = 'alphabetic'; (ctx as any).letterSpacing = (o.ls || 0) + 'px' };
  const text = (t: string, x: number, y: number, o: TextOpt = {}) => {
    if (!t) return; setText(o); const op = o.op ?? 1; ctx.globalAlpha = op;
    if (o.halo) { ctx.lineJoin = 'round'; ctx.lineWidth = o.halo; ctx.strokeStyle = colour(o.haloC || 'var(--surface)'); ctx.strokeText(t, x, y) }
    ctx.fillStyle = colour(o.c || 'var(--text-3)'); ctx.fillText(t, x, y); ctx.globalAlpha = 1;
    drawn.texts.push({ t, x, y, a: o.a || 'start', op, tag: o.tag, font: ctx.font, ls: o.ls || 0, seq: seq++ });
  };
  const stepped: Partial<Record<'x' | 'y', { v: number; a: number }[]>> = {};
  const fadeOf = (a: 'x' | 'y', want: number[]) => {
    const got = stepped[a]; if (got) return got;
    const F = L.fade[a], keys = new Set<string>();
    for (const v of want) { const k = (+v.toPrecision(10)).toString(); keys.add(k); const e = F.get(k); if (e) { e.on = true; e.v = v } else F.set(k, { v, a: fading ? 0 : 1, on: true }) }
    for (const [k, e] of F) { if (!keys.has(k)) e.on = false }
    const kk = fading ? 1 - Math.exp(-dt / FADE_TAU) : 1, out: { v: number; a: number }[] = [];
    for (const [k, e] of F) {
      const goal = e.on ? 1 : 0; e.a += (goal - e.a) * kk;
      if (Math.abs(e.a - goal) < 0.02) e.a = goal; else L.moving = true;
      if (!e.on && e.a <= 0) { F.delete(k); continue }
      out.push({ v: e.v, a: e.a });
    }
    stepped[a] = out; return out;
  };
  const ink: Ink = {
    ctx, W: L.W, H: L.H, P, z, X, Y,
    r: r => Math.min(r * g, Math.max(r, 7)),
    c: colour, font,
    textW(t, spec = '10.5px') { return widthOf(font(spec), t) },
    axis(a, o) {
      const span = o.span || (a === 'x' ? [P.T, P.B] : [P.L, P.R]);
      for (const { v, a: al } of fadeOf(a, o.ticks)) {
        const p = a === 'x' ? X(v) : Y(v);
        if (a === 'x' ? p < P.L - 0.5 || p > P.R + 0.5 : p < P.T - 0.5 || p > P.B + 0.5) continue;
        if (o.keep && !o.keep(p)) continue;
        const isZero = Math.abs(v) < 1e-9 && !!o.zero, grid = o.part !== 'labels', labels = o.part !== 'grid', gc = Math.abs(v) < 1e-9 && o.noZero ? null : isZero ? o.zero : o.grid;
        if (gc && grid) { ctx.globalAlpha = isZero ? 1 : al; ctx.strokeStyle = colour(gc); ctx.lineWidth = 1; ctx.setLineDash(isZero ? [] : o.dash || []); ctx.beginPath();
          const q = Math.round(p) + 0.5;
          if (a === 'x') { ctx.moveTo(q, span[0]); ctx.lineTo(q, span[1]) } else { ctx.moveTo(span[0], q); ctx.lineTo(span[1], q) }
          ctx.stroke(); ctx.setLineDash([]) }
        if (!labels) { ctx.globalAlpha = 1; continue }
        if (o.mark && a === 'x') { ctx.globalAlpha = al; ctx.strokeStyle = colour(o.mark[1]); ctx.beginPath(); ctx.moveTo(Math.round(p) + 0.5, P.B); ctx.lineTo(Math.round(p) + 0.5, P.B + o.mark[0]); ctx.stroke() }
        const t = o.fmt(v), al2 = a === 'x' ? (o.align ? o.align(v) : 'middle') : 'end', by = a === 'x' ? o.at : p + (o.dy ?? 3.5);
        // a number in the middle of a tick at the chart's edge stays whole inside the canvas (EXEC-REFINE-23DEC D14, KS-01: "100%" read "100")
        const tw = widthOf(font(o.font || '10.5px'), t), bx = a !== 'x' ? o.at : al2 === 'middle' ? Math.max(tw / 2 + 1, Math.min(L.W - tw / 2 - 1, p)) : p, l = al2 === 'end' ? bx - tw : al2 === 'middle' ? bx - tw / 2 : bx;
        const b = { a, k: (+v.toPrecision(10)).toString(), x0: l, y0: by - 9, x1: l + tw, y1: by + 2 }; L.boxes.push(b);
        if (!covered(L, b)) text(t, bx, by, { c: o.c, font: o.font, a: al2, op: al }); else { setText({ font: o.font }); drawn.covered!.push({ t, x: bx, y: by, a: al2, font: ctx.font, ax: a }) }
        drawn.ticks[a].push([v, t, al, p]);
        ctx.globalAlpha = 1;
      }
    },
    clip(fn, b = P, rx = 0) { ctx.save(); ctx.beginPath(); if (rx && (ctx as any).roundRect) (ctx as any).roundRect(b.L, b.T, b.R - b.L, b.B - b.T, rx); else ctx.rect(b.L, b.T, b.R - b.L, b.B - b.T); ctx.clip(); try { fn() } finally { ctx.restore() } },
    dot(x, y, r, o) {
      if (!(r > 0)) return; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
      if (o.fill) { ctx.globalAlpha = o.op ?? 1; ctx.fillStyle = colour(o.fill); ctx.fill() }
      if (o.stroke && (o.sw ?? 1) > 0) { ctx.globalAlpha = o.sop ?? o.op ?? 1; ctx.strokeStyle = colour(o.stroke); ctx.lineWidth = o.sw ?? 1; ctx.stroke() }
      ctx.globalAlpha = 1; drawn.dots.push({ x, y, r, fill: o.fill || 'none', op: o.op ?? 1, n: o.n, tag: o.tag, seq: seq++ });
    },
    line(x1, y1, x2, y2, o) { ctx.globalAlpha = o.op ?? 1; ctx.strokeStyle = colour(o.c); ctx.lineWidth = o.w ?? 1; ctx.setLineDash(o.dash || []); ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1 },
    rect(x, y, w, h, o) {
      if (w <= 0 || h <= 0) return; ctx.beginPath(); if (o.rx && (ctx as any).roundRect) (ctx as any).roundRect(x, y, w, h, o.rx); else ctx.rect(x, y, w, h);
      if (o.fill) { ctx.globalAlpha = o.op ?? 1; ctx.fillStyle = colour(o.fill); ctx.fill() }
      if (o.stroke) { ctx.globalAlpha = 1; ctx.strokeStyle = colour(o.stroke); ctx.lineWidth = o.sw ?? 1; ctx.stroke() }
      ctx.globalAlpha = 1;
    },
    poly(pts, o) {
      if (pts.length < 2) return; ctx.globalAlpha = o.op ?? 1; ctx.strokeStyle = colour(o.c); ctx.lineWidth = o.w ?? 1; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
      if (o.smooth && pts.length > 2) {
        // Catmull-Rom through the points (the svg's smooth path)
        const q = typeof o.smooth === 'number' ? o.smooth : 6;
        for (let i = 0; i < pts.length - 1; i++) { const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
          ctx.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / q, p1[1] + (p2[1] - p0[1]) / q, p2[0] - (p3[0] - p1[0]) / q, p2[1] - (p3[1] - p1[1]) / q, p2[0], p2[1]) }
      } else for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.stroke(); ctx.globalAlpha = 1; ctx.lineCap = 'butt';
      drawn.polys.push({ n: o.n, c: o.c, w: o.w ?? 1, op: o.op ?? 1, seq: seq++ });
    },
    text,
    vtext(t, x, y, o = {}) { ctx.save(); ctx.translate(x, y); ctx.rotate(-Math.PI / 2); text(t, 0, 0, { a: 'middle', ...o }); ctx.restore() },
  };
  (L.fn as (k: Ink) => void)(ink);
  L.hidSig = hiddenSig(L);
  (host as any).__drawn = drawn;
  // a fade still running draws the same picture again next frame, by itself
  cancelAnimationFrame(L.raf); L.raf = 0;
  // SMOOTH-SCATTER-PERF: the attribute written only when it changes (a write each frame restyled the card)
  if (L.moving) { if (host.dataset.fade !== '1') host.dataset.fade = '1'; L.raf = requestAnimationFrame(() => { L.raf = 0; if (host.isConnected && L.cv.isConnected) paintLayer(host, L, true); else delete host.dataset.fade }) }
  else if (host.dataset.fade != null) delete host.dataset.fade;
  return drawn;
}
