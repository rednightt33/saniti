/* EXEC-BROKER-PNL P5: the three cards of the Charts row and the side panel (the prototype's drawScatter 1511, renderTrap
   1805, invChart 1870, renderInv 1914, sidePanel 1955). The scatter and the inventory chart are hand-drawn SVG with the
   shared zoom module (apps/edge-bff/shared/chart-zoom.ts, handoff v2 1A/1B/1C, as the Sector Analysis page's W4 charts);
   the price chart of the cost card is lightweight-charts (lw.ts). The table's figures come from the published files; a
   card's broker list and charts come from the selected stock's own walk (state.ts detail). */
import * as M from './model.ts';
import { atRest, axHover, clampWin, dateView, dateZoom, isFullWin, scatterView, scatterZoom, stepDecimals, widen, winTicks, zoomSync, EASE_MS, type AxLayer, type DWin, type Win } from '../../shared/chart-zoom.ts';
import { smoothClear, smoothDraw, smoothRepaint, widthOf, type Ink } from '../../shared/smooth-scatter.ts';
import { S, UI, GCOL, TOPS, filtTxt, hooks, perLabel, setTop, topN, type Detail } from './state.ts';
import { bgList, bgPill, bgWire, bgName, GCOLV, gk, pinSync, pinToggle, pinsFor, type Grp } from './groups.ts';
import { closeStart, lwChart, type RsHost } from './lw.ts';
import { BEH, BSH, W } from './words.ts';
import { logo } from './logos.ts';
import { legendHtml, wireLegend, type LegendItem } from '../../shared/legend.ts';
import { pct } from '../../shared/fmt.ts';
import { fitList } from '../../shared/table-fit.ts';
import { ariaSort, clickSort, keysOf, markHtml, noteHtml, orderBy, roomAttr, type SortKey } from './sort.ts';

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T | null;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const esc = M.esc;
/** a card's expand button (EXEC-UI-CONSISTENCY decision 4): an icon button with the sprite's expand icon, at the right end
    of the card's title row; it opens the card's window (shared/expand-window.ts, windows.ts) */
export const fwx = (id: string, label: string) => `<button class="iconbtn sm fwx" type="button" data-fw="${id}" aria-label="${esc(W.win.expand(label))}" title="${W.win.expandTip}"><svg class="ic" aria-hidden="true"><use href="#i-expand"/></svg></button>`;
export const bkTag = (p: { side: string; key: string }) => `<span class="bk ${p.side === 'D' ? 'd' : 'f'}">${esc(p.key)}</span>`;
/** check C1207-G04: a stock's corporate actions whose broker basis is open and whose ex date falls inside the period (its
    figures mix two bases), in words; '' when none */
export function basisText(t: string, per: { from: string; to: string } | null | undefined): string {
  if (!per) return '';
  return M.openIn(S.u?.open.get(t), per.from, per.to).map(b => W.basis.action(b.type, M.fDY(b.ex), b.status)).join('; ');
}
/** its mark beside the stock's ticker (the Stocks table, the depth list) */
export function basisTag(t: string, per: { from: string; to: string } | null | undefined): string {
  const s = basisText(t, per);
  return s ? `<span class="bso" title="${esc(W.basis.tip(s))}" aria-label="${esc(W.basis.tip(s))}">${W.basis.tag}</span>` : '';
}
export function sizeOf(el: Element): [number, number] { const r = el.getBoundingClientRect(); return [Math.max(10, Math.floor(r.width)), Math.max(10, Math.floor(r.height))] }
/** sort headers of a card list (T9, the shared rule: sort.ts): `keys` the order shown; click, Enter or Space sorts */
export const sortHead = (keys: SortKey[], k: string, l: string, c = '', tip: string = W.table.sortTip) =>
  `<span data-s="${k}" class="${c}${keys.some(x => x.k === k) ? ' on' : ''}" role="columnheader" aria-sort="${ariaSort(keys, k)}" tabindex="0" title="${esc(tip)}"${roomAttr(l)}>${l}${markHtml(keys, k)}</span>`;
/** a card list's headers and its Clear sort: `get`/`set` the viewer's keys (UI.TSORT, UI.ISORT), `base` the list's default */
export function wireSort(el: ParentNode, get: () => SortKey[], set: (v: SortKey[]) => void, base: SortKey[], redraw: () => void, textKeys: string[]) {
  $$('[data-s]', el).forEach(h => {
    const go = () => { const k = h.dataset.s as string; set(clickSort(get(), base, k, textKeys.includes(k))); redraw() };
    h.addEventListener('click', go); h.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go() } });
  });
  $$('[data-sclr]', el).forEach(b => b.addEventListener('click', e => { e.stopPropagation(); set([]); redraw() }));
}
/** column widths from the content: every cell measured at max-content, then fixed (prototype measureCols) */
export function measureCols(host: HTMLElement, html: string, sel: string): number[] {
  const m = document.createElement('div'); m.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden'; m.innerHTML = html; host.appendChild(m);
  const rows = $$(sel, m), n = rows[0] ? rows[0].children.length : 0, w = new Array(n).fill(0);
  rows.forEach(r => [...r.children].forEach((c, i) => { w[i] = Math.max(w[i], Math.ceil(c.getBoundingClientRect().width)) }));
  m.remove(); return w;
}
/** the body of a card while its stock is read, or when it cannot be (D-12: every card says what happened) */
export function pending(d: Detail | null): string | null {
  if (!d || d.state === 'ready') return null;
  if (d.state === 'loading') return `<div class="tc-empty" role="status">${W.side.loading}</div>`;
  if (d.state === 'short') return `<div class="tc-empty">${W.stock.short}</div>`;
  return `<div class="tc-empty">${esc(d.err?.message || W.stock.failed)} <button type="button" class="btn sm" data-retry-stock>${W.stock.retry}</button></div>`;
}

/* ================= the scatter: depth (or gain) vs size (1B; prototype 1511-1632) ================= */
/** UD130: the labels tried at most (Top 100 and All); a label that would overlap another label or a full dot is left out */
export const LABEL_MAX = 100;
/** UD169: the faint dots labelled at most, where a label fits (a full window of 800 stocks places a few hundred) */
export const FAINT_LABEL_MAX = 400;
/** the Top 30 / Top 100 / All choice of the chart (UD130), in its card's head and in its window's strip */
export function topSeg(uw: boolean) {
  return `<div class="seg sm topn" role="group" aria-label="${esc(W.scatter.top)}" data-top>${TOPS.map(v => `<button type="button" data-v="${v}" class="${UI.TOP === v ? 'on' : ''}" aria-pressed="${UI.TOP === v}" title="${esc(W.scatter.topTip(v, uw, LABEL_MAX))}">${esc(W.scatter.topL[v])}</button>`).join('')}</div>`;
}
/** a Top button: the choice is kept for this browser (state.ts setTop); the charts alone are drawn again (hooks.top) */
export function wireTop(root: ParentNode) {
  $$('[data-top] button', root).forEach(b => b.addEventListener('click', () => { if (UI.TOP === b.dataset.v) return; setTop(b.dataset.v as string); hooks.top() }));
}
/** the Top buttons of every drawing (the card's and the window's) marked with the choice */
export function markTop() { $$('[data-top] button').forEach(b => { const on = b.dataset.v === UI.TOP; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)) }) }
/* the drawn scatters (the card's and the depth window's), for the light updates: a selection moves their marker only, a
   Top N choice draws them again (the user 2026-12-06: "kalau klik tidak perlu merubah whole chart karena akan berat") */
const SCATTERS = new Map<HTMLElement, { sel(): void; redraw(): void; peek(t: string | null): boolean }>();
/** a stock marked on a scatter without selecting it (the depth window's ticker search, UD142), per chart */
const PEEK = new Map<string, string>();
/** mark `t` on the scatter drawn in `cv` (the same marker as the selected stock) and centre the view on it; null: no mark.
    false when the chart does not show `t` */
export function scatterPeek(cv: HTMLElement | null, t: string | null): boolean { const s = cv && SCATTERS.get(cv); return s ? s.peek(t) : false }
const live = () => { for (const el of [...SCATTERS.keys()]) if (!el.isConnected) SCATTERS.delete(el); return [...SCATTERS.values()] };
export const scattersSelect = () => live().forEach(s => s.sel());
export const scattersRedraw = () => live().forEach(s => s.redraw());
/* the plot follows its card's box, whatever changed it (KNOWN SLOP KS-02): the selected stock's card may take the whole row after
   the scatter was drawn (renderTrap's tc-full), and a drawing kept from the narrower box stood 328 px wide in a 646 px card */
const DRAWN = new WeakMap<Element, string>(), box = (el: Element) => sizeOf(el).join('x'); let boxRaf = 0;
const boxRo = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => { if (boxRaf) return; boxRaf = requestAnimationFrame(() => { boxRaf = 0; live();
  for (const [el, s] of [...SCATTERS]) if (el.clientWidth && el.clientHeight && DRAWN.get(el) !== box(el)) s.redraw() }) });
/** quads: the plates outside the plot (the window); onView: the stocks in view after each drawing, null at the full view
    (the depth window's list follows it) */
/** `sel`: the stock this scatter marks (a window's own pick, the user 2026-12-06: a window does not change the page; the
    page's selection otherwise), `pick`: a dot pressed (the page's selection otherwise) */
/** `faint`: the faint dots labelled where a label fits (UD169; the window only since UD188, the user 2026-12-10: "Revert
    kondisi hanya untuk non expandable ke kondisi sebelumnya"); `cross`: the marked stock carries the hover's crosshair and
    axis chips while the pointer is away (UD188, the window: "ada garis Y-axis dan X-axis ... beserta dengan Y-label dan
    X-label") */
export interface ScatterOpt { quads?: 'out'; onSel?: () => void; onView?: (inView: Set<string> | null) => void; sel?: () => string | null; pick?: (t: string) => void; faint?: boolean; cross?: boolean }
export function drawScatter(cv: HTMLElement, rows: M.Row[], mode: 'uw' | 'pf', noteEl: HTMLElement, opt: ScatterOpt = {}) {
  const pts = rows.filter(r => r.n > 0 && M.fin(r.dpt) && r.val !== 0);
  // UD130 (the user 2026-12-06: "Hanya yang terbesar"): the top N by the size the chart shows are drawn in full and
  // labelled, the rest faint behind them; the selected stock is always drawn and marked, inside the top N or not, on a
  // layer of its own over them (a selection redraws that layer only)
  // zoomed in (the user 2026-12-06: "kalau zoom in, in enough, keluarin saja nama tickernya"), the top N are the largest of
  // the stocks in view, so a closer view draws and labels more of its own stocks; at the full view, of all of them
  const N = topN(UI.TOP), topAll = M.topBySize(pts, N);
  let top = topAll;
  const selT = () => (opt.sel ? opt.sel() : S.SEL);
  const full_ = (t: string) => top.has(t) || t === selT();
  cv.querySelector(':scope > svg')?.remove();
  SCATTERS.set(cv, { sel: () => drawSel(), redraw: () => drawScatter(cv, rows, mode, noteEl, opt), peek: t => peek(t) });
  if (!pts.length) { noteEl.textContent = W.scatter.empty; cv.classList.add('nodata'); smoothClear(cv); const z = cv.querySelector(':scope > .zrs') as HTMLElement | null; if (z) z.hidden = true; return }
  cv.classList.remove('nodata');
  DRAWN.set(cv, box(cv)); boxRo?.observe(cv);
  const [w, h] = sizeOf(cv), qOut = opt.quads === 'out', L = 62, Rr = 10, T = qOut ? 32 : 8, B = 42, iw = w - L - Rr, ih = h - T - B;
  const xs = pts.map(p => p.dpt * 100), ys = pts.map(p => Math.log10(Math.abs(p.val)));
  const F: Win = mode === 'uw' ? { x0: Math.min(...xs) * 1.08, x1: 0, y0: 0, y1: 0 } : { x0: 0, x1: Math.max(...xs) * 1.08, y0: 0, y1: 0 };
  F.y1 = Math.ceil(Math.max(...ys)); F.y0 = Math.max(Math.floor(Math.min(...ys)), F.y1 - 4); if (F.y1 - F.y0 < 2) F.y0 = F.y1 - 2;
  if (F.x1 - F.x0 < 1e-9) { F.x0 -= 1; F.x1 += mode === 'uw' ? 0 : 1 }
  const key = mode + '|' + pts.map(p => p.t).join(',') + '|' + [F.x0, F.x1, F.y0, F.y1].join(',');
  const z = scatterView(cv.id, key, F);
  const sx = xs.slice().sort((a, b) => a - b), sy = ys.slice().sort((a, b) => a - b), medX = sx[Math.floor(sx.length / 2)], medY = sy[Math.floor(sy.length / 2)];
  const qa = mode === 'uw' ? W.scatter.quadUw : W.scatter.quadPf, dmin = Math.min(...pts.map(p => p.dpt));
  const fAb = (v: number) => 'Rp ' + M.fyv(Math.abs(v));
  /* the full view spans four decades at most; a smaller amount stands on the bottom line, which then reads "≤" its amount, on
     the axis and in the pointer's chip (ERRORS M1100: DAYA's +Rp 31.0M stood at a line named "Rp 100M") */
  const floor = Math.min(...ys) < F.y0 - 1e-9, onFloor = (e: number, full: boolean) => floor && full && e <= F.y0 + 1e-6;
  const xChip = (vx: number) => pct(Math.abs(vx) < 0.05 ? 0 : vx, 1);
  type Box = { x: number; y: number; w: number; h: number };
  let P2: { p: M.Row; x: number; y: number }[] = [], ax: AxLayer | null = null, boxes: Box[] = [], dots: (Box & { o: typeof P2[0] })[] = [];
  let tip = cv.querySelector(':scope > .ctip') as HTMLElement | null;
  if (!tip) { tip = document.createElement('div'); tip.className = 'ctip'; tip.style.display = 'none'; cv.appendChild(tip) }
  const plot = { L, R: w - Rr, T, B: T + ih };
  const hit = (a: Box, b: Box) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const SPOTS = [[7, -3, 'start'], [-7, -3, 'end'], [0, -8, 'middle'], [0, 14, 'middle'], [7, 9, 'start'], [-7, 9, 'end'], [7, -10, 'start'], [-7, -10, 'end']] as [number, number, string][];
  /** a label's place by a dot: the first of 8 places inside the plot clear of the labels (and, unless `overDots`, of the
      full dots) */
  const place = (o: typeof P2[0], overDots: boolean, overLabels = false) => {
    const tw = o.p.t.length * 6.6 + 2, th = 11;
    for (const [dx, dy, a] of SPOTS) {
      const ox = o.x + Math.sign(dx) * ex, oy = o.y + Math.sign(dy) * ex, bx = a === 'start' ? ox + dx : a === 'end' ? ox + dx - tw : ox - tw / 2, by = oy + dy - 9, b = { x: bx, y: by, w: tw, h: th };
      if (bx < L || bx + tw > w - Rr || by < T || by + th > T + ih) continue;
      if ((!overLabels && boxes.some(q => hit(b, q))) || (!overDots && dots.some(q => q.o !== o && hit(b, q)))) continue;
      return { b, x: o.x + dx + Math.sign(dx) * ex, y: o.y + dy + Math.sign(dy) * ex, a };
    }
    return null;
  };
  /* EXEC-SMOOTH-SCATTER (opsi B, go 2026-12-14): the picture is drawn on a canvas (shared/smooth-scatter.ts): the grid moves
     with the dots, the axis numbers fade, the dots grow a little as the view zooms in, a zoom glides 350 ms (EASE_MS); the
     svg above it keeps the crosshair and the axis chips */
  let ex = 0, sv: SVGSVGElement | null = null, hidden = 0;
  const label = (k: Ink, t: string, x: number, y: number, a: string, faint = false) => k.text(t, x, y, { a: a as 'start', font: faint ? '500 10.5px' : '600 10.5px', c: faint ? 'var(--text-3)' : 'var(--text)', tag: faint ? 'lbl faint' : 'lbl' });
  function picture(k: Ink) {
    const V = z, full = isFullWin(z, F), X = k.X;
    const Y = (v: number) => T + ih - ((full ? Math.max(v, V.y0) : v) - V.y0) / (V.y1 - V.y0) * ih;
    ex = k.r(3.6) - 3.6;
    let yt: number[] = []; for (let e = Math.ceil(V.y0 - 1e-9); e <= V.y1 + 1e-9; e++) yt.push(e);
    if (yt.length < 2) { yt = []; for (let e = Math.floor(V.y0); e <= Math.ceil(V.y1); e++) [1, 2, 5].forEach(m => { const v = e + Math.log10(m); if (v >= V.y0 - 1e-9 && v <= V.y1 + 1e-9) yt.push(v) }) }
    if (yt.length < 2) { const st = (V.y1 - V.y0) / 3; yt = [0, 1, 2, 3].map(q => V.y0 + q * st) }
    k.axis('y', { ticks: yt, fmt: e => `${onFloor(e, full) ? '≤' : ''}Rp ${M.fyv(Math.pow(10, e))}`, at: L - 6, grid: 'var(--chart-grid)' });
    const wt = winTicks(V.x0, V.x1, 4), dp = stepDecimals(wt.st);
    k.axis('x', { ticks: wt.out, fmt: v => (Math.abs(v) < 1e-9 ? '0%' : pct(v, dp)), at: T + ih + 15, grid: 'var(--chart-grid)', zero: 'var(--chart-base)' });
    P2 = pts.map(p => ({ p, vx: p.dpt * 100, vy: Math.log10(Math.abs(p.val)) })).filter(o => full || (o.vx >= V.x0 && o.vx <= V.x1 && o.vy >= V.y0 && o.vy <= V.y1)).map(o => ({ p: o.p, x: X(o.vx), y: Y(o.vy) }));
    top = full ? topAll : M.topBySize(P2.map(o => o.p), N);
    k.clip(() => {
      k.line(X(medX), T, X(medX), T + ih, { c: 'var(--chart-base)', dash: [3, 3] }); k.line(L, Y(medY), w - Rr, Y(medY), { c: 'var(--chart-base)', dash: [3, 3] });
      if (mode === 'uw') k.rect(L, T, Math.max(0, X(medX) - L), Math.max(0, Y(medY) - T), { fill: 'var(--red)', op: 0.05 });
      // the faint ones first, then the top N (the selected stock's marker over them)
      P2.forEach(o => { if (!top.has(o.p.t)) k.dot(o.x, o.y, k.r(2.4), { fill: 'var(--text-3)', op: 0.3, n: o.p.t, tag: 'bgd' }) });
      P2.forEach(o => { if (!top.has(o.p.t)) return; const tt = Math.max(0, Math.min(1, o.p.dpt / dmin)); k.dot(o.x, o.y, k.r(3.6), { fill: mode === 'uw' ? `color-mix(in srgb, var(--red) ${Math.round(25 + 70 * tt)}%, var(--gray-300))` : 'var(--gray-400)', n: o.p.t, tag: 'dt' }) });
    });
    k.text(mode === 'uw' ? W.scatter.xUw : W.scatter.xPf, L + iw / 2, h - 2, { a: 'middle', font: '500 11px', c: 'var(--text-2)' });
    k.vtext(mode === 'uw' ? W.scatter.yUw : W.scatter.yPf, 11, T + ih / 2, { font: '500 11px', c: 'var(--text-2)' });
    const qw = qa.map(q => q.length * 7.3 + 16);
    const plate = (x: number, y: number, i: number, red: boolean) => { k.rect(x + 0.5, y + 0.5, qw[i], 18, { fill: 'var(--surface)', stroke: red ? 'color-mix(in srgb,var(--red) 35%,transparent)' : 'var(--border)', rx: 4 }); k.text(qa[i].toUpperCase(), x + 7, y + 12.5, { font: '600 10.5px', ls: 0.42, c: red ? 'var(--red)' : 'var(--text-2)' }) };
    if (qOut) { plate(L, T - 24, 0, mode === 'uw'); plate(w - Rr - qw[1], T - 24, 1, false) }
    // labels (UD130): the top N in view by size (at most LABEL_MAX); 8 places tried; never over another label or a full
    // dot (the faint ones may sit under a label); a label that fits nowhere is left out
    boxes = []; dots = P2.filter(o => top.has(o.p.t)).map(o => ({ o, x: o.x - 4 - ex, y: o.y - 4 - ex, w: 8 + 2 * ex, h: 8 + 2 * ex }));
    hidden = 0; const labelled = new Set<string>();
    for (const o of P2.filter(o => top.has(o.p.t)).sort((a, b) => Math.abs(b.p.val) - Math.abs(a.p.val)).slice(0, LABEL_MAX)) {
      const at = place(o, false);
      if (at) { boxes.push(at.b); labelled.add(o.p.t); label(k, o.p.t, at.x, at.y, at.a) } else hidden++;
    }
    // UD169 (the user 2026-12-09: "banyak ticker yang bisa di show instead of di leave as greyed out"): then the faint dots
    // in view, the largest first, wherever a label fits clear of the others (muted, so the top N still lead); the window
    // only (UD188: the card as before UD169)
    if (opt.faint) for (const o of P2.filter(o => !top.has(o.p.t)).sort((a, b) => Math.abs(b.p.val) - Math.abs(a.p.val)).slice(0, FAINT_LABEL_MAX)) {
      const at = place(o, false);
      if (at) { boxes.push(at.b); labelled.add(o.p.t); label(k, o.p.t, at.x, at.y, at.a, true) }
    }
    /* the selected stock's marker over every dot and, unless its own label is drawn, its label (clear of the labels and dots
       where it can be, over them with a halo where it cannot); a search's peek the same with a dashed ring */
    const st = selT();
    for (const [t, pk] of [[st, false], [PEEK.get(cv.id) ?? null, true]] as [string | null, boolean][]) {
      const o = t ? P2.find(x => x.p.t === t) : null; if (!o || (pk && t === st)) continue;
      if (pk) k.ctx.setLineDash([3, 2]);
      k.dot(o.x, o.y, k.r(5), { fill: 'var(--text)', stroke: 'var(--surface)', sw: 1.5, n: o.p.t, tag: pk ? 'selm pkm' : 'selm' });
      k.ctx.setLineDash([]);
      if (!labelled.has(o.p.t)) {
        const at = place(o, false) ?? place(o, true) ?? place(o, true, true);
        if (at) k.text(o.p.t, at.x, at.y, { a: at.a as 'start', font: '600 10.5px', c: 'var(--text)', halo: 3, tag: 'lbl sell' });
      }
    }
  }
  function paint() {
    const full = isFullWin(z, F);
    if (!sv || !sv.isConnected) {
      cv.insertAdjacentHTML('afterbegin', `<svg class="scv" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"></svg>`);
      sv = cv.querySelector(':scope > svg') as SVGSVGElement; ax = axHover(sv, [L, w - Rr]);
    }
    smoothDraw(cv, sv, w, h, plot, z, F, picture);
    const inView = full ? pts.length : P2.length;
    const notes = [!full ? (top.size < inView ? W.scatter.inViewTop(inView, pts.length, top.size) : W.scatter.inView(inView, pts.length)) : top.size < pts.length ? W.scatter.topNote(top.size, pts.length) : '', hidden ? W.scatter.hidden(hidden) : ''];
    // written when it changes, and the window's list once the view rests (SMOOTH-SCATTER-PERF: both every frame of a glide)
    const nt = notes.some(Boolean) ? notes.map(x => `<span>${esc(x)}</span>`).join('') : '';
    if ((noteEl as HTMLElement & { __nt?: string }).__nt !== nt) { noteEl.innerHTML = nt; (noteEl as HTMLElement & { __nt?: string }).__nt = nt }
    markSel();
    if (opt.onView) atRest(cv, () => opt.onView!(isFullWin(z, F) ? null : new Set(P2.map(o => o.p.t))));
  }
  /** the selection moved: the canvas draws its marker again, the crosshair follows */
  function drawSel() { if (!sv) return; smoothRepaint(cv); markSel() }
  /** the selected dot's guides and chips (its exact figures): a dashed line from each axis to the dot, none past it
      (UI-ENHANCE-BATCH item 7, the user 2026-12-12: "Option A — Garis berhenti di titik"; the Leaderboard's scatters the same) */
  const crossAt = (o: typeof P2[0]) => ax?.show({ lines: [[o.x, o.y, o.x, T + ih], [L, o.y, o.x, o.y]], chips: [{ ax: 'yl', x: L - 6, y: o.y + 3.5, a: 'end', t: fAb(o.p.val) }, { ax: 'x', x: o.x, y: T + ih + 15, a: 'middle', t: xChip(o.p.dpt * 100) }] });
  /** `cross`: the marked stock's crosshair while the pointer is away (none when it is out of view) */
  function markSel() {
    if (!opt.cross || !ax) return;
    const st = selT(), o = st ? P2.find(x => x.p.t === st) : null;
    if (o) crossAt(o); else ax.hide();
  }
  /** the ticker search's mark (UD142): the view centred on the stock (its zoom kept, or a third of the chart at the full
      view), the marker drawn; the page's selection unchanged */
  function peek(t: string | null): boolean {
    if (!t) { PEEK.delete(cv.id); drawSel(); return true }
    const p = pts.find(x => x.t === t); if (!p) { PEEK.delete(cv.id); drawSel(); return false }
    PEEK.set(cv.id, t);
    const vx = p.dpt * 100, vy = Math.log10(Math.abs(p.val)), full = isFullWin(z, F);
    const sx = full ? (F.x1 - F.x0) / 3 : z.x1 - z.x0, sy = full ? (F.y1 - F.y0) / 3 : z.y1 - z.y0;
    [z.x0, z.x1] = clampWin(vx - sx / 2, vx + sx / 2, F.x0, F.x1); [z.y0, z.y1] = clampWin(vy - sy / 2, vy + sy / 2, F.y0, F.y1);
    paintAgain(); const zr = cv.querySelector(':scope > .zrs') as HTMLElement | null; if (zr) zr.hidden = isFullWin(z, F);
    return true;
  }
  // the nearest full dot within 14 px, else the nearest faint one (a faint dot is a stock too: hover and click reach it)
  const near = (mx: number, my: number) => {
    let b: typeof P2[0] | null = null, bd = 196, f: typeof P2[0] | null = null, fd = 196;
    for (const o of P2) { const d = (o.x - mx) ** 2 + (o.y - my) ** 2; if (full_(o.p.t)) { if (d < bd) { bd = d; b = o } } else if (d < fd) { fd = d; f = o } }
    return b ?? f;
  };
  const hideTip = () => { if (tip) tip.style.display = 'none' };
  const paintAgain = () => paint();
  paint();
  scatterZoom(cv, {
    z, F, svg: () => sv, plot: () => plot, paint: () => { paintAgain(); hideTip() }, reset: W.zoom.reset, ease: EASE_MS,
    // the user 2026-12-06: Ctrl (⌘) + drag draws a box and zooms to it
    box: true,
    hover: (mx, my) => {
      const vx = z.x0 + ((mx - L) / iw) * (z.x1 - z.x0), vy = z.y0 + ((T + ih - my) / ih) * (z.y1 - z.y0);
      ax?.show({ lines: [[mx, T, mx, T + ih], [L, my, w - Rr, my]], chips: [{ ax: 'yl', x: L - 6, y: my + 3.5, a: 'end', t: vy <= F.y0 + ((F.y1 - F.y0) / ih) * 4 && onFloor(F.y0, isFullWin(z, F)) ? '≤' + fAb(Math.pow(10, F.y0)) : fAb(Math.pow(10, vy)) }, { ax: 'x', x: mx, y: T + ih + 15, a: 'middle', t: xChip(vx) }] });
      const o = near(mx, my); if (!o || !tip) { hideTip(); return false }
      tip.innerHTML = `<span class="d">${esc(o.p.name)}</span><div class="r"><span><b style="margin:0">${esc(o.p.t)}</b></span></div><div class="r"><span>${mode === 'uw' ? W.scatter.loss : W.scatter.gain}</span><b class="${M.cls(o.p.val)}">${M.fRp(o.p.val)}</b></div><div class="r"><span>${mode === 'uw' ? W.scatter.depth : W.scatter.gainPct}</span><b class="${M.cls(o.p.dpt)}">${M.fPct(o.p.dpt, 1)}</b></div><div class="r"><span>${W.scatter.sides}</span><b>${o.p.n}</b></div>`;
      tip.style.left = '0px'; tip.style.top = '0px'; tip.style.display = 'block';
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      tip.style.left = Math.max(L, Math.min(w - Rr - tw, o.x > w / 2 ? o.x - tw - 12 : o.x + 12)) + 'px'; tip.style.top = Math.max(T, Math.min(T + ih - th, o.y - 30)) + 'px';
      return true;
    },
    leave: () => { ax?.hide(); hideTip(); markSel() },
  });
  // a click on a dot selects its stock: the light selection (the chart keeps its drawing, its marker moves)
  cv.onclick = e => { if (!sv) return; const b = sv.getBoundingClientRect(), o = near(e.clientX - b.left, e.clientY - b.top); if (o) { if (opt.pick) opt.pick(o.p.t); else hooks.select(o.p.t); opt.onSel?.() } };
}

/* ================= the cost card: close and every listed holder's average cost (prototype 1805-1854) ================= */
const TK: Record<string, (p: M.Pos) => number | string> = { key: p => p.key, beh: p => p.beh, inv: p => p.inv, pct: p => (M.fin(p.pct) ? p.pct : 0), avg: p => p.avg };
/** the cost card's list: its default order (the highest average cost first) */
const TBASE: SortKey[] = [{ k: 'avg', dir: -1 }];
export function cardHead(r: M.Row, sub: string) {
  return `<div class="card-h"><div class="ttl"><h3 class="tk2">${logo(r.t, 20)}${esc(r.t)}<span class="nm">${esc(r.name)}</span></h3><span class="ttl-s">${esc(sub)}</span></div><div class="px2"><b>${M.fPx(r.last)}</b><span class="${M.cls(r.chg)}">${M.fPct(r.chg)}</span></div><span class="ctools"><button type="button" class="iconbtn sm" id="openT" title="${esc(W.side.terminal)}" aria-label="${esc(W.side.terminal)}"><svg class="ic" aria-hidden="true"><use href="#i-terminal"/></svg></button>${fwx('trap', W.trap.expand)}</span></div>`;
}
/** UD450 B d: the columns of the cost card's list that give way, in this order, where the list does not fit its card */
export const TRAP_GIVE = ['beh', 'inv'] as const;
export function renderTrap(el: HTMLElement & { _lwc?: any; _pinSync?: () => void }, r: M.Row | null, d: Detail | null) {
  if (el._lwc) { el._lwc.remove(); el._lwc = null }
  if (!r) { el.innerHTML = `<div class="card-h"><h3>${W.side.none}</h3></div><div class="tc-empty">${W.side.noRows}</div>`; return }
  const sub = W.trap.sub(r.sector, r.industry || '—', perLabel(S.F), filtTxt());
  const wait = pending(d); if (wait) { el.innerHTML = cardHead(r, sub) + wait; return }
  const R = (d as Detail).r as M.StockResult, prep = (d as Detail).prep as M.StockPrep, held = R.positions.filter(p => p.inv > 0);
  const ROWS = held.slice().sort((a, b) => Math.abs(b.unreal) - Math.abs(a.unreal)).slice(0, 8);
  if (!ROWS.length) { el.innerHTML = cardHead(r, sub) + `<div class="tc-empty">${W.trap.empty}</div>`; return }
  const leadW = 28, rowH = 36, HH = 24, budget = 8 * rowH;
  const itH = (list: M.Pos[]) => bgList(list, { flat: true }).reduce((s, g) => s + (g.flat ? 0 : 28) + (GCOL.has(gk('trap', g.id)) ? 0 : g.ps.length * rowH), 0);
  while (ROWS.length > 1 && itH(ROWS) > budget) ROWS.pop();
  const ks = keysOf(UI.TSORT, TBASE), rowsS = orderBy(ROWS, ks, (p, k) => TK[k](p));
  const GR = bgList(rowsS, { flat: true }), IT: { p?: M.Pos; g?: Grp; op?: boolean; gid?: string; h: number }[] = [];
  GR.forEach(g => { if (g.flat) { g.ps.forEach(p => IT.push({ p, h: rowH })); return } const op = !GCOL.has(gk('trap', g.id)); IT.push({ g, op, h: 28 }); if (op) g.ps.forEach(p => IT.push({ p, gid: g.id, h: rowH })) });
  /* the list's columns: each its key, its head, a broker-side's cell and (a figure) a group's. A group's name spans the
     broker's column and the behaviour's when it is shown */
  const TC: { k: string; h: string; c: (p: M.Pos) => string; g?: (a: ReturnType<typeof M.groupAgg>) => string }[] = [
    { k: 'key', h: sortHead(ks, 'key', W.trap.heads.key), c: p => bkTag(p) },
    { k: 'beh', h: sortHead(ks, 'beh', W.trap.heads.beh), c: p => `<span>${BSH[p.beh]}</span>` },
    { k: 'inv', h: sortHead(ks, 'inv', W.trap.heads.inv, 'r'), c: p => `<b>${M.fKu(p.inv)}</b>`, g: a => `<b>${M.fKu(a.inv)}</b>` },
    { k: 'pct', h: sortHead(ks, 'pct', W.trap.heads.pct, 'r'), c: p => `<b class="${M.cls(p.pct)}">${M.fPct(p.pct, 1)}</b>`, g: a => `<b class="${M.cls(a.pct)}">${M.fPct(a.pct, 1)}</b>` },
    { k: 'avg', h: sortHead(ks, 'avg', W.trap.heads.avg, 'r'), c: p => `<b>${M.fPx(p.avg)}</b>`, g: a => `<b>${M.fPx(a.avg)}</b>` },
  ];
  /** the list with these columns: its html (columns `__G__`), its columns' natural widths and its width with 16 px gaps */
  const listOf = (cols: typeof TC) => {
    const span = cols.some(c => c.k === 'beh') ? 3 : 2;
    const gRow = (it: typeof IT[0]) => { const g = it.g as Grp, a = M.groupAgg(g.ps, r.last); return `<div class="lgh${it.op ? ' op' : ''}" data-gid="${g.id}" data-gs="trap"${it.op ? '' : ` data-k="g:${g.id}"`} title="${esc(W.trap.groupTip(!!it.op))}" style="grid-template-columns:__G__;height:${it.h}px"><span class="lgn"${span === 3 ? '' : ' style="grid-column:1/2"'}><i class="tw">▸</i>${bgPill(g)}<span class="gnum">${g.ps.length}</span></span>${cols.filter(c => c.g).map(c => (c.g as NonNullable<typeof c.g>)(a)).join('')}</div>` };
    const mRow = (p: M.Pos, gid?: string) => `<div class="lr" data-k="${p.key}"${gid ? ` data-gid="${gid}"` : ''} tabindex="0" title="${esc(`${p.key} · ${BEH[p.beh]} · ${M.fLots(p.inv)} lots · avg ${M.fPx(p.avg)} · ${M.fRp(p.unreal)} · ${W.trap.rowTip}`)}" style="grid-template-columns:__G__;height:${rowH}px">${cols.map(c => c.c(p)).join('')}</div>`;
    const head = cols.map(c => c.h).join('');
    const inner = `<div class="lh" role="row" style="grid-template-columns:__G__">${head}</div>${IT.map(it => (it.g ? gRow(it) : mRow(it.p as M.Pos, it.gid))).join('')}`;
    const cw = measureCols(el, `<div class="ls">${(`<div class="lh" style="grid-template-columns:__G__">${head}</div>` + rowsS.map(p => mRow(p)).join('')).split('__G__').join(`repeat(${cols.length},max-content)`)}</div>`, '.lh,.lr');
    if (IT.some(it => it.gid)) cw[0] += 12;
    return { inner, cw, n: cols.length, w: cw.reduce((q, x) => q + x, 0) + (cols.length - 1) * 16 + 12 };
  };
  let L = listOf(TC);
  // D-17: a card narrower than its list and a chart side by side draws the chart over the list (no connector lines)
  const listW = L.w;
  /* EXEC-REFINE-17DEC RF21 (UI_TABLES_LAYOUT.md L5, KNOWN SLOP KS-03): in the row of three cards (a window wider than 1380 px)
     the cost card is 620 px and the row 452 px tall; where its chart and list do not fit side by side there, the chart over
     the list did not fit the row either and the card hid the list from its third row (1384-1480 px, the laptop widths).
     There the card spans the row as under 1380 px (tc-full), decided from the width it has in the row of three, so the
     choice does not undo itself */
  const rowA = el.parentElement;
  if (rowA?.classList.contains('rowA')) {
    const three = matchMedia('(min-width:1381px)').matches, gap = parseFloat(getComputedStyle(rowA).columnGap) || 16;
    const w3 = Math.max(620, (rowA.clientWidth - 2 * gap) * 1.5 / 3.5);
    rowA.classList.toggle('tc-full', three && w3 - 32 - leadW - listW < 240);
  }
  const Wd = el.clientWidth, narrow = Wd - 32 - leadW - listW < 240;
  /* UD450 B d (the user 2026-12-18: "B: perbaiki di ronde refine sekarang"; KNOWN SLOP KS-04): under its chart the list is as
     wide as the card, and its columns (each as wide as its widest cell) with 16 px gaps did not fit a phone: on a 360 px
     screen its Avg column ran 29 px past the screen. Its gaps narrow first (16 down to 8 px); where that is not enough the
     columns give way, Behaviour first (a filter of the page as well), then Lots; the broker, its % against the close and its
     average cost (the line on the chart) always stay, their gaps down to 6 px */
  const gapFor = (l: typeof L, min: number) => { const gq = Math.min(16, Math.floor((Wd - 32 - (l.w - (l.n - 1) * 16)) / (l.n - 1))); return gq >= min ? gq : null };
  let gp = 16, left: readonly string[] = [];
  if (narrow && L.w > Wd - 32) {
    let fit = gapFor(L, 8);
    for (let i = 0; fit == null && i < TRAP_GIVE.length; i++) { left = TRAP_GIVE.slice(0, i + 1); L = listOf(TC.filter(c => !left.includes(c.k))); fit = gapFor(L, i === TRAP_GIVE.length - 1 ? 6 : 8) }
    gp = fit ?? 6;
  }
  // under the chart the room the columns leave is shared between them (no blank space at the list's right, as the inventory's)
  const g = L.cw.map(x => (narrow ? `minmax(${x}px,1fr)` : x + 'px')).join(' '), inner = L.inner;
  const chartW = narrow ? Wd - 32 : Wd - 32 - leadW - listW, H = narrow ? HH + 240 : Math.max(HH + budget, 180);
  const LN: { k: string; avg: number; uw: boolean; ry: number }[] = [];
  { let y = HH; IT.forEach(it => { const c = y + it.h / 2; if (it.p) LN.push({ k: it.p.key, avg: it.p.avg, uw: it.p.st === 'uw', ry: c }); else if (!it.op) { const a = M.groupAgg((it.g as Grp).ps, r.last); LN.push({ k: 'g:' + (it.g as Grp).id, avg: a.avg, uw: a.pct < 0, ry: c }) } y += it.h }) }
  let curK: string | null = null;
  const nUW = held.filter(p => p.st === 'uw').length;
  el.innerHTML = cardHead(r, sub) + `<div class="bd${narrow ? ' nar' : ''}" style="height:${H}px"><div class="tr-t" style="height:${HH}px">${W.trap.title}</div><div class="tr-c" style="top:${HH}px"></div>${narrow ? '' : `<svg class="tr-ln" width="${leadW}" height="${H}" style="left:${chartW}px" aria-hidden="true"></svg>`}<div class="ls" style="width:${narrow ? Wd - 32 : listW}px${gp !== 16 ? `;--lg:${gp}px` : ''}"${left.length ? ` data-left="${left.join(' ')}"` : ''}>${inner.split('__G__').join(g)}</div></div>
    <div class="ft"><span><span class="sw2" style="color:var(--gray-500)"></span>${W.trap.keyUw} <span class="sw2" style="color:var(--up);margin-left:8px"></span>${W.trap.keyPf} · ${W.trap.keyLink}</span><span>${esc(W.trap.foot(ROWS.length, held.length, nUW))}</span>${noteHtml(UI.TSORT, k => (W.trap.heads as Record<string, string>)[k])}</div>`;
  const bd = $('.bd', el) as HTMLElement, rows = $$('.lr', el), host = $('.tr-c', bd) as RsHost, lnk = $('.tr-ln', bd) as unknown as SVGSVGElement, CH = H - HH, plotB = CH - 20 - 28;
  if (S.canCustom) host.dataset.rsPage = '1'; else host.dataset.rsOff = '1';
  const onlyK = new Set(LN.filter(o => !o.k.startsWith('g:')).map(o => o.k)), extra = LN.filter(o => o.k.startsWith('g:')).map(o => { const id = o.k.slice(2); return { k: o.k, avg: o.avg, uw: o.uw, name: bgName(id), col: GCOLV(id) } });
  const ch = lwChart(host, { t: r.t, prep, s0: R.s0, W: R.W, positions: R.positions }, chartW, CH, { lots: false, only: onlyK, extra, hist: false, legend: false, small: true, sel: pinsFor(r.t) });
  el._lwc = ch;
  const links = () => { if (!lnk) return; lnk.innerHTML = LN.map(o => { const y = ch.yOf(o.avg); if (y == null || y < 0 || y > plotB) return ''; const yy = (HH + y).toFixed(1), on = o.k === curK; return `<path d="M0 ${yy}H6L${leadW - 6} ${o.ry}H${leadW}" fill="none" stroke="${on ? 'var(--text-2)' : 'var(--border-2)'}" stroke-width="1" opacity="${curK && !on ? 0.4 : 1}"/>` }).join('') };
  ch.onView(links); setTimeout(() => { if (ch.alive()) links() }, 80);
  const hi = (k: string | null) => { curK = k; rows.forEach(x => x.classList.toggle('on', x.dataset.k === k)); ch.hi(k); links() };
  wireSort(el, () => UI.TSORT, v => { UI.TSORT = v }, TBASE, () => renderTrap(el, r, d), ['key', 'beh']);
  $$('.lr,.lgh[data-k]', el).forEach(x => { x.addEventListener('mouseenter', () => hi(x.dataset.k as string)); x.addEventListener('mouseleave', () => hi(null)); x.addEventListener('focus', () => hi(x.dataset.k as string)); x.addEventListener('blur', () => hi(null)) });
  const pinRows = () => { const P = pinsFor(r.t); $$('.lr,.lgh', el).forEach(x => x.classList.toggle('pin', P.has((x.dataset.k || 'g:' + x.dataset.gid) as string))) };
  el.dataset.pin = ''; el._pinSync = () => { ch.sel(pinsFor(r.t)); pinRows() }; pinRows();
  const pin = (k: string) => { pinToggle(r.t, k); pinSync() };
  rows.forEach(x => { x.addEventListener('click', e => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; pin(x.dataset.k as string) }); x.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pin(x.dataset.k as string) } }) });
  bgWire($('.ls', el) as HTMLElement, '.lr', '.lgh', pin);
}

/* ================= who holds the inventory (1C; prototype 1856-1942) ================= */
/** the layers' colours (UD142, the user 2026-12-06: ten holders as layers): the design system's chart accents and colour
    ramps, the first four as before; the same in both themes but the accents (--navy, --violet and --text follow the
    theme). Beyond ten (All in the window) they repeat */
export const SER = ['var(--navy)', 'var(--amber-400)', 'var(--violet)', 'var(--text)', 'var(--green-500)', 'var(--red-400)', 'var(--blue-400)', 'var(--amber-600)', 'var(--violet-300)', 'var(--navy-300)'];
export const serOf = (k: number) => SER[k % SER.length];
/** the layers of the card: the ten largest holders (UD142) */
export const INV_CARD_N = 10;
/** a stock's broker-side Corr. (M.sideCorr: the page's Corr. of a group of that side), for the period the result covers */
export const corrOf = (R: M.StockResult, prep: M.StockPrep) => (p: M.Pos) => M.sideCorr(p, prep, R.s0, R.E);
const IK: Record<string, (p: M.Pos, c: (p: M.Pos) => number) => number | string> = { key: p => p.key, inv: p => p.inv, avg: p => p.avg, dist: p => (M.fin(p.pct) ? p.pct : 0), corr: (p, c) => { const v = c(p); return M.fin(v) ? v : -9 } };
/** the inventory card's list: its default order (the most lots held first) */
const IBASE: SortKey[] = [{ k: 'inv', dir: -1 }];
/** the holders, the layers drawn (the selected broker always one of them, and in the window the brokers added there) and
    the rest: the card's ten largest, the window's own choice (its count, minimum share and ranking: windows.ts) */
export function invSplit(positions: M.Pos[], o: { n?: number; minShare?: number; rank?: M.InvRank; add?: readonly string[]; corr?: (p: M.Pos) => number } = {}) {
  if (UI.INVSEL && !positions.some(p => p.key === UI.INVSEL && p.inv > 0 && p.invS)) UI.INVSEL = null;
  return M.invLayers(positions, { n: o.n ?? INV_CARD_N, minShare: o.minShare, rank: o.rank, corr: o.corr, keep: [...(UI.INVSEL ? [UI.INVSEL] : []), ...(o.add ?? [])] });
}
/** a Corr. cell: its value (the user 2026-12-06: the bar beside it dropped, "hilangkan kotak biru") */
export const corrCell = (v: number) => (M.fin(v)
  ? `<span class="crc" title="${esc(W.inv.corrCell(M.sg(v) + Math.abs(v).toFixed(2)))}"><b class="${M.cls(v)}">${M.sg(v)}${Math.abs(v).toFixed(2)}</b></span>`
  : `<span class="crc" title="${esc(W.inv.corrNone)}"><b class="zero">—</b></span>`);
/** a layer of the inventory chart picked (again: none); its card and window alone are drawn again (hooks.inv) */
export function invPick(k: string | null) { UI.INVSEL = k && UI.INVSEL !== k ? k : null; hooks.inv() }
const niceR = M.niceR;
const fullAx = (z: DWin, F: DWin, a: 'y' | 'r') => (z as any)[a + '1'] - (z as any)[a + '0'] >= (F as any)[a + '1'] - (F as any)[a + '0'] - 1e-9;
const tzDates = (z: DWin) => { const a = Math.ceil(z.x0 - 1e-9), b = Math.floor(z.x1 + 1e-9); return [a, Math.round((a + b) / 2), b] };
export interface InvChart { top: M.Pos[]; rest: M.Pos[]; layers: number[][]; tot: number[]; PS: number[]; home: number; mark(i: number | null): void }
/** the inventory chart's narrowest span of dates, in sessions (its dateZoom min.x) */
export const INV_MIN_X = 4;
/** RF34 (the user 2026-12-19 on the Terminal's Broker inventory window, UD487 C: "mulai dari 2018 saja agar tidak ada blank
    space merah spt terlampir"; the same class here, ROUND5-T's note): where the inventory chart's default view (and Reset
    zoom, and a double-click on its date axis) starts, read from the data, never a date written in code. `ps` the period's
    closes (NaN before the stock's first close: a stock listed inside the period, or one whose prices start after its broker
    rows), `tot` the lots held each session. `x0`: the first session with a close (0 when the close is there from the start
    or there is none at all), never so late that fewer than `min` sessions follow it; the sessions before it stay reachable by
    a zoom out or a move left (the limits keep 0). `early`: the first session before x0 that holds lots (-1: none), so the
    chart says they exist while they are out of view */
export function invHome(ps: ArrayLike<number>, tot: ArrayLike<number>, min = INV_MIN_X): { x0: number; early: number } {
  const x0 = closeStart(i => M.fin(ps[i]), ps.length, min);       // the one rule with the Close and avg cost chart (lw.ts)
  let early = -1; for (let i = 0; i < x0; i++) if (tot[i] > 0) { early = i; break }
  return { x0, early };
}
/** the plot's left edge in the inventory chart (its legend starts there, UD142) */
export const INV_L = 60;
/** the inventory chart's legend (EXEC-UI-CONSISTENCY decision 10, shared/legend.ts): above the chart, its layers, Other and
    the close; a click hides or shows one (UI.INVHIDE, the card's and its window's) */
/** `rest`: the holders the chart does not name and those that sold out before the period's end (model.ts invGone) */
export function invLegend(top: readonly M.Pos[], rest: readonly M.Pos[], hide: ReadonlySet<string>): string {
  const items: LegendItem[] = [...top.map((p, k) => ({ key: p.key, label: p.key, color: `color-mix(in srgb,${serOf(k)} 70%,transparent)`, on: !hide.has(p.key) })),
    ...(rest.length ? [{ key: 'OTHER', label: W.inv.other(rest.length), color: 'var(--bp-dim)', on: !hide.has('OTHER') }] : []),
    { key: 'CLOSE', label: W.inv.close, color: 'var(--text)', on: !hide.has('CLOSE') }];
  return legendHtml(items, W.inv.legend);
}
/** the legend's clicks: the layer hidden or shown, then the chart alone drawn again (PAGE_PERFORMANCE.md: the list and the
    card stay) */
export function wireInvLegend(root: ParentNode, redraw: () => void) {
  wireLegend(root, (k, on) => { if (on) UI.INVHIDE.delete(k); else UI.INVHIDE.add(k); redraw() });
}
export function invChart(host: HTMLElement, o: { r: M.StockResult; prep: M.StockPrep; w: number; h: number; id: string; hide: Set<string>; split?: { top: M.Pos[]; rest: M.Pos[]; gone: M.Pos[] } }): InvChart {
  const { r, prep, w, h, id, hide } = o, n = r.W, PS = Array.from(prep.close.subarray(r.s0, r.s0 + n)), { top, rest: held } = o.split ?? invSplit(r.positions), rest = [...held, ...(o.split?.gone ?? M.invGone(r.positions))];
  const lkeys = [...top.map(p => p.key), 'OTHER'], off = (k: number) => hide.has(lkeys[k]), showClose = !hide.has('CLOSE');
  const layers = [...top.map(p => Array.from(p.invS as Float64Array, v => Math.max(0, v))), Array.from({ length: n }, (_, i) => rest.reduce((s, p) => s + Math.max(0, (p.invS as Float64Array)[i]), 0))].map((l, k) => (off(k) ? l.map(() => 0) : l));
  const L = INV_L, R = w - 60, T = 8, Bt = h - 38, ih = Bt - T, tot = Array.from({ length: n }, (_, i) => layers.reduce((s, l) => s + l[i], 0));
  // the close scale over the sessions with a close (none before the stock's first close: check C1207-G02)
  const PF = PS.filter(M.fin), lt = niceR(0, Math.max(1, ...tot), 4), pt = PF.length ? niceR(Math.min(...PF), Math.max(...PF), 4) : niceR(0, 1, 4);
  const FF: DWin = { x0: 0, x1: n - 1, y0: 0, y1: lt.hi, r0: pt.lo, r1: pt.hi };
  /* RF34: a period that starts before the stock's first close opens where the close starts (invHome); its limits keep every
     session of the period (a value axis may still be stretched three spans either way, as without a default view of its own) */
  const H = invHome(PS, tot), HOME: DWin = { ...FF, x0: H.x0 }, [ly0, ly1] = widen(FF.y0, FF.y1), [lr0, lr1] = widen(FF.r0 as number, FF.r1 as number);
  const LIM: DWin = H.x0 ? { x0: 0, x1: n - 1, y0: ly0, y1: ly1, r0: lr0, r1: lr1 } : FF;
  const atHome = () => (['x0', 'x1', 'y0', 'y1', 'r0', 'r1'] as const).every(k => Math.abs((z as any)[k] - (HOME as any)[k]) < 1e-9);
  const z = dateView(id, [r.row.t, prep.dates[r.s0], n, lt.hi, pt.lo, pt.hi, [...hide].join()].join('|'), H.x0 ? HOME : FF);
  /* the date axis' title says when lots held before the first close are out of view (the longest words that fit) */
  const axisTitle = () => {
    if (H.early < 0 || z.x0 <= H.early + 1e-9) return W.inv.axX;
    const fit = (t: string) => widthOf('500 11px Inter, sans-serif', t) <= R - L;
    return [W.inv.early(M.fD(prep.dates[r.s0 + H.x0])), W.inv.earlyShort].find(fit) ?? W.inv.earlyShort;
  };
  let X = (i: number) => 0, Y = (v: number) => 0, Yp = (v: number) => 0, ax: AxLayer | null = null, sv: SVGSVGElement | null = null;
  host.innerHTML = '<div class="ctip" style="display:none"></div>';
  const tip = $('.ctip', host) as HTMLElement;
  function paint() {
    X = i => L + ((i - z.x0) / (z.x1 - z.x0)) * (R - L); Y = v => Bt - ((v - z.y0) / (z.y1 - z.y0)) * ih; Yp = v => Bt - ((v - (z.r0 as number)) / ((z.r1 as number) - (z.r0 as number))) * ih;
    const fy = fullAx(z, FF, 'y'), fr = fullAx(z, FF, 'r'), cid = `tzc-${id}-${Math.random().toString(36).slice(2, 7)}`;
    let s = `<svg width="${w}" height="${h}" aria-hidden="true"><defs><clipPath id="${cid}"><rect x="${L}" y="${T}" width="${R - L}" height="${ih}"/></clipPath></defs>`;
    winTicks(z.y0, z.y1, 4, fy ? lt.st : undefined).out.forEach(v => (s += `<line x1="${L}" x2="${R}" y1="${Y(v)}" y2="${Y(v)}" stroke="${v ? 'var(--chart-grid)' : 'var(--chart-base)'}"/><text data-ax="yl" x="${L - 6}" y="${Y(v) + 3.5}" font-size="10.5" fill="var(--text-3)" text-anchor="end">${M.fKu(v)}</text>`));
    if (showClose) winTicks(z.r0 as number, z.r1 as number, 4, fr ? pt.st : undefined).out.forEach(v => (s += `<text data-ax="yr" x="${R + 6}" y="${Yp(v) + 3.5}" font-size="10.5" fill="var(--text-3)">${M.fPx(v)}</text>`));
    s += `<g clip-path="url(#${cid})">`;
    const acc = new Array(n).fill(0);
    layers.forEach((l, k) => {
      if (off(k)) return; const lo = acc.slice(); l.forEach((v, i) => (acc[i] += v));
      const d = acc.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ',' + Y(v).toFixed(1)).join('') + lo.map((v, i) => 'L' + X(i).toFixed(1) + ',' + Y(v).toFixed(1)).reverse().join('') + 'Z';
      const isTop = k < top.length, key = isTop ? top[k].key : '', on = UI.INVSEL && key === UI.INVSEL, dim = UI.INVSEL && !on;
      s += isTop ? `<path d="${d}" data-lk="${esc(key)}" fill="${serOf(k)}" fill-opacity="${on ? 0.9 : dim ? 0.12 : 0.55}"/>` : `<path d="${d}" data-lk="OTHER" fill="var(--bp-dim)" fill-opacity="${UI.INVSEL ? 0.4 : 1}"/>`;
    });
    if (showClose) { let d = '', pen = false; PS.forEach((v, i) => { if (!M.fin(v)) { pen = false; return } d += (pen ? 'L' : 'M') + X(i).toFixed(1) + ',' + Yp(v).toFixed(1); pen = true }); if (d) s += `<path d="${d}" fill="none" stroke="var(--text)" stroke-width="1.6"/>` }
    s += `</g><line class="mk" x1="0" x2="0" y1="${T}" y2="${Bt}" stroke="var(--text)" stroke-width="1" visibility="hidden"/>`;
    const st = 'font-size="11" font-weight="500" fill="var(--text-2)" font-family="var(--sans)"', cy = (T + Bt) / 2;
    s += `<text ${st} x="${(L + R) / 2}" y="${h - 2}" text-anchor="middle" data-inv-x>${esc(axisTitle())}</text><text ${st} transform="rotate(-90 11 ${cy})" x="11" y="${cy}" text-anchor="middle">${W.inv.axY}</text>${showClose ? `<text ${st} transform="rotate(90 ${w - 11} ${cy})" x="${w - 11}" y="${cy}" text-anchor="middle">${W.inv.axR}</text>` : ''}`;
    tzDates(z).forEach((i, q) => (s += `<text data-ax="x" x="${q === 0 ? L : q === 2 ? R : X(i)}" y="${Bt + 15}" font-size="10.5" fill="var(--text-3)" text-anchor="${['start', 'middle', 'end'][q]}">${M.fD(prep.dates[r.s0 + i])}</text>`));
    host.querySelector(':scope > svg')?.remove();
    host.insertAdjacentHTML('afterbegin', s + '</svg>');
    sv = host.querySelector(':scope > svg'); ax = axHover(sv as SVGSVGElement, [L, R]);
  }
  paint(); host.classList.toggle('tz-picked', !!UI.INVSEL);
  host.dataset.home = String(H.x0);                                   // RF34: the default view's first session (the look check reads it)
  const at = (mx: number) => Math.max(0, Math.min(n - 1, Math.round(z.x0 + ((mx - L) / (R - L)) * (z.x1 - z.x0))));
  const layerAt = (mx: number, my: number) => { const i = at(mx), v = z.y0 + ((Bt - my) / ih) * (z.y1 - z.y0); let a = 0; for (let k = 0; k < layers.length; k++) { if (off(k)) continue; const b = a + layers[k][i]; if (v >= a && v < b && layers[k][i] > 0) return k; a = b } return -1 };
  const rsVisible = () => !(host.querySelector(':scope > .zrs') as HTMLElement | null)?.hidden;
  dateZoom(host, {
    view: () => ({ z, F: LIM }), svg: () => sv, plot: () => ({ L, R, T, B: Bt }), min: { x: INV_MIN_X, r: 4 }, paint, reset: W.zoom.reset,
    ...(H.x0 ? { home: () => HOME, atDefault: atHome, toDefault: () => HOME } : {}),
    leave: () => { ax?.hide(); tip.style.display = 'none' },
    hover: (mx, my) => {
      const i = at(mx), fr = (Bt - my) / ih;
      ax?.show({ lines: [[mx, T, mx, Bt], [L, my, R, my]], chips: [{ ax: 'yl', x: L - 6, y: my + 3.5, a: 'end', t: M.fKu(Math.max(0, z.y0 + fr * (z.y1 - z.y0))) }, ...(showClose ? [{ ax: 'yr' as const, x: R + 6, y: my + 3.5, a: 'start' as const, t: M.fPx((z.r0 as number) + fr * ((z.r1 as number) - (z.r0 as number))) }] : []), { ax: 'x', x: mx, y: Bt + 15, a: 'middle', t: M.fD(prep.dates[r.s0 + i]) }] });
      const k = layerAt(mx, my), pick = k >= 0 && k < top.length;
      if (UI.INVSEL || lkeys.every((_, q) => off(q))) { tip.style.display = 'none'; return pick ? 'pointer' : '' }
      tip.innerHTML = `<span class="d">${M.fD(prep.dates[r.s0 + i])}</span>` + top.map((p, q) => (off(q) ? '' : `<div class="r"><i style="background:${serOf(q)}"></i><span>${esc(p.key)}</span><b>${M.fKu(layers[q][i])}</b></div>`)).join('') + (rest.length && !off(layers.length - 1) ? `<div class="r"><i style="background:var(--bp-dim)"></i><span>${W.inv.other(rest.length)}</span><b>${M.fKu(layers[layers.length - 1][i])}</b></div>` : '');
      tip.style.left = '0px'; tip.style.display = 'block';
      const tw = tip.offsetWidth, tl = mx > (L + R) / 2 ? mx - tw - 8 : mx + 8;
      tip.style.left = Math.max(L, Math.min(R - tw, tl)) + 'px'; tip.style.top = T + (rsVisible() ? 30 : 0) + 'px';
      return pick ? 'pointer' : '';
    },
  });
  host.onclick = e => { if (!sv) return; const b = sv.getBoundingClientRect(), mx = e.clientX - b.left, my = e.clientY - b.top; if (mx < L || mx > R || my < T || my > Bt) return; const k = layerAt(mx, my); invPick(k >= 0 && k < top.length ? top[k].key : null) };
  zoomSync(host);
  return { top, rest, layers, tot, PS, home: H.x0, mark: i => { const mk = sv?.querySelector('.mk'); if (!mk) return; if (i == null || i < z.x0 || i > z.x1) { mk.setAttribute('visibility', 'hidden'); ax?.hide(); return } const x = X(i); mk.setAttribute('x1', String(x)); mk.setAttribute('x2', String(x)); mk.setAttribute('visibility', 'visible'); ax?.show({ chips: [{ ax: 'x', x, y: Bt + 15, a: 'middle', t: M.fD(prep.dates[r.s0 + i]) }] }) } };
}
/** a column of the Broker inventory card's list: its key, its head (`short`: the short words of a list under its chart) and its
    cell */
interface InvCol { k: string; head: (short: boolean) => string; cell: (p: M.Pos) => string }
/** UD450 B d: the columns of that list that give way, in this order, where the list does not fit its card */
export const INV_GIVE = ['share', 'corr'] as const;
export function renderInv(el: HTMLElement, r: M.Row | null, d: Detail | null) {
  if (!r) { el.innerHTML = `<div class="card-h"><h3>${W.inv.titleNone}</h3></div><div class="tc-empty">${W.side.noRows}</div>`; return }
  const p0 = perLabel(S.F), Wd = el.clientWidth;
  const head = `<div class="card-h"><div class="ttl"><h3>${esc(W.inv.title(r.t))}</h3><span class="ttl-s">${esc(Wd < 700 ? W.inv.subShort(p0) : W.inv.subLong(p0, filtTxt()))}</span></div>${fwx('inv', W.inv.expand)}</div>`;
  const wait = pending(d); if (wait) { el.innerHTML = head + wait; return }
  const R = (d as Detail).r as M.StockResult, prep = (d as Detail).prep as M.StockPrep, { hold, top, rest } = invSplit(R.positions), corr = corrOf(R, prep);
  if (!hold.length) { el.innerHTML = head + `<div class="tc-empty">${W.trap.empty}</div>`; return }
  const tot = hold.reduce((s, p) => s + p.inv, 0), room = Wd - 32;
  // the legend above the chart (decision 10), its first item at the plot's left edge (UD142: it crowded the axis title)
  const lgd = `<div class="ilg" style="padding-left:${INV_L}px">${invLegend(top, [...rest, ...M.invGone(R.positions)], UI.INVHIDE)}</div>`;
  const ks = keysOf(UI.ISORT, IBASE), rowsS = orderBy(hold, ks, (p, k) => IK[k](p, corr));
  const colOf = (p: M.Pos) => { const k = top.indexOf(p); return k < 0 ? 'var(--bp-dim)' : serOf(k) };
  /* the list's columns. D-18: Share is the lots' share, so it is not a sort of its own (Lots held sorts both); UD142
     (definition A): the broker-side's Corr. beside the broker, its number only (the bar dropped 2026-12-06). `short`: the
     heads' short words (a list under its chart) */
  const COLS: InvCol[] = [
    { k: 'key', head: () => sortHead(ks, 'key', W.inv.heads.key), cell: p => `<span style="display:flex;align-items:center;white-space:nowrap"><i class="sq2" style="background:${colOf(p)}"></i>${bkTag(p)}</span>` },
    { k: 'corr', head: () => sortHead(ks, 'corr', W.inv.heads.corr, 'r crh', W.inv.corrTip), cell: p => corrCell(corr(p)) },
    { k: 'inv', head: sh => sortHead(ks, 'inv', sh ? W.inv.heads.invS : W.inv.heads.inv, 'r'), cell: p => `<b>${M.fKu(p.inv)}</b>` },
    { k: 'share', head: () => `<span class="r">${W.inv.heads.share}</span>`, cell: p => `<b>${M.fPct(p.inv / tot, 0, false)}</b>` },
    { k: 'avg', head: sh => sortHead(ks, 'avg', sh ? W.inv.heads.avgS : W.inv.heads.avg, 'r'), cell: p => `<b>${M.fPx(p.avg)}</b>` },
    { k: 'dist', head: sh => sortHead(ks, 'dist', sh ? W.inv.heads.distS : W.inv.heads.dist, 'r'), cell: p => `<b class="${M.cls(p.pct)}">${M.fPct(p.pct, 1)}</b>` },
  ];
  const sk = (k: string) => (W.inv.heads as Record<string, string>)[k];
  /* the list of these columns: each column at least as wide as its widest cell, the room they leave shared between them, so
     no column holds a blank gap (the user 2026-12-06: "keep antara column length bagus agar tidak leave much blank space").
     `nat`: the width its columns, their gaps and its paddings need */
  const listOf = (cols: InvCol[], short: boolean, w: number | null) => {
    const ihead = `<div class="ilh" role="row" style="grid-template-columns:__G__">${cols.map(c => c.head(short)).join('')}</div>`;
    const irows = rowsS.map(p => `<div class="ilr${p.key === UI.INVSEL ? ' on' : ''}" data-k="${p.key}" role="button" tabindex="0" aria-pressed="${p.key === UI.INVSEL}" style="grid-template-columns:__G__">${cols.map(c => c.cell(p)).join('')}</div>`).join('');
    const icw = measureCols(el, `<div class="il">${(ihead + irows).split('__G__').join(`repeat(${cols.length},max-content)`)}</div>`, '.ilh,.ilr');
    const g = icw.map(x => `minmax(${x}px,1fr)`).join(' '), nat = icw.reduce((a, x) => a + x, 0) + 8 * (cols.length - 1) + 16;
    return { nat, html: `<div class="il"${w ? ` style="width:${w}px"` : ''}${cols.length < COLS.length ? ` data-left="${COLS.filter(c => !cols.includes(c)).map(c => c.k).join(' ')}"` : ''}>${ihead.split('__G__').join(g)}<div class="ilb">${irows.split('__G__').join(g)}</div><div class="ilf"><span>${esc(W.inv.foot(hold.length, M.fKu(tot)))}</span>${noteHtml(UI.ISORT, sk)}</div></div>` };
  };
  /* UD450 B d, e (the user 2026-12-18: "B: perbaiki di ronde refine sekarang"; KNOWN SLOP KS-04, KS-01): the list is never wider
     than its room. Beside the chart only where its columns fit beside a chart of at least half the card (the chart 58% of
     the card, or what the list leaves it): with a fixed 42% the list's columns did not fit (420 px in 261-281 px at cards of
     712-760 px; on the old code the chart's column, as wide as its legend, pushed the whole list out of the card). Under the
     chart otherwise, at the card's width; where its columns still do not fit (a 360 px phone: Avg 29 px past the screen),
     columns give way, Share first (it is Lots held over their total), then Corr.; the broker, its lots, its average cost and
     the close against it always stay */
  const full = listOf(COLS, false, null), side = Wd >= 700 && room - 24 - full.nat >= Math.round(room * 0.5);
  const cw = Math.max(120, side ? Math.min(Math.round(room * 0.58), room - 24 - full.nat) : room), chH = side ? 264 : 160, listW = side ? room - cw - 24 : null;
  const cvh = `<div class="cv icv" style="width:${cw}px;height:${chH}px"></div>`;
  /* UD450 B e: the chart's column is as wide as its chart, so the legend wraps inside it. Without a width the column took its
     legend's one-line width (12 chips of the 849 stocks' broker-sides, 789 px at 1504 px), ran past the card, and the card's
     edge cut "XI-F" and hid "Other", "Close" and the list; the column grows down with the legend's lines, within the card */
  el.innerHTML = head + (side ? `<div class="ibd"><div class="icol" style="width:${cw}px">${lgd}${cvh}</div>${listOf(COLS, false, listW).html}</div>` : `<div class="ibd vst">${lgd}${cvh}${listOf(COLS, true, null).html}</div>`);
  /* a list a little wider than its room narrows its gaps first, as before (8 down to 2 px: 390 px keeps every column); where
     that is not enough a column gives way (INV_GIVE) and the gaps are tried again */
  const over = () => { const b = $('.ilb', el) as HTMLElement; return b.scrollWidth - b.clientWidth };
  const tighten = (n: number) => { const o = over(); if (o <= 0) return true; const gp = Math.max(2, 8 - Math.ceil(o / (n - 1))); $$('.ilh,.ilr', el).forEach(x => (x.style.columnGap = gp + 'px')); return over() <= 0 };
  let n = COLS.length;
  for (let i = 0; !tighten(n) && !side && i < INV_GIVE.length; i++) { const keep = COLS.filter(c => !(INV_GIVE.slice(0, i + 1) as readonly string[]).includes(c.k)); n = keep.length; ($('.il', el) as HTMLElement).outerHTML = listOf(keep, true, null).html }
  const draw = () => { invChart($('.icv', el) as HTMLElement, { r: R, prep, w: cw, h: chH, id: 'inv', hide: UI.INVHIDE }) };
  draw();
  const ilb = $('.ilb', el) as HTMLElement; ($('.ilh', el) as HTMLElement).style.paddingRight = 4 + ilb.offsetWidth - ilb.clientWidth + 'px';
  /* its body scrolls in the share the card leaves it, under the chart or beside it: it ends on its last whole row, its rows
     grown at most 1.5x (UI_TABLES_LAYOUT T2; the list under the chart cut its third row with the 849 stocks at 1504 px) */
  fitList(ilb, { rows: '.ilr' });
  // EXEC-UI-CONSISTENCY 3A (T5, T6): the layer picked on the chart has its row in view (its list scrolls, not the page)
  const on = $('.ilr.on', ilb) as HTMLElement | null;
  if (on) { const rr = on.getBoundingClientRect(), br = ilb.getBoundingClientRect(); if (rr.top < br.top || rr.bottom > br.bottom) ilb.scrollTop += rr.top - br.top - 2 * rr.height }
  $$('.ilr', el).forEach(x => { const go = () => invPick(x.dataset.k as string); x.addEventListener('click', go); x.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go() } }) });
  wireSort(el, () => UI.ISORT, v => { UI.ISORT = v }, IBASE, () => renderInv(el, r, d), ['key']);
  wireInvLegend(el, draw);
}

export { GCOL };
