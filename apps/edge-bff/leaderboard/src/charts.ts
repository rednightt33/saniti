/* EXEC-LEADERBOARD: the page's charts, hand-made SVG and HTML (the design system's charts.md: small and static charts are
   SVG), drawn at their box's pixel size. The scatter and the per-session charts take the shared hover and zoom of every
   EDGE chart (shared/chart-zoom.ts, EXEC-SELECT-HOVER): axis chips on hover, the scatter's wheel zoom, drag, Ctrl + drag
   box and Reset zoom; the per-session charts of Participants and Nego + Cash zoom their sessions as every EDGE date chart
   (D-24 made p1 and b1 alike; C1207-E02: both now hover and zoom, the wheel zooms only inside the chart). A selection
   redraws only the selected stock's layer (PAGE_PERFORMANCE rule 3). */
import { atAxis, atRest, axHover, chase, reducedMotion, wheelPx, wheelZoom, dateView, dateZoom, isFullWin, clampWin, scatterView, scatterZoom, winTicks, stepDecimals, EASE_MS, type AxLayer, type DWin, type Win } from '../../shared/chart-zoom.ts';
import { smoothClear, smoothDraw, smoothRepaint, type Ink } from '../../shared/smooth-scatter.ts';
import { cls, dDay, dShort, esc, fin, MINUS, rp, rpAxis } from './fmt.ts';
import { legendHtml, wireLegend, type LegendItem } from '../../shared/legend.ts';
import { squarify } from './model.ts';
import type { Num } from './types.ts';
import { W } from './words.ts';

export const sizeOf = (el: Element): [number, number] => { const r = el.getBoundingClientRect(); return [Math.max(40, Math.floor(r.width)), Math.max(40, Math.floor(r.height))] };

/* ============================== text widths and label room ============================== */
let ctx2d: CanvasRenderingContext2D | null | undefined, family = '';
const TW = new Map<string, number>();
/** a label's width in px at `px` and `weight`, measured with the page's own font (an estimate per character where no
    canvas exists, as in the unit tests: wide enough to never under-measure the page's digits and capitals) */
export function textW(t: string, px: number, weight = 400): number {
  if (ctx2d === undefined) { try { ctx2d = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null; family = ctx2d ? getComputedStyle(document.body).fontFamily : '' } catch { ctx2d = null } }
  if (ctx2d) { const k = `${weight} ${px}|${t}`; let w = TW.get(k); if (w !== undefined) return w;    // once per text (SMOOTH-SCATTER-PERF)
    ctx2d.font = `${weight} ${px}px ${family || 'sans-serif'}`; w = ctx2d.measureText(t).width; if (TW.size > 20000) TW.clear(); TW.set(k, w); return w }
  return [...t].reduce((a, c) => a + px * (/[0-9]/.test(c) ? 0.62 : /[A-Z%×]/.test(c) ? 0.72 : /[.,:;' ]/.test(c) ? 0.32 : 0.6), 0);
}
/** the ticks whose labels stand apart on an axis (C1207-D08: "−1B", "0" and "+1B" of the symmetric-log axis ran into one
    another at 1280 and 390 px): 0 first, then the ticks farthest from it, each kept only when its label clears every label
    kept by `gap` px */
export function spaceTicks(t: [number, string][], px: (v: number) => number, w: (s: string) => number, gap = 6): [number, string][] {
  const order = t.map((_, i) => i).sort((a, b) => (t[a][0] === 0 ? -1 : t[b][0] === 0 ? 1 : Math.abs(t[b][0]) - Math.abs(t[a][0]) || a - b));
  const kept: [number, number][] = [], on = new Set<number>();
  for (const i of order) {
    const c = px(t[i][0]), hw = w(t[i][1]) / 2;
    if (kept.some(([a, b]) => c - hw < b + gap && c + hw > a - gap)) continue;
    kept.push([c - hw, c + hw]); on.add(i);
  }
  return t.filter((_, i) => on.has(i));
}
export type Box = [number, number, number, number];
/** a dot's label box [x, y, w, h]: above right of the dot, else above left, else below right, else below left; the first
    inside the plot that covers no box kept, or null (C1207-F10: the label of the top dot, above the plot, was dropped) */
export function placeLabel(px: number, py: number, r: number, tw: number, plot: { L: number; R: number; T: number; B: number }, boxes: Box[], h = 11): Box | null {
  const up = py - r - 1 - (h - 1), down = py + r + 1;
  for (const [x, y] of [[px + r + 2, up], [px - r - 2 - tw, up], [px + r + 2, down], [px - r - 2 - tw, down]] as [number, number][]) {
    const b: Box = [x, y, tw, h];
    if (b[0] < plot.L || b[0] + b[2] > plot.R || b[1] < plot.T || b[1] + b[3] > plot.B) continue;
    if (boxes.some(q => b[0] < q[0] + q[2] && b[0] + b[2] > q[0] && b[1] < q[1] + q[3] && b[1] + b[3] > q[1])) continue;
    return b;
  }
  return null;
}

/* ============================== ranked lists ============================== */
export interface ListRow { t: string; v: number; txt: string; tag?: string; tagCls?: string; tone: 'up' | 'down' | 'nv'; tip?: string; bar?: number }
/** one ranked list column: its head, then rank, ticker, bar, value, tag (the bar's length is |bar| ÷ max) */
export function listCol(head: string, sub: string, rows: ListRow[], opts: { start?: number; empty?: string; sel?: string | null; log?: boolean; max?: number } = {}): string {
  const mag = (r: ListRow) => { const b = Math.abs(r.bar ?? r.v); return opts.log ? Math.log10(1 + b) : b };
  // a side that is zero has a ratio without a finite bar (0× on the log scale): its own bar is whole, and it is no other row's
  // scale (ERRORS M1097)
  const mx = Math.max(1e-12, opts.max ?? 0, ...rows.map(mag).filter(Number.isFinite)), part = (r: ListRow) => { const m = mag(r); return Number.isFinite(m) ? Math.max(2, (m / mx) * 100) : 100 };
  return `<div class="lbc"><div class="lbh"><b>${esc(head)}</b><span>${esc(sub)}</span></div>${rows.length ? rows.map((r, i) =>
    `<div class="lbr${r.t === opts.sel ? ' on' : ''}" data-t="${esc(r.t)}" tabindex="0" role="button" aria-pressed="${r.t === opts.sel}"${r.tip ? ` data-tip="${esc(r.tip)}"` : ''}><span class="rk">${(opts.start ?? 0) + i + 1}</span><b class="tk">${esc(r.t)}</b><span class="br"><i class="${r.tone}" style="width:${part(r).toFixed(1)}%"></i></span><span class="vl ${r.tone === 'nv' ? '' : r.tone}">${esc(r.txt)}</span>${r.tag !== undefined ? `<span class="lv"><span class="tg ${r.tagCls ?? ''}">${esc(r.tag)}</span></span>` : ''}</div>`).join('') : `<div class="lbe">${esc(opts.empty ?? W.noRows)}</div>`}</div>`;
}

/* ============================== the treemap (f1 Map) ============================== */
/** one side's treemap: tile area = |net|, its shade by |net| ÷ the largest, the ticker and value on tiles large enough. The
    selected tile has no border, only a shadow, and is drawn last so its shadow falls on its neighbours (EXEC-UI-CONSISTENCY,
    the user 2026-12-12: "tanpa tanda, tapi shadow saja"; `raiseTile` keeps it last when the selection moves) */
export function treemap(rows: ListRow[], w: number, h: number, sel: string | null): string {
  const rects = squarify(rows.map(r => Math.abs(r.v)), 0, 0, w, h), mx = Math.max(1, ...rows.map(r => Math.abs(r.v)));
  rects.sort((a, b) => (rows[a.i].t === sel ? 1 : 0) - (rows[b.i].t === sel ? 1 : 0));
  return `<svg class="tm" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(rows.map(r => `${r.t} ${r.txt}`).join(', '))}">${rects.map(q => {
    const r = rows[q.i], k = Math.abs(r.v) / mx, tone = r.tone === 'up' ? 'var(--up)' : 'var(--down)', pc = Math.round(30 + 70 * Math.sqrt(k));
    // a label shows only where it fits the tile (C1207-D07: "AMMN", "−Rp 25.3B" ran past small tiles): 6 px in from the
    // left, 4 px clear of the right edge
    const room = q.w - 12, mid = q.h > 16 && textW(r.t, 11, 600) <= room, big = mid && q.h > 30 && textW(r.txt, 10.5) <= room;
    return `<g class="tl${r.t === sel ? ' on' : ''}" data-t="${esc(r.t)}"${r.tip ? ` data-tip="${esc(r.tip)}"` : ''}><rect x="${(q.x + 1).toFixed(1)}" y="${(q.y + 1).toFixed(1)}" width="${Math.max(0, q.w - 2).toFixed(1)}" height="${Math.max(0, q.h - 2).toFixed(1)}" rx="3" fill="color-mix(in srgb, ${tone} ${pc}%, var(--surface))"/>${mid ? `<text x="${(q.x + 6).toFixed(1)}" y="${(q.y + 14).toFixed(1)}" class="tmt${pc > 70 ? ' inv' : ''}">${esc(r.t)}</text>` : ''}${big ? `<text x="${(q.x + 6).toFixed(1)}" y="${(q.y + 27).toFixed(1)}" class="tmv${pc > 70 ? ' inv' : ''}">${esc(r.txt)}</text>` : ''}</g>`;
  }).join('')}</svg>`;
}
/** the selected tile goes last in its map (drawn on top, its shadow over its neighbours) */
export function raiseTile(g: Element) { const p = g.parentNode; if (p && p.lastChild !== g) p.appendChild(g) }

/* ============================== the scatter (f4, p5, b3) ============================== */
export interface Dot { t: string; x: number; y: number; r: number; tone: 'up' | 'down' | 'mute' | 'nv'; label: boolean; tip: string }
export interface ScatterSpec {
  id: string; key: string; dots: Dot[];
  /** the full window; ticks of each axis (values) with their labels; the axis titles */
  F: Win; xTicks: [number, string][]; yTicks: [number, string][]; xTitle: string; yTitle: string;
  /** the chips' text of an axis value */
  xChip(v: number): string; yChip(v: number): string;
  /** reference lines: x = v, y = v */
  refX?: number[]; refY?: number[]; refYDash?: number[];
  quads?: [string, string];
  sel(): string | null; pick(t: string): void;
  /** false: a click selects the dot (its table row follows) but the chart draws no mark of it (EXEC-UI-CONSISTENCY, the
      user 2026-12-12 for p5 and b3: "buat selected state tanpa response apapun for now"); a search's peek keeps its ring */
  mark?: boolean;
  /** the dots in the zoomed view (null at the full view): a window's table lists only them (UI-ENHANCE-BATCH item 4, the
      user 2026-12-12: as Broker P&L's Depth vs size) */
  onView?(inView: Set<string> | null): void;
}
const SCATTERS = new Map<HTMLElement, { sel(): void; peek(t: string | null): boolean }>();
const liveScatters = () => { for (const el of [...SCATTERS.keys()]) if (!el.isConnected) SCATTERS.delete(el); return [...SCATTERS.values()] };
/** the selection moved: every drawn scatter redraws its marker layer only */
export const scattersSelect = () => liveScatters().forEach(s => s.sel());
export const scatterPeek = (host: HTMLElement, t: string | null) => SCATTERS.get(host)?.peek(t) ?? false;
/* EXEC-SMOOTH-SCATTER (opsi B, go 2026-12-14): the picture is drawn on a canvas (shared/smooth-scatter.ts): the grid moves
   with the dots, the axis numbers fade, the dots grow a little as the view zooms in, a zoom glides 350 ms (EASE_MS). The svg
   above it keeps only the crosshair and the axis chips. */
const DOT: Record<Dot['tone'], string> = { up: 'var(--up)', down: 'var(--down)', mute: 'var(--lb-dim)', nv: 'var(--navy)' };
export function drawScatter(host: HTMLElement, o: ScatterSpec) {
  host.querySelector(':scope > svg')?.remove();
  const [w, h] = sizeOf(host), L = 56, Rr = 12, T = 10, B = 40, iw = w - L - Rr, ih = h - T - B;
  const z = scatterView(o.id, o.key, o.F), plot = { L, R: L + iw, T, B: T + ih };
  let P: (Dot & { px: number; py: number })[] = [], ax: AxLayer | null = null, sx: AxLayer | null = null, peekT: string | null = null, sv: SVGSVGElement | null = null;
  let tip = host.querySelector(':scope > .ctip') as HTMLElement | null;
  if (!tip) { tip = document.createElement('div'); tip.className = 'ctip'; tip.hidden = true; host.appendChild(tip) }
  // a tick's label as the axis wrote it (a fading tick keeps its own)
  const xl = new Map<number, string>(), yl = new Map<number, string>();
  function picture(k: Ink) {
    const full = isFullWin(z, o.F), X = k.X, Y = k.Y;
    const yt = full ? o.yTicks.filter(([v]) => v >= z.y0 && v <= z.y1) : winTicks(z.y0, z.y1, 4).out.map(v => [v, o.yChip(v)] as [number, string]);
    const xt = spaceTicks(full ? o.xTicks.filter(([v]) => v >= z.x0 && v <= z.x1) : winTicks(z.x0, z.x1, 4).out.map(v => [v, o.xChip(v)] as [number, string]), X, t => textW(t, 10.5));
    yt.forEach(([v, t]) => yl.set(v, t)); xt.forEach(([v, t]) => xl.set(v, t));
    k.axis('y', { ticks: yt.map(t => t[0]), fmt: v => yl.get(v) ?? o.yChip(v), at: L - 6, grid: 'var(--chart-grid)' });
    k.axis('x', { ticks: xt.map(t => t[0]), fmt: v => xl.get(v) ?? o.xChip(v), at: T + ih + 15 });
    P = o.dots.filter(d => full || (d.x >= z.x0 && d.x <= z.x1 && d.y >= z.y0 && d.y <= z.y1)).map(d => ({ ...d, px: X(Math.max(z.x0, Math.min(z.x1, d.x))), py: Y(Math.max(z.y0, Math.min(z.y1, d.y))) }));
    const order = (d: Dot) => (d.tone === 'mute' ? 0 : 1), boxes: Box[] = (o.quads ?? []).map((t, i): Box => { const tw = textW(t, 10.5) + 4; return [i ? L + iw - 4 - tw : L + 4, T + ih - 17, tw, 14] }), labelled = new Set<string>();
    k.clip(() => {
      for (const v of o.refX ?? []) k.line(X(v), T, X(v), T + ih, { c: 'var(--chart-base)' });
      for (const v of o.refY ?? []) k.line(L, Y(v), L + iw, Y(v), { c: 'var(--chart-base)' });
      for (const v of o.refYDash ?? []) k.line(L, Y(v), L + iw, Y(v), { c: 'var(--chart-base)', dash: [4, 3] });
      for (const d of P.slice().sort((a, b) => order(a) - order(b))) k.dot(d.px, d.py, k.r(d.r), { fill: DOT[d.tone], op: d.tone === 'mute' ? 0.85 : 1, stroke: 'var(--surface)', sw: 1, sop: 1, n: d.t, tag: 'dt ' + d.tone });
      // labels: the marked dots, then (zoomed in) every dot in view, never over another label (UD169, the user 2026-12-09:
      // "zoom in seharusnya reveal zoomed in tickers": the grey dots get their ticker too, the marked and the larger first)
      // the corners' words keep their place too (`boxes` starts with them; ERRORS M1097)
      const rank = (d: Dot) => (d.label ? 2 : 0) + (d.tone !== 'mute' ? 1 : 0);
      const want = full ? P.filter(d => d.label) : P.slice().sort((a, b) => rank(b) - rank(a) || b.r - a.r).slice(0, 120);
      for (const d of want) {
        const b = placeLabel(d.px, d.py, k.r(d.r), textW(d.t, 10.5, 600) + 2, plot, boxes); if (!b) continue;
        boxes.push(b); labelled.add(d.t); k.text(d.t, b[0], b[1] + 9, { c: 'var(--text)', font: '600 10.5px', halo: 3, tag: 'lbl' });
      }
    });
    if (o.quads) { k.text(o.quads[0], L + 4, T + ih - 6, { font: '10.5px' }); k.text(o.quads[1], L + iw - 4, T + ih - 6, { font: '10.5px', a: 'end' }) }
    k.text(o.xTitle, L + iw / 2, h - 4, { a: 'middle', font: '600 11px', c: 'var(--text-2)' });
    k.vtext(o.yTitle, 12, T + ih / 2, { font: '600 11px', c: 'var(--text-2)' });
    /* the selected dot (UI-ENHANCE-BATCH items 2 and 7, the user 2026-12-12: "opsi 2" and "Option A — Garis berhenti di
       titik"): filled in ink, a dashed line from each axis to the dot (the hover layer's, with its chips); a search's peek
       keeps its dashed ring; their labels where none is drawn */
    const t = o.mark === false ? null : o.sel(), d = t ? P.find(x => x.t === t) : null;
    if (d) k.dot(d.px, d.py, Math.max(4.5, k.r(d.r)), { fill: 'var(--text)', stroke: 'var(--surface)', sw: 1.5, n: d.t, tag: 'self' });
    const pk = peekT ? P.find(x => x.t === peekT) : null;
    if (pk) { k.ctx.setLineDash([3, 2]); k.dot(pk.px, pk.py, Math.max(5, k.r(pk.r) + 1.5), { stroke: 'var(--text)', sw: 2, n: pk.t, tag: 'selm pkm' }); k.ctx.setLineDash([]) }
    for (const m of [...new Set([d, pk])]) {
      if (!m || labelled.has(m.t)) continue;
      // the picked stock's label: the same four places as every label (C1207-F10), right above the dot if none is free
      const b = placeLabel(m.px, m.py, k.r(m.r) + 1, textW(m.t, 10.5, 600) + 2, plot, []) ?? [m.px + m.r + 3, m.py - m.r - 11, 0, 11];
      k.text(m.t, b[0], b[1] + 9, { c: 'var(--text)', font: '600 10.5px', halo: 3, tag: 'lbl sell' });
    }
  }
  function paint() {
    if (!sv || !sv.isConnected) {
      host.insertAdjacentHTML('afterbegin', `<svg class="scv" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"></svg>`);
      sv = host.querySelector(':scope > svg') as SVGSVGElement;
      ax = axHover(sv, [L, L + iw]); sx = axHover(sv, [L, L + iw]);
    }
    smoothDraw(host, sv, w, h, plot, z, o.F, picture);
    selChips();
    // the window's list follows the view once it rests (SMOOTH-SCATTER-PERF: filtered every frame, it cost the frame)
    if (o.onView) atRest(host, () => o.onView!(isFullWin(z, o.F) ? null : new Set(P.map(d => d.t))));
  }
  /** the selected dot's guides and chips (its exact figures), held while the pointer is away */
  function selChips() {
    sx?.hide();
    const t = o.mark === false ? null : o.sel(), d = t ? P.find(x => x.t === t) : null; if (!d) return;
    sx?.show({ lines: [[L, d.py, d.px, d.py], [d.px, d.py, d.px, T + ih]], chips: [{ ax: 'yl', x: L - 6, y: d.py + 3.5, a: 'end', t: o.yChip(d.y) }, { ax: 'x', x: d.px, y: T + ih + 15, a: 'middle', t: o.xChip(d.x) }] });
  }
  const drawSel = () => { if (!sv) return; smoothRepaint(host); selChips() };
  function peek(t: string | null): boolean {
    peekT = t; if (!t) { drawSel(); return true }
    const d = o.dots.find(x => x.t === t); if (!d) { peekT = null; drawSel(); return false }
    if (!(d.x >= z.x0 && d.x <= z.x1 && d.y >= z.y0 && d.y <= z.y1)) { z.x0 = o.F.x0; z.x1 = o.F.x1; z.y0 = o.F.y0; z.y1 = o.F.y1; paint() }
    else drawSel();
    return true;
  }
  const near = (mx: number, my: number) => { let b: typeof P[0] | null = null, bd = 196; for (const d of P) { const q = (d.px - mx) ** 2 + (d.py - my) ** 2; if (q < bd) { bd = q; b = d } } return b };
  SCATTERS.set(host, { sel: drawSel, peek });
  if (!o.dots.length) { host.classList.add('nodata'); smoothClear(host); return }
  host.classList.remove('nodata');
  paint();
  scatterZoom(host, {
    z, F: o.F, svg: () => sv, plot: () => plot, paint: () => { paint(); if (tip && !tip.hidden) tip.hidden = true }, reset: W.resetZoom, box: true, ease: EASE_MS,
    hover: (mx, my) => {
      const vx = z.x0 + ((mx - L) / iw) * (z.x1 - z.x0), vy = z.y0 + ((T + ih - my) / ih) * (z.y1 - z.y0);
      sx?.hide();
      ax?.show({ lines: [[mx, T, mx, T + ih], [L, my, L + iw, my]], chips: [{ ax: 'yl', x: L - 6, y: my + 3.5, a: 'end', t: o.yChip(vy) }, { ax: 'x', x: mx, y: T + ih + 15, a: 'middle', t: o.xChip(vx) }] });
      const d = near(mx, my); if (!d || !tip) { if (tip && !tip.hidden) tip.hidden = true; return false }
      if ((tip as HTMLElement & { __h?: string }).__h !== d.tip) { tip.innerHTML = d.tip; (tip as HTMLElement & { __h?: string }).__h = d.tip } if (tip.hidden) tip.hidden = false;
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      tip.style.left = Math.max(0, Math.min(w - tw, d.px > w / 2 ? d.px - tw - 12 : d.px + 12)) + 'px'; tip.style.top = Math.max(0, Math.min(h - th, d.py - 20)) + 'px';
      return true;
    },
    leave: () => { ax?.hide(); if (tip && !tip.hidden) tip.hidden = true; selChips() },
  });
  host.onclick = e => { if (!sv) return; const b = sv.getBoundingClientRect(), d = near(e.clientX - b.left, e.clientY - b.top); if (d) o.pick(d.t) };
}
/** ticks of a symmetric log axis of rupiah (sign × log10(1 + |v| ÷ 1B)) */
export const symlog = (v: number) => Math.sign(v) * Math.log10(1 + Math.abs(v) / 1e9);
export const unsymlog = (u: number) => Math.sign(u) * (Math.pow(10, Math.abs(u)) - 1) * 1e9;
export const symTicks = (lo: number, hi: number): [number, string][] =>
  [-1e15, -1e14, -1e13, -1e12, -1e11, -1e10, -1e9, 0, 1e9, 1e10, 1e11, 1e12, 1e13, 1e14, 1e15].map(v => [symlog(v), rpAxis(v)] as [number, string]).filter(([u]) => u >= lo - 1e-9 && u <= hi + 1e-9);
/** nice ticks of a linear axis */
export const linTicks = (lo: number, hi: number, f: (v: number) => string, n = 4): [number, string][] => winTicks(lo, hi, n).out.map(v => [v, f(v)] as [number, string]);
/** ticks of a log10 axis of ratios (0.1×, 1×, 10×) */
export const logTicks = (lo: number, hi: number): [number, string][] => {
  const out: [number, string][] = [];
  for (let e = Math.floor(lo); e <= Math.ceil(hi); e++) for (const m of [1, 2, 5]) { const v = e + Math.log10(m); if (v >= lo - 1e-9 && v <= hi + 1e-9) out.push([v, `${+Math.pow(10, v).toPrecision(2)}×`]) }
  return out.length > 7 ? out.filter(([v]) => Math.abs(v - Math.round(v)) < 1e-9) : out;
};

/* ============================== the per-session chart (p1, b1, a stock's window) ============================== */
export interface SessSpec {
  id: string; dates: string[];
  /** bars: one signed series (green/red), or two stacked series with their colours */
  bars: { name: string; v: Num[]; color?: string }[];
  /** a line on the right axis and a line on its own hidden scale (value on hover); `join` draws the line across sessions
      without a value (a series known on some sessions only, as the closes of a stock's non-regular rows) */
  right?: { name: string; v: Num[]; color: string; fmt(v: number): string; join?: boolean };
  extra?: { name: string; v: Num[]; color: string; fmt(v: number): string };
  barFmt(v: number): string;
  /** a shaded band over the last n sessions with its label */
  band?: { n: number; label: string };
  /** the legend's names of one signed bar series: its buy and its sell sessions (default "Net buy", "Net sell") */
  sides?: [string, string];
  /** the selected day (CHART_INTERACTIONS.md C6): who keeps it and who hears of a click (a window's table of the days);
      without it the chart keeps its own */
  day?: { sel(): string | null; pick(d: string | null): void };
}
/** the session under the pointer at `mx` (svg px) of a chart whose x window is [z0, z1] in session slots (session i spans
    [i, i + 1]), kept inside the sessions in view (C1207-E02: the per-session charts' crosshair) */
export function sessAt(mx: number, L: number, iw: number, z0: number, z1: number, n: number): number {
  const u = z0 + ((mx - L) / iw) * (z1 - z0), lo = Math.max(0, Math.ceil(z0 - 0.5)), hi = Math.min(n - 1, Math.floor(z1 - 0.5));
  return Math.max(lo, Math.min(Math.max(lo, hi), Math.floor(u)));
}
/** the legend's series of a per-session chart (key, name, colour): the signed bars as two (buy, sell), or each stacked
    bar, then the lines */
export function sessSeries(o: Pick<SessSpec, 'bars' | 'right' | 'extra' | 'sides'>): { key: string; label: string; color: string }[] {
  const out = o.bars.length > 1 ? o.bars.map((b, i) => ({ key: `b${i}`, label: b.name, color: b.color ?? 'var(--navy)' }))
    : [{ key: 'up', label: o.sides?.[0] ?? 'Net buy', color: 'var(--up)' }, { key: 'dn', label: o.sides?.[1] ?? 'Net sell', color: 'var(--down)' }];
  if (o.right) out.push({ key: 'r', label: o.right.name, color: o.right.color });
  if (o.extra) out.push({ key: 'e', label: o.extra.name, color: o.extra.color });
  return out;
}
/** the series hidden by a legend click, per chart (EXEC-UI-CONSISTENCY decision 10); the selected day of a chart that keeps
    its own */
/** C6's band of a selected day, as CHART_INTERACTIONS.md names it */
const DAY_BAND = 'rgba(250,204,21,.3)';
const HIDDEN = new Map<string, Set<string>>(), DAYS = new Map<string, string | null>();
const SESS = new Map<string, { host: HTMLElement; mark(): void }>();
/** a chart's selected day moved from outside it (its table): the chart marks it (its drawing only, C11) */
export const sessMark = (id: string) => { const c = SESS.get(id); if (c && c.host.isConnected) c.mark() };
/** the per-session chart with the hover and the zoom every EDGE date chart has (shared/chart-zoom.ts dateZoom, handoff
    1C; C1207-E02: it drew with no view, so the crosshair and the tooltip never showed): a crosshair with the date's chip and
    a tooltip of the session; the wheel zooms the sessions inside the chart, Shift + wheel moves along them, a drag pans,
    a drag on an axis stretches it, Reset zoom. The band's label sits above the plot, never on a bar (C1207-E06).
    EXEC-UI-CONSISTENCY: a click on a day selects it and marks it (C6: a dotted line on a light yellow band), again clears
    it; the legend above the chart (shared/legend.ts) hides or shows a series and draws only the chart again. */
export function drawSessions(host: HTMLElement, o: SessSpec) {
  host.querySelector(':scope > svg')?.remove();
  const n = o.dates.length; if (!n) return;
  const hid = HIDDEN.get(o.id) ?? new Set<string>(); HIDDEN.set(o.id, hid);
  // the legend above the chart: one button per series; a click redraws this chart only
  const series = sessSeries(o);
  let lg = host.previousElementSibling as HTMLElement | null;
  if (!lg || !lg.classList.contains('xlg')) { host.insertAdjacentHTML('beforebegin', '<div class="xlg"></div>'); lg = host.previousElementSibling as HTMLElement }
  lg.outerHTML = legendHtml(series.map(x => ({ ...x, on: !hid.has(x.key) }) as LegendItem), 'Series of the chart');
  wireLegend(host.previousElementSibling as HTMLElement, (k, on) => { if (on) hid.delete(k); else hid.add(k); drawSessions(host, o) });
  const show = (k: string) => !hid.has(k);
  const daySel = () => (o.day ? o.day.sel() : DAYS.get(o.id) ?? null);
  const dayPick = (d: string | null) => { if (o.day) o.day.pick(d); else DAYS.set(o.id, d) };
  const [w, h] = sizeOf(host), L = 58, Rr = o.right ? 58 : 12, T = o.band ? 24 : 10, B = 24, iw = w - L - Rr, ih = h - T - B;
  const stacked = o.bars.length > 1;
  const tot = o.dates.map((_, i) => o.bars.reduce((s, b) => s + (fin(b.v[i]) ? (b.v[i] as number) : 0), 0));
  const lo = stacked ? 0 : Math.min(0, ...tot), hi = Math.max(0, ...tot), span = hi - lo || 1;
  const yt = winTicks(lo - span * 0.06 * (lo < 0 ? 1 : 0), hi + span * 0.06, 4);
  const rng = (a: Num[]) => { const f = a.filter(fin) as number[]; if (!f.length) return null; const a0 = Math.min(...f), a1 = Math.max(...f), pad = (a1 - a0 || Math.abs(a1) || 1) * 0.06; return [a0 - pad, a1 + pad] as [number, number] };
  const rr = o.right ? rng(o.right.v) : null, er = o.extra ? rng(o.extra.v) : null;
  const F: DWin = { x0: 0, x1: n, y0: Math.min(lo, yt.out[0]), y1: Math.max(hi, yt.out[yt.out.length - 1]), ...(rr ? { r0: rr[0], r1: rr[1] } : {}) };
  const z = dateView(o.id, `${o.dates[0]}|${o.dates[n - 1]}|${n}|${F.y0}|${F.y1}|${F.r0 ?? ''}|${F.r1 ?? ''}`, F);
  const X = (u: number) => L + ((u - z.x0) / (z.x1 - z.x0)) * iw, Y = (v: number) => T + ih - ((v - z.y0) / (z.y1 - z.y0 || 1)) * ih;
  const RY = (v: number) => T + ih - ((v - (z.r0 as number)) / ((z.r1 as number) - (z.r0 as number) || 1)) * ih;
  const cid = `cs-${o.id}`;
  let svg: SVGSVGElement | null = null, ax: AxLayer | null = null, last: number | null = null;
  let tip = host.querySelector(':scope > .ctip') as HTMLElement | null;
  if (!tip) { tip = document.createElement('div'); tip.className = 'ctip'; tip.hidden = true; host.appendChild(tip) }
  const path = (a: Num[], y: (v: number) => number, join: boolean) => {
    let d = '', pen = false;
    a.forEach((v, i) => { if (!fin(v)) { if (!join) pen = false; return } d += `${pen ? 'L' : 'M'}${X(i + 0.5).toFixed(1)},${y(v).toFixed(1)}`; pen = true });
    return d;
  };
  /** the selected day's mark: a light yellow band and a dotted line through the plot (C6) */
  const dayMark = () => {
    const d = daySel(), i = d ? o.dates.indexOf(d) : -1; if (i < 0) return '';
    const x0 = X(i), x1 = X(i + 1), xm = X(i + 0.5);
    return `<rect class="dsb" fill="${DAY_BAND}" x="${x0.toFixed(1)}" y="${T}" width="${Math.max(1, x1 - x0).toFixed(1)}" height="${ih}"/><line class="dsl" x1="${xm.toFixed(1)}" x2="${xm.toFixed(1)}" y1="${T}" y2="${T + ih}"/>`;
  };
  // two sides (net buy, net sell) = a signed figure; a value traded has none
  const net = !!o.sides;
  function paint() {
    const fullY = atAxis(z as never, F as never, 'y'), bw = Math.max(1, (iw / (z.x1 - z.x0)) * 0.7);
    let s = `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><defs><clipPath id="${cid}"><rect x="${L}" y="${T}" width="${iw}" height="${ih}"/></clipPath></defs>`;
    for (const v of (fullY ? yt.out : winTicks(z.y0, z.y1, 4).out).filter(v => v >= z.y0 - 1e-9 && v <= z.y1 + 1e-9)) { const y = Y(v); s += `<line x1="${L}" x2="${L + iw}" y1="${y}" y2="${y}" stroke="${v === 0 ? 'var(--chart-base)' : 'var(--chart-grid)'}"/><text class="ax" data-ax="yl" x="${L - 6}" y="${y + 3.5}" text-anchor="end">${esc(rpAxis(v, net))}</text>` }
    s += `<g clip-path="url(#${cid})">`;
    if (o.band && n > o.band.n) { const x = X(n - o.band.n); s += `<rect class="band" x="${x}" y="${T}" width="${Math.max(0, L + iw - x)}" height="${ih}"/>` }
    s += `<g class="dsel">${dayMark()}</g>`;
    const i0 = Math.max(0, Math.floor(z.x0) - 1), i1 = Math.min(n - 1, Math.ceil(z.x1));
    for (let i = i0; i <= i1; i++) {
      let acc = 0;
      o.bars.forEach((b, j) => {
        const v = b.v[i]; if (!fin(v) || v === 0) return;
        if (stacked) { if (!show(`b${j}`)) return; const ya = Y(acc), yb = Y(acc + v); s += `<rect x="${(X(i + 0.5) - bw / 2).toFixed(1)}" y="${Math.min(ya, yb).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.abs(yb - ya).toFixed(1)}" fill="${b.color}"/>`; acc += v }
        else { if (!show(v > 0 ? 'up' : 'dn')) return; const ya = Y(0), yb = Y(v); s += `<rect class="${v > 0 ? 'bup' : 'bdn'}${o.band && i < n - o.band.n ? ' fade' : ''}" x="${(X(i + 0.5) - bw / 2).toFixed(1)}" y="${Math.min(ya, yb).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0.5, Math.abs(yb - ya)).toFixed(1)}"/>` }
      });
    }
    if (o.right && rr && show('r')) s += `<path class="ln" d="${path(o.right.v, RY, !!o.right.join)}" fill="none" stroke="${o.right.color}" stroke-width="1.6" stroke-linejoin="round"/>`;
    if (o.extra && er && show('e')) s += `<path class="ln2" d="${path(o.extra.v, v => T + ih - ((v - er[0]) / (er[1] - er[0] || 1)) * ih, false)}" fill="none" stroke="${o.extra.color}" stroke-width="1.6" stroke-linejoin="round"/>`;
    s += `</g>`;
    // the band's label in the margin above the plot, from the band's left edge (or the plot's, zoomed past it)
    const bx = o.band && n > o.band.n ? X(n - o.band.n) : null;
    if (o.band && bx !== null && bx < L + iw) s += `<text class="ax bandl" x="${(Math.max(L, Math.min(L + iw - 60, bx)) + 2).toFixed(1)}" y="${T - 7}">${esc(o.band.label)}</text>`;
    if (o.right && rr && show('r')) for (const v of winTicks(z.r0 as number, z.r1 as number, 4).out) { const y = RY(v); if (y >= T && y <= T + ih) s += `<text class="ax" data-ax="yr" x="${L + iw + 6}" y="${y + 3.5}">${esc(o.right.fmt(v))}</text>` }
    const a0 = Math.max(0, Math.ceil(z.x0 - 0.5)), b0 = Math.min(n - 1, Math.floor(z.x1 - 0.5)), k = Math.min(4, Math.max(2, Math.floor(iw / 110)), b0 - a0 + 1);
    for (let j = 0; j < k; j++) { const i = k === 1 ? a0 : Math.round(a0 + (j / (k - 1)) * (b0 - a0)); s += `<text class="ax" data-ax="x" x="${X(i + 0.5)}" y="${T + ih + 15}" text-anchor="${k > 1 && j === 0 ? 'start' : k > 1 && j === k - 1 ? 'end' : 'middle'}">${esc(dShort(o.dates[i]))}</text>` }
    host.querySelector(':scope > svg')?.remove();
    host.insertAdjacentHTML('afterbegin', s + '</svg>');
    svg = host.querySelector(':scope > svg') as SVGSVGElement; ax = axHover(svg, [L, L + iw]);
  }
  let lastY: number | null = null;
  function hover(mx: number, my: number | null = lastY) {
    const i = sessAt(mx, L, iw, z.x0, z.x1, n), x = X(i + 0.5); last = mx; lastY = my;
    const barRows = stacked ? o.bars.map((b, j) => (show(`b${j}`) ? [b.name, fin(b.v[i]) ? o.barFmt(b.v[i] as number) : '—', '', b.color] : null))
      : [show(fin(o.bars[0].v[i]) && (o.bars[0].v[i] as number) < 0 ? 'dn' : 'up') || !fin(o.bars[0].v[i]) ? [o.bars[0].name, fin(o.bars[0].v[i]) ? o.barFmt(o.bars[0].v[i] as number) : '—', fin(o.bars[0].v[i]) ? cls(o.bars[0].v[i]) : '', ''] : null];
    const rows = [...barRows, ...(o.right && show('r') ? [[o.right.name, fin(o.right.v[i]) ? o.right.fmt(o.right.v[i] as number) : '—', '', o.right.color]] : []), ...(o.extra && show('e') ? [[o.extra.name, fin(o.extra.v[i]) ? o.extra.fmt(o.extra.v[i] as number) : '—', '', o.extra.color]] : [])].filter(Boolean) as string[][];
    // UD167 (the user 2026-12-09: "label nilai di sumbu Y saat hover"): a horizontal line at the pointer with its value on
    // the left axis (and on the right axis when the chart has one), as the date's chip on the X axis
    const yIn = my !== null && my >= T && my <= T + ih, yv = yIn ? z.y0 + ((T + ih - (my as number)) / ih) * (z.y1 - z.y0) : 0;
    const rv = yIn && o.right && rr && show('r') ? (z.r0 as number) + ((T + ih - (my as number)) / ih) * ((z.r1 as number) - (z.r0 as number)) : null;
    ax?.show({ lines: [[x, T, x, T + ih], ...(yIn ? [[L, my as number, L + iw, my as number] as [number, number, number, number]] : [])],
      chips: [{ ax: 'x', x, y: T + ih + 15, a: 'middle', t: dShort(o.dates[i]) },
        ...(yIn ? [{ ax: 'yl' as const, x: L - 6, y: (my as number) + 3.5, a: 'end' as const, t: rpAxis(yv, net) }] : []),
        ...(rv !== null && o.right ? [{ ax: 'yr' as const, x: L + iw + 6, y: (my as number) + 3.5, a: 'start' as const, t: o.right.fmt(rv) }] : [])] });
    if (!tip) return;
    tip.innerHTML = `<span class="d">${esc(dDay(o.dates[i]))}</span>${rows.map(([a, b, c, col]) => `<div class="r"><span>${col ? `<i style="background:${col}"></i>` : ''}${esc(a)}</span><b class="${c}">${esc(b)}</b></div>`).join('')}`;
    tip.hidden = false; const tw = tip.offsetWidth; tip.style.left = Math.max(0, Math.min(w - tw, x > w / 2 ? x - tw - 10 : x + 10)) + 'px'; tip.style.top = T + 'px';
  }
  const leave = () => { last = null; lastY = null; ax?.hide(); if (tip && !tip.hidden) tip.hidden = true };
  /** the selected day drawn again (a click here or a row of the window's table): the mark's layer only */
  const mark = () => { const g = svg?.querySelector('g.dsel'); if (g) g.innerHTML = dayMark() };
  paint();
  SESS.set(o.id, { host, mark });
  dateZoom(host, {
    view: () => ({ z, F }), svg: () => svg, plot: () => ({ L, R: L + iw, T, B: T + ih }), min: { x: 4 }, reset: W.resetZoom,
    paint: () => { paint(); if (last !== null) hover(last) },
    hover: (mx, my) => { hover(mx, my) },
    leave,
  });
  // a click on a day selects it (again: clears it); a drag or an axis click never reaches here (shared/chart-zoom.ts)
  host.onclick = e => {
    if (!svg || (e.target as Element).closest('button')) return;
    const b = svg.getBoundingClientRect(), mx = e.clientX - b.left, my = e.clientY - b.top;
    if (mx < L || mx > L + iw || my < T || my > T + ih) return;
    const d = o.dates[sessAt(mx, L, iw, z.x0, z.x1, n)];
    dayPick(daySel() === d ? null : d); mark();
  };
}
/** clears the days the page's per-session charts keep themselves (Esc on the page) */
export function clearDays() { for (const [id] of DAYS) { DAYS.set(id, null); sessMark(id) } }

/* ============================== the rank chart of a window (every stock in rank order) ============================== */
export interface DistSpec { rows: { t: string; v: number }[]; listed: Set<string>; fmt(v: number): string; log: boolean; sel(): string | null; pick(t: string): void;
  /** the picked range of ranks (first, last): read at every drawing, so its mark outlives the drag; written while the drag
      moves, at its end (`done`), and back to what it was when Escape ends it */
  picked(): [number, number] | null; range(r: [number, number] | null, done: boolean): void }
const DISTS = new Map<HTMLElement, () => void>();
const DISTR = new WeakMap<HTMLElement, () => void>();
/** the picked range of `host`'s rank chart changed elsewhere (Clear range): its mark follows */
export const distRange = (host: HTMLElement | null) => { if (host) DISTR.get(host)?.() };
/** the selection moved: every drawn rank chart marks the selected stock (its mark layer only) */
export const distsSelect = () => { for (const [el, f] of [...DISTS]) { if (!el.isConnected) DISTS.delete(el); else f() } };
/** the rank chart: one bar per stock, highest first (UI-ENHANCE-BATCH item 1, the user 2026-12-12: "zoom in menggunakan
    scroll ... Hover state ... Buat jadi di bawah di X bar", the mockup's version A "tanpa horizontal scroll bar").
    - The wheel zooms the ranks at the pointer (at least 8 bars in view); the value axis follows the bars in view; the
      reset control (C5) or a double-click on the rank axis gives the whole universe back. The view is kept per chart.
    - Hover (C1): the dashed crosshair at the bar and at the pointer, the bar's value as a chip on the value axis, its
      ticker and rank as a chip on the rank axis below the plot (no label above the plot).
    - A click selects the stock (its row in the window's table follows, T6): its dashed line and both chips stay.
    - A drag picks a range of ranks for the table, which follows while it moves; Escape gives the range before it back. The
      range stays marked after the release, through a zoom and a redraw, until it is cleared (C14; the user 2026-12-26, of
      three options: "B"): a blue band with its edges, and its first and last stock with their ranks as blue pills on the
      rank axis. The pills never cover each other nor a tick label (a label under one is left out). */
/* the rank chart's window per host, kept across its drawings, with its glide (C15): t0/t1 where the zoom goes, `paint` the
   latest drawing's */
const DISTZ = new WeakMap<HTMLElement, { n: number; z0: number; z1: number; t0?: number; t1?: number; raf?: number; last?: number; paint?: () => void }>();
let DUID = 0;
/* the picked range's colours: C14's blues, one set in both themes, as shared/chart-zoom.ts and the Terminal write them */
const RANGE = { band: 'rgba(0,112,243,.1)', edge: 'rgba(0,112,243,.6)', pill: '#0070f3', ink: '#fff' };
/** an axis text's width with tabular digits (textW measures proportional ones: a 1 is narrower there), once per text */
const digitsW = (t: string, px: number, weight = 400) => textW(t.replace(/\d/g, '0'), px, weight);
/** where the pills of a range stand: centred on its edges `x0` and `x1`, moved apart when they would touch and kept inside
    [lo, hi]; `w` their widths (one for a range of one stock) */
export function pillsAt(x0: number, x1: number, w: number[], lo: number, hi: number, gap = 4): number[] {
  if (w.length < 2) return w.map(v => Math.max(lo, Math.min(hi - v, (x0 + x1) / 2 - v / 2)));
  let a = x0 - w[0] / 2, b = x1 - w[1] / 2;
  if (a + w[0] + gap > b) { const m = (x0 + x1) / 2; a = m - gap / 2 - w[0]; b = m + gap / 2 }
  if (a < lo) { a = lo; b = Math.max(b, a + w[0] + gap) }
  if (b + w[1] > hi) { b = hi - w[1]; a = Math.min(a, b - gap - w[0]) }
  return [a, b];
}
export function drawDist(host: HTMLElement, o: DistSpec) {
  host.innerHTML = '';
  const [w, h] = sizeOf(host), L = 62, Rr = 8, T = 8, B = 24, iw = w - L - Rr, ih = h - T - B, n = o.rows.length;
  if (!n) return;
  let zs = DISTZ.get(host);
  if (!zs || zs.n !== n) { zs = { n, z0: 0, z1: n }; DISTZ.set(host, zs) }
  const Z = zs, MIN = Math.min(n, 8);
  const f = (v: number) => (o.log ? Math.sign(v) * Math.log10(1 + Math.abs(v) / 1e6) : v);
  // a value without a finite place on the scale (a ratio of 0) stands at the scale's end, its own figure in its chip
  const ends = o.rows.map(r => f(r.v)).filter(Number.isFinite), hiAll = Math.max(0, ...ends), loAll = Math.min(0, ...ends);
  const vals = o.rows.map(r => Math.max(loAll, Math.min(hiAll, f(r.v)))), clip = `dc${++DUID}`;
  host.innerHTML = `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><defs><clipPath id="${clip}"><rect x="${L}" y="0" width="${iw}" height="${h}"/></clipPath></defs><g class="db"></g><g class="dr" clip-path="url(#${clip})"></g><g class="dax"></g><g class="drp"></g><g class="dm"></g></svg><button type="button" class="zrs" hidden style="top:2px;right:${Rr}px">${esc(W.resetZoom)}</button>`;
  const svg = host.querySelector('svg') as SVGSVGElement, db = svg.querySelector('.db') as SVGGElement, dax = svg.querySelector('.dax') as SVGGElement;
  const dm = svg.querySelector('.dm') as SVGGElement, dr = svg.querySelector('.dr') as SVGGElement, drp = svg.querySelector('.drp') as SVGGElement, rst = host.querySelector('.zrs') as HTMLButtonElement;
  db.setAttribute('clip-path', `url(#${clip})`);
  let X = (i: number) => L, Y = (u: number) => T, bw = 1;
  let ax = axHover(svg, [L, L + iw]), sx = axHover(svg, [L, L + iw]);
  let live: [number, number] | null = null;                  // the range under the drag, before it is given back
  /** the picked range on the current view: its band, and the boxes its pills take on the rank axis */
  const rangeMark = (): { x: number; w: number }[] => {
    const c = live ?? o.picked(); dr.innerHTML = ''; drp.innerHTML = '';
    if (!c || c[1] < Z.z0 || c[0] >= Z.z1) return [];
    const x0 = X(c[0]), x1 = X(c[1]) + bw, y = T + ih + 16, f1 = (v: number) => v.toFixed(1);
    dr.innerHTML = `<rect class="rb" fill="${RANGE.band}" x="${f1(x0)}" y="${T}" width="${f1(Math.max(1, x1 - x0))}" height="${ih}"/>` + [x0, x1].map(x => `<line class="re" stroke="${RANGE.edge}" x1="${f1(x)}" x2="${f1(x)}" y1="${T}" y2="${T + ih}"/>`).join('');
    // a pill whose edge a zoom moved out of the view is left out: the band's open side says the range goes on
    const ends = (c[0] === c[1] ? [c[0]] : c).map((i, k) => ({ x: k ? x1 : x0, t: `${o.rows[i].t} · #${i + 1}` }));
    const w = ends.map(e => digitsW(e.t, 11, 600) + 10), at = pillsAt(x0, x1, w, L - 4, L + iw + Rr - 1), out: { x: number; w: number }[] = [];
    ends.forEach((e, k) => {
      if (c[0] !== c[1] && (e.x < L - 0.5 || e.x > L + iw + 0.5)) return;
      drp.insertAdjacentHTML('beforeend', `<rect class="rp" fill="${RANGE.pill}" rx="3" x="${f1(at[k])}" y="${y - 13}" width="${f1(w[k])}" height="18"/><text class="rpt" x="${f1(at[k] + 5)}" y="${y}" style="fill:${RANGE.ink}">${esc(e.t)}</text>`);
      out.push({ x: at[k], w: w[k] });
    });
    return out;
  };
  /** the bars and the reset control of the current view, then its axes (axes()) */
  const paint = () => {
    const span = Z.z1 - Z.z0, i0 = Math.max(0, Math.floor(Z.z0)), i1 = Math.min(n - 1, Math.ceil(Z.z1) - 1);
    const inView = vals.slice(i0, i1 + 1), hi = Math.max(0, ...inView), lo = Math.min(0, ...inView);
    X = i => L + ((i - Z.z0) / span) * iw; Y = u => T + ((hi - u) / (hi - lo || 1)) * ih; bw = Math.max(0.6, (iw / span) - (iw / span > 6 ? 1 : 0));
    let b = '';
    for (let i = i0; i <= i1; i++) { const r = o.rows[i], y = Y(vals[i]), y0 = Y(0); b += `<rect class="${o.listed.has(r.t) ? (r.v > 0 ? 'bup' : 'bdn') : 'bmu'}" x="${X(i).toFixed(2)}" y="${Math.min(y, y0).toFixed(1)}" width="${bw.toFixed(2)}" height="${Math.max(0.5, Math.abs(y - y0)).toFixed(1)}"/>` }
    db.innerHTML = b;
    rst.hidden = Z.z0 <= 0 && Z.z1 >= n;
    axes();
  };
  /** the picked range, the axes' labels (none under a pill) and the hover layers, on the bars as they stand */
  const axes = () => {
    const span = Z.z1 - Z.z0, top = Math.max(0, Math.floor(Z.z0)), bot = Math.min(n - 1, Math.ceil(Z.z1) - 1), pills = rangeMark(), step = span > 120 ? 50 : span > 60 ? 20 : span > 25 ? 10 : span > 10 ? 5 : 1;
    const clear = (k: number) => { if (!pills.length) return true; const w = digitsW(`#${k + 1}`, 10.5), x = X(k) + bw / 2 - w / 2; return !pills.some(p => x < p.x + p.w + 4 && x + w > p.x - 4) };
    let a = `<line x1="${L}" x2="${L + iw}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--chart-base)"/>`
      + `<text class="ax" data-ax="yl" x="${L - 6}" y="${T + 4}" text-anchor="end">${esc(o.fmt(o.rows[top].v))}</text>`
      + `<text class="ax" data-ax="yl" x="${L - 6}" y="${T + ih}" text-anchor="end">${esc(o.fmt(o.rows[bot].v))}</text>`;
    for (let k = Math.ceil(Z.z0 / step) * step; k < Z.z1; k += step) if ((k > 0 || step === 1) && clear(k)) a += `<text class="ax" data-ax="x" x="${(X(k) + bw / 2).toFixed(1)}" y="${T + ih + 16}" text-anchor="middle">#${k + 1}</text>`;
    dax.innerHTML = a;
    // the hover layers read the tick labels when made: made again for the new labels
    ax.hide(); sx.hide(); svg.querySelectorAll('g.axh').forEach(g => g.remove());
    ax = axHover(svg, [L, L + iw]); sx = axHover(svg, [L, L + iw]);
    mark(selI());
  };
  const at = (e: MouseEvent) => { const b = svg.getBoundingClientRect(); return Math.max(0, Math.min(n - 1, Math.floor(Z.z0 + ((e.clientX - b.left - L) / iw) * (Z.z1 - Z.z0)))) };
  const chips = (i: number) => [{ ax: 'yl' as const, x: L - 6, y: Y(vals[i]) + 3.5, a: 'end' as const, t: o.fmt(o.rows[i].v) }, { ax: 'x' as const, x: X(i) + bw / 2, y: T + ih + 16, a: 'middle' as const, t: `${o.rows[i].t} · #${i + 1}` }];
  /** the selected stock's mark: a dashed line through its bar, its value and its ticker held on the axes */
  const mark = (i: number | null) => {
    dm.innerHTML = ''; sx.hide();
    if (i === null || i < Z.z0 - 1 || i >= Z.z1) return;
    const x = X(i) + bw / 2;
    dm.innerHTML = `<line x1="${x}" x2="${x}" y1="${T}" y2="${T + ih}" class="hvl"/>`;
    sx.show({ chips: chips(i) });
  };
  const selI = () => { const t = o.sel(); const i = t ? o.rows.findIndex(r => r.t === t) : -1; return i < 0 ? null : i };
  /** the hover (C1): the crosshair at the bar under the pointer and at the pointer's height, the value and the ticker on the axes */
  const hover = (i: number, my: number) => {
    const x = X(i) + bw / 2, y = Math.max(T, Math.min(T + ih, my));
    dm.innerHTML = ''; sx.hide();
    ax.show({ lines: [[x, T, x, T + ih], [L, y, L + iw, y]], chips: chips(i) });
  };
  DISTS.set(host, () => mark(selI()));
  DISTR.set(host, () => { if (down === null) axes() });
  let down: number | null = null, moved = false, before: [number, number] | null = null;
  /** the drag ends: `keep` its range, or (Escape, a gesture the browser took) the one before it */
  const end = (keep: boolean) => { removeEventListener('keydown', onEsc, true); down = null; const was = live; live = null; if (was) o.range(keep ? was : before, true); axes() };
  const onEsc = (k: KeyboardEvent) => { if (k.key !== 'Escape' || down === null || !moved) return; k.preventDefault(); k.stopImmediatePropagation(); end(false) };   // the window stays open
  svg.onpointerdown = e => { if (e.button !== 0) return; down = at(e); moved = false; before = o.picked(); addEventListener('keydown', onEsc, true); svg.setPointerCapture(e.pointerId) };
  svg.onpointermove = e => {
    const i = at(e), my = e.clientY - svg.getBoundingClientRect().top;
    if (down === null || !moved && Math.abs(i - down) <= 1) { hover(i, my); return }
    moved = true;
    const r: [number, number] = [Math.min(i, down), Math.max(i, down)];
    if (live && live[0] === r[0] && live[1] === r[1]) return;
    live = r; o.range(r, false); axes();
  };
  svg.onpointerup = e => { if (down === null) return; const i = at(e), was = moved; end(true); if (!was) o.pick(o.rows[i].t) };
  svg.onpointercancel = () => { if (down !== null) end(false) };
  svg.onpointerleave = () => { if (down === null) { ax.hide(); mark(selI()) } };
  /* C15 (smooth, the user 2026-12-13): the window glides to where the wheel or a reset sends it; each turn of the wheel adds
     to that target, so a fast wheel zooms as far as its turns */
  Z.paint = () => paint();
  const step = () => {
    Z.raf = 0; const t = performance.now(), dt = Math.min(64, Math.max(1, t - (Z.last ?? t))); Z.last = t;
    if (Z.t0 === undefined || Z.t1 === undefined) return;
    Z.z0 = chase(Z.z0, Z.t0, dt); Z.z1 = chase(Z.z1, Z.t1, dt);
    const tol = (Z.t1 - Z.t0) * 1e-4, done = Math.abs(Z.z0 - Z.t0) < tol && Math.abs(Z.z1 - Z.t1) < tol;
    if (done) { Z.z0 = Z.t0; Z.z1 = Z.t1; Z.t0 = Z.t1 = undefined; delete host.dataset.glide; host.dispatchEvent(new Event('glideend', { bubbles: true })) }
    Z.paint?.();
    if (!done) Z.raf = requestAnimationFrame(step);
  };
  const glide = (a: number, b: number) => {
    if (reducedMotion()) { Z.z0 = a; Z.z1 = b; Z.t0 = Z.t1 = undefined; paint(); return }
    Z.t0 = a; Z.t1 = b; host.dataset.glide = '1'; if (!Z.raf) { Z.last = performance.now(); Z.raf = requestAnimationFrame(step) }
  };
  // the wheel zooms the ranks at the pointer (C2); the page never scrolls with it
  svg.addEventListener('wheel', e => {
    e.preventDefault();
    const b = svg.getBoundingClientRect(), fr = Math.max(0, Math.min(1, (e.clientX - b.left - L) / iw)), a0 = Z.t0 ?? Z.z0, a1 = Z.t1 ?? Z.z1, span = a1 - a0;
    /* EXEC-TERMINAL-REFINE R13 (the user 2026-12-15: "shift + scroll = horizontal scroll"; C2, C3): Shift + wheel, or a
       trackpad's sideways swipe, moves along the ranks by the pixels turned and keeps the span (the shared module's measure,
       as dateZoom); at the whole universe there is nowhere to move */
    if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
      const st = (wheelPx(e) * span) / Math.max(1, iw), [m0, m1] = clampWin(a0 + st, a1 + st, 0, n);
      if (m0 !== a0 || m1 !== a1) glide(m0, m1);
      hover(at(e), e.clientY - b.top); return;
    }
    const ns = Math.max(MIN, Math.min(n, span * wheelZoom(e))), c = a0 + fr * span;
    let t0 = c - fr * ns, t1 = t0 + ns;
    if (t0 < 0) { t1 -= t0; t0 = 0 } if (t1 > n) { t0 = Math.max(0, t0 - (t1 - n)); t1 = n }
    glide(t0, t1); hover(at(e), e.clientY - b.top);
  }, { passive: false });
  // C5: the reset control, or a double-click on the rank axis, gives the whole universe back
  const home = () => glide(0, n);
  rst.onclick = e => { e.stopPropagation(); home() };
  svg.addEventListener('dblclick', e => { if (e.clientY - svg.getBoundingClientRect().top > T + ih) home() });
  paint();
}

/* ============================== small helpers ============================== */
/** a tag of the FL24 level */
export const levelTag = (lv: string | null) => (lv ? `<span class="tg ${lv === 'bigAcc' || lv === 'acc' ? 'pos' : lv === 'bigDist' || lv === 'dist' ? 'neg' : ''}">${esc((W.f3.levels as Record<string, string>)[lv])}</span>` : '');
export const signedRp = (v: Num) => rp(v, true);
export const minus = MINUS;
