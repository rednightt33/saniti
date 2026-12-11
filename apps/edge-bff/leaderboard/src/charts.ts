/* EXEC-LEADERBOARD: the page's charts, hand-made SVG and HTML (the design system's charts.md: small and static charts are
   SVG), drawn at their box's pixel size. The scatter and the per-session charts take the shared hover and zoom of every
   EDGE chart (shared/chart-zoom.ts, EXEC-SELECT-HOVER): axis chips on hover, the scatter's wheel zoom, drag, Ctrl + drag
   box and Reset zoom; the per-session charts of Participants and Nego + Cash zoom their sessions as every EDGE date chart
   (D-24 made p1 and b1 alike; C1207-E02: both now hover and zoom, the wheel zooms only inside the chart). A selection
   redraws only the selected stock's layer (PAGE_PERFORMANCE rule 3). */
import { atAxis, axHover, dateView, dateZoom, isFullWin, clampWin, scatterView, scatterZoom, winTicks, stepDecimals, type AxLayer, type DWin, type Win } from '../../shared/chart-zoom.ts';
import { cls, dDay, dShort, esc, fin, MINUS, rp, rpAxis } from './fmt.ts';
import { squarify } from './model.ts';
import type { Num } from './types.ts';
import { W } from './words.ts';

export const sizeOf = (el: Element): [number, number] => { const r = el.getBoundingClientRect(); return [Math.max(40, Math.floor(r.width)), Math.max(40, Math.floor(r.height))] };

/* ============================== text widths and label room ============================== */
let ctx2d: CanvasRenderingContext2D | null | undefined, family = '';
/** a label's width in px at `px` and `weight`, measured with the page's own font (an estimate per character where no
    canvas exists, as in the unit tests: wide enough to never under-measure the page's digits and capitals) */
export function textW(t: string, px: number, weight = 400): number {
  if (ctx2d === undefined) { try { ctx2d = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null; family = ctx2d ? getComputedStyle(document.body).fontFamily : '' } catch { ctx2d = null } }
  if (ctx2d) { ctx2d.font = `${weight} ${px}px ${family || 'sans-serif'}`; return ctx2d.measureText(t).width }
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
export function listCol(head: string, sub: string, rows: ListRow[], opts: { start?: number; empty?: string; sel?: string | null; log?: boolean } = {}): string {
  const mag = (r: ListRow) => { const b = Math.abs(r.bar ?? r.v); return opts.log ? Math.log10(1 + b) : b };
  const mx = Math.max(1e-12, ...rows.map(mag));
  return `<div class="lbc"><div class="lbh"><b>${esc(head)}</b><span>${esc(sub)}</span></div>${rows.length ? rows.map((r, i) =>
    `<div class="lbr${r.t === opts.sel ? ' on' : ''}" data-t="${esc(r.t)}" tabindex="0" role="button" aria-pressed="${r.t === opts.sel}"${r.tip ? ` data-tip="${esc(r.tip)}"` : ''}><span class="rk">${(opts.start ?? 0) + i + 1}</span><b class="tk">${esc(r.t)}</b><span class="br"><i class="${r.tone}" style="width:${Math.max(2, (mag(r) / mx) * 100).toFixed(1)}%"></i></span><span class="vl ${r.tone === 'nv' ? '' : r.tone}">${esc(r.txt)}</span>${r.tag !== undefined ? `<span class="lv"><span class="tg ${r.tagCls ?? ''}">${esc(r.tag)}</span></span>` : ''}</div>`).join('') : `<div class="lbe">${esc(opts.empty ?? W.noRows)}</div>`}</div>`;
}

/* ============================== the treemap (f1 Map) ============================== */
/** one side's treemap: tile area = |net|, its shade by |net| ÷ the largest, the ticker and value on tiles large enough */
export function treemap(rows: ListRow[], w: number, h: number, sel: string | null): string {
  const rects = squarify(rows.map(r => Math.abs(r.v)), 0, 0, w, h), mx = Math.max(1, ...rows.map(r => Math.abs(r.v)));
  return `<svg class="tm" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(rows.map(r => `${r.t} ${r.txt}`).join(', '))}">${rects.map(q => {
    const r = rows[q.i], k = Math.abs(r.v) / mx, tone = r.tone === 'up' ? 'var(--up)' : 'var(--down)', pc = Math.round(30 + 70 * Math.sqrt(k));
    // a label shows only where it fits the tile (C1207-D07: "AMMN", "−Rp 25.3B" ran past small tiles): 6 px in from the
    // left, 4 px clear of the right edge
    const room = q.w - 12, mid = q.h > 16 && textW(r.t, 11, 600) <= room, big = mid && q.h > 30 && textW(r.txt, 10.5) <= room;
    return `<g class="tl${r.t === sel ? ' on' : ''}" data-t="${esc(r.t)}"${r.tip ? ` data-tip="${esc(r.tip)}"` : ''}><rect x="${(q.x + 1).toFixed(1)}" y="${(q.y + 1).toFixed(1)}" width="${Math.max(0, q.w - 2).toFixed(1)}" height="${Math.max(0, q.h - 2).toFixed(1)}" rx="3" fill="color-mix(in srgb, ${tone} ${pc}%, var(--surface))"/>${mid ? `<text x="${(q.x + 6).toFixed(1)}" y="${(q.y + 14).toFixed(1)}" class="tmt${pc > 70 ? ' inv' : ''}">${esc(r.t)}</text>` : ''}${big ? `<text x="${(q.x + 6).toFixed(1)}" y="${(q.y + 27).toFixed(1)}" class="tmv${pc > 70 ? ' inv' : ''}">${esc(r.txt)}</text>` : ''}</g>`;
  }).join('')}</svg>`;
}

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
}
const SCATTERS = new Map<HTMLElement, { sel(): void; peek(t: string | null): boolean }>();
const liveScatters = () => { for (const el of [...SCATTERS.keys()]) if (!el.isConnected) SCATTERS.delete(el); return [...SCATTERS.values()] };
/** the selection moved: every drawn scatter redraws its marker layer only */
export const scattersSelect = () => liveScatters().forEach(s => s.sel());
export const scatterPeek = (host: HTMLElement, t: string | null) => SCATTERS.get(host)?.peek(t) ?? false;
export function drawScatter(host: HTMLElement, o: ScatterSpec) {
  host.querySelector(':scope > svg')?.remove();
  const [w, h] = sizeOf(host), L = 56, Rr = 12, T = 10, B = 40, iw = w - L - Rr, ih = h - T - B;
  const z = scatterView(o.id, o.key, o.F), plot = { L, R: L + iw, T, B: T + ih };
  let P: (Dot & { px: number; py: number })[] = [], ax: AxLayer | null = null, peekT: string | null = null;
  let tip = host.querySelector(':scope > .ctip') as HTMLElement | null;
  if (!tip) { tip = document.createElement('div'); tip.className = 'ctip'; tip.hidden = true; host.appendChild(tip) }
  const X = (v: number) => L + ((v - z.x0) / (z.x1 - z.x0)) * iw, Y = (v: number) => T + ih - ((v - z.y0) / (z.y1 - z.y0)) * ih;
  function paint() {
    const full = isFullWin(z, o.F), cid = `cl-${o.id}`;
    let s = `<svg class="scv" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><defs><clipPath id="${cid}"><rect x="${L}" y="${T}" width="${iw}" height="${ih}"/></clipPath></defs>`;
    const yt = full ? o.yTicks.filter(([v]) => v >= z.y0 && v <= z.y1) : winTicks(z.y0, z.y1, 4).out.map(v => [v, o.yChip(v)] as [number, string]);
    const xt = spaceTicks(full ? o.xTicks.filter(([v]) => v >= z.x0 && v <= z.x1) : winTicks(z.x0, z.x1, 4).out.map(v => [v, o.xChip(v)] as [number, string]), X, t => textW(t, 10.5));
    for (const [v, lb] of yt) { const y = Y(v); s += `<line x1="${L}" x2="${L + iw}" y1="${y}" y2="${y}" stroke="var(--chart-grid)"/><text class="ax" data-ax="yl" x="${L - 6}" y="${y + 3.5}" text-anchor="end">${esc(lb)}</text>` }
    for (const [v, lb] of xt) { const x = X(v); s += `<text class="ax" data-ax="x" x="${x}" y="${T + ih + 15}" text-anchor="middle">${esc(lb)}</text>` }
    s += `<g clip-path="url(#${cid})">`;
    for (const v of o.refX ?? []) s += `<line x1="${X(v)}" x2="${X(v)}" y1="${T}" y2="${T + ih}" stroke="var(--chart-base)"/>`;
    for (const v of o.refY ?? []) s += `<line x1="${L}" x2="${L + iw}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--chart-base)"/>`;
    for (const v of o.refYDash ?? []) s += `<line x1="${L}" x2="${L + iw}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--chart-base)" stroke-dasharray="4 3"/>`;
    P = o.dots.filter(d => full || (d.x >= z.x0 && d.x <= z.x1 && d.y >= z.y0 && d.y <= z.y1)).map(d => ({ ...d, px: X(Math.max(z.x0, Math.min(z.x1, d.x))), py: Y(Math.max(z.y0, Math.min(z.y1, d.y))) }));
    const order = (d: Dot) => (d.tone === 'mute' ? 0 : 1);
    for (const d of P.slice().sort((a, b) => order(a) - order(b))) s += `<circle class="dt ${d.tone}" data-t="${esc(d.t)}" cx="${d.px.toFixed(1)}" cy="${d.py.toFixed(1)}" r="${d.r.toFixed(1)}"/>`;
    // labels: the marked dots, then (zoomed in) every dot in view, never over another label (UD169, the user 2026-12-09:
    // "zoom in seharusnya reveal zoomed in tickers": the grey dots get their ticker too, the marked and the larger first)
    const boxes: Box[] = [];
    const rank = (d: Dot) => (d.label ? 2 : 0) + (d.tone !== 'mute' ? 1 : 0);
    const want = full ? P.filter(d => d.label) : P.slice().sort((a, b) => rank(b) - rank(a) || b.r - a.r).slice(0, 120);
    for (const d of want) {
      const b = placeLabel(d.px, d.py, d.r, textW(d.t, 10.5, 600) + 2, { L, R: L + iw, T, B: T + ih }, boxes); if (!b) continue;
      boxes.push(b); s += `<text class="lbl" data-t="${esc(d.t)}" x="${b[0].toFixed(1)}" y="${(b[1] + 9).toFixed(1)}">${esc(d.t)}</text>`;
    }
    s += `</g>`;
    if (o.quads) s += `<text class="qd" x="${L + 4}" y="${T + ih - 6}">${esc(o.quads[0])}</text><text class="qd" x="${L + iw - 4}" y="${T + ih - 6}" text-anchor="end">${esc(o.quads[1])}</text>`;
    s += `<text class="axt" x="${L + iw / 2}" y="${h - 4}" text-anchor="middle">${esc(o.xTitle)}</text><text class="axt" transform="rotate(-90 12 ${T + ih / 2})" x="12" y="${T + ih / 2}" text-anchor="middle">${esc(o.yTitle)}</text>`;
    host.insertAdjacentHTML('afterbegin', s + '<g class="selg"></g></svg>');
    host.querySelectorAll(':scope > svg').forEach((x, i) => { if (i) x.remove() });
    ax = axHover(host.querySelector(':scope > svg') as SVGSVGElement, [L, L + iw]);
    drawSel();
  }
  function drawSel() {
    const g = host.querySelector(':scope > svg > g.selg'); if (!g) return;
    let s = '';
    for (const [t, c] of [[o.sel(), 'selm'], [peekT, 'selm pkm']] as [string | null, string][]) {
      const d = t ? P.find(x => x.t === t) : null; if (!d) continue;
      s += `<circle class="${c}" cx="${d.px.toFixed(1)}" cy="${d.py.toFixed(1)}" r="${Math.max(5, d.r + 1.5).toFixed(1)}"/>`;
      if (!host.querySelector(`:scope > svg text.lbl[data-t="${CSS.escape(d.t)}"]`)) {
        // the picked stock's label: the same four places as every label (C1207-F10), right above the dot if none is free
        const b = placeLabel(d.px, d.py, d.r + 1, textW(d.t, 10.5, 600) + 2, { L, R: L + iw, T, B: T + ih }, []) ?? [d.px + d.r + 3, d.py - d.r - 11, 0, 11];
        s += `<text class="lbl sell" x="${b[0].toFixed(1)}" y="${(b[1] + 9).toFixed(1)}">${esc(d.t)}</text>`;
      }
    }
    g.innerHTML = s;
  }
  function peek(t: string | null): boolean {
    peekT = t; if (!t) { drawSel(); return true }
    const d = o.dots.find(x => x.t === t); if (!d) { peekT = null; drawSel(); return false }
    if (!(d.x >= z.x0 && d.x <= z.x1 && d.y >= z.y0 && d.y <= z.y1)) { z.x0 = o.F.x0; z.x1 = o.F.x1; z.y0 = o.F.y0; z.y1 = o.F.y1; again() }
    else drawSel();
    return true;
  }
  const near = (mx: number, my: number) => { let b: typeof P[0] | null = null, bd = 196; for (const d of P) { const q = (d.px - mx) ** 2 + (d.py - my) ** 2; if (q < bd) { bd = q; b = d } } return b };
  const again = () => { host.querySelector(':scope > svg')?.remove(); paint() };
  SCATTERS.set(host, { sel: drawSel, peek });
  if (!o.dots.length) { host.classList.add('nodata'); return }
  host.classList.remove('nodata');
  paint();
  scatterZoom(host, {
    z, F: o.F, svg: () => host.querySelector(':scope > svg') as SVGSVGElement | null, plot: () => plot, paint: () => { again(); if (tip) tip.hidden = true }, reset: W.resetZoom, box: true,
    hover: (mx, my) => {
      const vx = z.x0 + ((mx - L) / iw) * (z.x1 - z.x0), vy = z.y0 + ((T + ih - my) / ih) * (z.y1 - z.y0);
      ax?.show({ lines: [[mx, T, mx, T + ih], [L, my, L + iw, my]], chips: [{ ax: 'yl', x: L - 6, y: my + 3.5, a: 'end', t: o.yChip(vy) }, { ax: 'x', x: mx, y: T + ih + 15, a: 'middle', t: o.xChip(vx) }] });
      const d = near(mx, my); if (!d || !tip) { if (tip) tip.hidden = true; return false }
      tip.innerHTML = d.tip; tip.hidden = false;
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      tip.style.left = Math.max(0, Math.min(w - tw, d.px > w / 2 ? d.px - tw - 12 : d.px + 12)) + 'px'; tip.style.top = Math.max(0, Math.min(h - th, d.py - 20)) + 'px';
      return true;
    },
    leave: () => { ax?.hide(); if (tip) tip.hidden = true },
  });
  host.onclick = e => { const sv = host.querySelector(':scope > svg') as SVGSVGElement | null; if (!sv) return; const b = sv.getBoundingClientRect(), d = near(e.clientX - b.left, e.clientY - b.top); if (d) o.pick(d.t) };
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
}
/** the session under the pointer at `mx` (svg px) of a chart whose x window is [z0, z1] in session slots (session i spans
    [i, i + 1]), kept inside the sessions in view (C1207-E02: the per-session charts' crosshair) */
export function sessAt(mx: number, L: number, iw: number, z0: number, z1: number, n: number): number {
  const u = z0 + ((mx - L) / iw) * (z1 - z0), lo = Math.max(0, Math.ceil(z0 - 0.5)), hi = Math.min(n - 1, Math.floor(z1 - 0.5));
  return Math.max(lo, Math.min(Math.max(lo, hi), Math.floor(u)));
}
/** the per-session chart with the hover and the zoom every EDGE date chart has (shared/chart-zoom.ts dateZoom, handoff
    1C; C1207-E02: it drew with no view, so the crosshair and the tooltip never showed): a crosshair with the date's chip and
    a tooltip of the session; the wheel zooms the sessions inside the chart, Shift + wheel moves along them, a drag pans,
    a drag on an axis stretches it, Reset zoom. The band's label sits above the plot, never on a bar (C1207-E06). */
export function drawSessions(host: HTMLElement, o: SessSpec) {
  host.querySelector(':scope > svg')?.remove();
  const n = o.dates.length; if (!n) return;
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
  function paint() {
    const fullY = atAxis(z as never, F as never, 'y'), bw = Math.max(1, (iw / (z.x1 - z.x0)) * 0.7);
    let s = `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><defs><clipPath id="${cid}"><rect x="${L}" y="${T}" width="${iw}" height="${ih}"/></clipPath></defs>`;
    for (const v of (fullY ? yt.out : winTicks(z.y0, z.y1, 4).out).filter(v => v >= z.y0 - 1e-9 && v <= z.y1 + 1e-9)) { const y = Y(v); s += `<line x1="${L}" x2="${L + iw}" y1="${y}" y2="${y}" stroke="${v === 0 ? 'var(--chart-base)' : 'var(--chart-grid)'}"/><text class="ax" data-ax="yl" x="${L - 6}" y="${y + 3.5}" text-anchor="end">${esc(rpAxis(v))}</text>` }
    s += `<g clip-path="url(#${cid})">`;
    if (o.band && n > o.band.n) { const x = X(n - o.band.n); s += `<rect class="band" x="${x}" y="${T}" width="${Math.max(0, L + iw - x)}" height="${ih}"/>` }
    const i0 = Math.max(0, Math.floor(z.x0) - 1), i1 = Math.min(n - 1, Math.ceil(z.x1));
    for (let i = i0; i <= i1; i++) {
      let acc = 0;
      for (const b of o.bars) {
        const v = b.v[i]; if (!fin(v) || v === 0) continue;
        if (stacked) { const ya = Y(acc), yb = Y(acc + v); s += `<rect x="${(X(i + 0.5) - bw / 2).toFixed(1)}" y="${Math.min(ya, yb).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.abs(yb - ya).toFixed(1)}" fill="${b.color}"/>`; acc += v }
        else { const ya = Y(0), yb = Y(v); s += `<rect class="${v > 0 ? 'bup' : 'bdn'}${o.band && i < n - o.band.n ? ' fade' : ''}" x="${(X(i + 0.5) - bw / 2).toFixed(1)}" y="${Math.min(ya, yb).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0.5, Math.abs(yb - ya)).toFixed(1)}"/>` }
      }
    }
    if (o.right && rr) s += `<path class="ln" d="${path(o.right.v, RY, !!o.right.join)}" fill="none" stroke="${o.right.color}" stroke-width="1.6" stroke-linejoin="round"/>`;
    if (o.extra && er) s += `<path class="ln2" d="${path(o.extra.v, v => T + ih - ((v - er[0]) / (er[1] - er[0] || 1)) * ih, false)}" fill="none" stroke="${o.extra.color}" stroke-width="1.6" stroke-linejoin="round"/>`;
    s += `</g>`;
    // the band's label in the margin above the plot, from the band's left edge (or the plot's, zoomed past it)
    const bx = o.band && n > o.band.n ? X(n - o.band.n) : null;
    if (o.band && bx !== null && bx < L + iw) s += `<text class="ax bandl" x="${(Math.max(L, Math.min(L + iw - 60, bx)) + 2).toFixed(1)}" y="${T - 7}">${esc(o.band.label)}</text>`;
    if (o.right && rr) for (const v of winTicks(z.r0 as number, z.r1 as number, 4).out) { const y = RY(v); if (y >= T && y <= T + ih) s += `<text class="ax" data-ax="yr" x="${L + iw + 6}" y="${y + 3.5}">${esc(o.right.fmt(v))}</text>` }
    const a0 = Math.max(0, Math.ceil(z.x0 - 0.5)), b0 = Math.min(n - 1, Math.floor(z.x1 - 0.5)), k = Math.min(4, Math.max(2, Math.floor(iw / 110)), b0 - a0 + 1);
    for (let j = 0; j < k; j++) { const i = k === 1 ? a0 : Math.round(a0 + (j / (k - 1)) * (b0 - a0)); s += `<text class="ax" data-ax="x" x="${X(i + 0.5)}" y="${T + ih + 15}" text-anchor="${k > 1 && j === 0 ? 'start' : k > 1 && j === k - 1 ? 'end' : 'middle'}">${esc(dShort(o.dates[i]))}</text>` }
    host.querySelector(':scope > svg')?.remove();
    host.insertAdjacentHTML('afterbegin', s + '</svg>');
    svg = host.querySelector(':scope > svg') as SVGSVGElement; ax = axHover(svg, [L, L + iw]);
  }
  let lastY: number | null = null;
  function hover(mx: number, my: number | null = lastY) {
    const i = sessAt(mx, L, iw, z.x0, z.x1, n), x = X(i + 0.5); last = mx; lastY = my;
    const rows = [...o.bars.map(b => [b.name, fin(b.v[i]) ? o.barFmt(b.v[i] as number) : '—', fin(b.v[i]) ? cls(b.v[i]) : '', b.color]), ...(o.right ? [[o.right.name, fin(o.right.v[i]) ? o.right.fmt(o.right.v[i] as number) : '—', '', o.right.color]] : []), ...(o.extra ? [[o.extra.name, fin(o.extra.v[i]) ? o.extra.fmt(o.extra.v[i] as number) : '—', '', o.extra.color]] : [])];
    // UD167 (the user 2026-12-09: "label nilai di sumbu Y saat hover"): a horizontal line at the pointer with its value on
    // the left axis (and on the right axis when the chart has one), as the date's chip on the X axis
    const yIn = my !== null && my >= T && my <= T + ih, yv = yIn ? z.y0 + ((T + ih - (my as number)) / ih) * (z.y1 - z.y0) : 0;
    const rv = yIn && o.right && rr ? (z.r0 as number) + ((T + ih - (my as number)) / ih) * ((z.r1 as number) - (z.r0 as number)) : null;
    ax?.show({ lines: [[x, T, x, T + ih], ...(yIn ? [[L, my as number, L + iw, my as number] as [number, number, number, number]] : [])],
      chips: [{ ax: 'x', x, y: T + ih + 15, a: 'middle', t: dShort(o.dates[i]) },
        ...(yIn ? [{ ax: 'yl' as const, x: L - 6, y: (my as number) + 3.5, a: 'end' as const, t: rpAxis(yv) }] : []),
        ...(rv !== null && o.right ? [{ ax: 'yr' as const, x: L + iw + 6, y: (my as number) + 3.5, a: 'start' as const, t: o.right.fmt(rv) }] : [])] });
    if (!tip) return;
    tip.innerHTML = `<span class="d">${esc(dDay(o.dates[i]))}</span>${rows.map(([a, b, c, col]) => `<div class="r"><span>${col && !stacked && a === o.bars[0]?.name && o.bars.length === 1 ? '' : `<i style="background:${col}"></i>`}${esc(a)}</span><b class="${c}">${esc(b)}</b></div>`).join('')}`;
    tip.hidden = false; const tw = tip.offsetWidth; tip.style.left = Math.max(0, Math.min(w - tw, x > w / 2 ? x - tw - 10 : x + 10)) + 'px'; tip.style.top = T + 'px';
  }
  const leave = () => { last = null; lastY = null; ax?.hide(); if (tip) tip.hidden = true };
  paint();
  dateZoom(host, {
    view: () => ({ z, F }), svg: () => svg, plot: () => ({ L, R: L + iw, T, B: T + ih }), min: { x: 4 }, reset: W.resetZoom,
    paint: () => { paint(); if (last !== null) hover(last) },
    hover: (mx, my) => { hover(mx, my) },
    leave,
  });
}

/* ============================== the rank chart of a window (every stock in rank order) ============================== */
export interface DistSpec { rows: { t: string; v: number }[]; listed: Set<string>; fmt(v: number): string; log: boolean; sel(): string | null; pick(t: string): void; range(a: number, b: number): void }
export function drawDist(host: HTMLElement, o: DistSpec) {
  host.innerHTML = '';
  const [w, h] = sizeOf(host), L = 62, Rr = 8, T = 18, B = 8, iw = w - L - Rr, ih = h - T - B, n = o.rows.length;
  if (!n) return;
  const f = (v: number) => (o.log ? Math.sign(v) * Math.log10(1 + Math.abs(v) / 1e6) : v);
  const vals = o.rows.map(r => f(r.v)), hi = Math.max(0, ...vals), lo = Math.min(0, ...vals), Y = (u: number) => T + ((hi - u) / (hi - lo || 1)) * ih, X = (i: number) => L + (i / n) * iw, bw = Math.max(0.6, iw / n);
  let s = `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><line x1="${L}" x2="${L + iw}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--chart-base)"/>`;
  o.rows.forEach((r, i) => { const y = Y(vals[i]), y0 = Y(0); s += `<rect class="${o.listed.has(r.t) ? (r.v > 0 ? 'bup' : 'bdn') : 'bmu'}" x="${X(i).toFixed(2)}" y="${Math.min(y, y0).toFixed(1)}" width="${bw.toFixed(2)}" height="${Math.max(0.5, Math.abs(y - y0)).toFixed(1)}"/>` });
  s += `<text class="ax" x="${L - 6}" y="${T + 4}" text-anchor="end">${esc(o.fmt(o.rows[0].v))}</text><text class="ax" x="${L - 6}" y="${T + ih}" text-anchor="end">${esc(o.fmt(o.rows[n - 1].v))}</text><g class="dm"></g><rect class="dr" x="0" y="${T}" width="0" height="${ih}" visibility="hidden"/></svg>`;
  host.innerHTML = s;
  const svg = host.querySelector('svg') as SVGSVGElement, dm = svg.querySelector('.dm') as SVGGElement, dr = svg.querySelector('.dr') as SVGRectElement;
  const at = (e: MouseEvent) => { const b = svg.getBoundingClientRect(); return Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - b.left - L) / iw) * n))) };
  const mark = (i: number | null) => { if (i === null) { dm.innerHTML = ''; return } const r = o.rows[i], x = X(i) + bw / 2; dm.innerHTML = `<line x1="${x}" x2="${x}" y1="${T}" y2="${T + ih}" class="hvl"/><text class="ax dmt" x="${Math.min(L + iw - 4, Math.max(L + 4, x))}" y="${T - 6}" text-anchor="${x > L + iw * 0.7 ? 'end' : 'start'}">${esc(r.t)} ${esc(o.fmt(r.v))}</text>` };
  const selI = () => { const t = o.sel(); const i = t ? o.rows.findIndex(r => r.t === t) : -1; return i < 0 ? null : i };
  mark(selI());
  let down: number | null = null, moved = false;
  svg.onpointerdown = e => { if (e.button !== 0) return; down = at(e); moved = false; svg.setPointerCapture(e.pointerId) };
  svg.onpointermove = e => {
    const i = at(e);
    if (down !== null && Math.abs(i - down) > 1) { moved = true; const a = Math.min(i, down), b = Math.max(i, down); dr.setAttribute('visibility', 'visible'); dr.setAttribute('x', String(X(a))); dr.setAttribute('width', String(X(b + 1) - X(a))) }
    else mark(i);
  };
  svg.onpointerup = e => { const i = at(e); if (down !== null) { if (moved) o.range(Math.min(i, down), Math.max(i, down)); else o.pick(o.rows[i].t) } down = null; dr.setAttribute('visibility', 'hidden') };
  svg.onpointerleave = () => { if (down === null) mark(selI()) };
}

/* ============================== small helpers ============================== */
/** a tag of the FL24 level */
export const levelTag = (lv: string | null) => (lv ? `<span class="tg ${lv === 'bigAcc' || lv === 'acc' ? 'pos' : lv === 'bigDist' || lv === 'dist' ? 'neg' : ''}">${esc((W.f3.levels as Record<string, string>)[lv])}</span>` : '');
export const signedRp = (v: Num) => rp(v, true);
export const minus = MINUS;
