/* EXEC-SECTOR-WINDOWS (go user 2026-12-13): the expand windows of the Sector Analysis cards, built on the final mockups
   (verification/sector/mockups/, PLAN.md SECTOR-SUBPANEL-WINDOWS 1-13). This file is the engine every window shares:
   - the frame is EDGE's one expand window (shared/expand-window.ts); inside it a filter rail (the Leaderboard window's
     .fw-k row), a left panel and a right panel split by a draggable border, the right one split again into a chart and a
     table (or a table only); "Enlarge table" gives the table the whole right panel (the user: "panel kanan entirely di full
     kan table tanpa ada sisa chart"); the window opens in the middle of the screen as large as its content needs;
   - the tables: the page's header sort (T9, "Clear sort"), no column resizing, headers of at most two lines with columns as
     wide as their longest header line, rows of at most two lines, a search over tickers and names;
   - the charts: the shared gestures (shared/chart-zoom.ts: C15 smooth zoom, throw, Ctrl box, axis stretch, Reset), a line
     chart whose value axis follows the dates in view, a scatter with labels that never overlap and the selection as opsi 2
     (C6a), a zoomable market map; the legend's hover spotlights its series (C16, the user "8 aja").
   The windows themselves (what each one shows) are in xv-ov.ts, xv-rs.ts, xv-rot.ts, xv-pm.ts and xv-br.ts. */
import * as M from './model.ts';
import { cloneState, type Ctx, type State, type StocksState } from './ctx.ts';
import { $, $$, esc, scrollCues, sortLine, sortTh, sortWire, tipHide, tipShow } from './ui.ts';
import { W } from './words.ts';
import { openExpandWindow, type ExpandWindow } from '../../shared/expand-window.ts';
import { axHover, dateView, dateZoom, scatterView, scatterZoom, winTicks, stepDecimals, type AxLayer, type DWin, type Win, type Plot } from '../../shared/chart-zoom.ts';
import type { StocksFile } from './types.ts';

type N = M.N;
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export const XC = ['#e11d48', '#0891b2', '#65a30d', '#c026d3'];          // the compared sectors (Ctrl+click), in order
export const PC = ['#0070f3', '#f59e0b', '#7c3aed', '#089981'];          // picked stocks on a line chart
export const QC: Record<string, string> = { Leading: 'var(--up)', Weakening: 'var(--amber-500,#d97706)', Lagging: 'var(--down)', Improving: 'var(--blue)' };

/* ===================== the window ===================== */
export interface XEls {
  rail: HTMLElement; wb: HTMLElement; left: HTMLElement; lt: HTMLElement; ls: HTMLElement; ln: HTMLElement; lb: HTMLElement;
  right: HTMLElement; ch: HTMLElement; cht: HTMLElement; chs: HTMLElement; lg: HTMLElement; cv: HTMLElement;
  tb: HTMLElement; tbt: HTMLElement; tbs: HTMLElement; tn: HTMLElement; tw: HTMLElement; q: HTMLInputElement; big: HTMLButtonElement;
}
export interface XV {
  c: Ctx; D: M.Data; el: XEls; win: ExpandWindow;
  /** the search over the right table (tickers and names), upper case */
  q: string;
  /** the legend item the pointer is on (C16), or null */
  hl: { id: string; text: string } | null;
  /** draws everything again (a choice changed); `repaint` draws only the chart (a legend hover, a selection) */
  draw(): void; repaint(): void;
  /** a stock file (loads it; the window draws again when it arrives) */
  stocks(sector: string): StocksState;
  /** the sort keys of each table (kept across redraws) */
  sorts: Record<string, M.SortKey[]>;
  /** sizes the window to its content once, after the first drawing */
  fitted: boolean;
  /** set while a repaint draws the chart only: the tables keep their rows (PAGE_PERFORMANCE rule 3) */
  chartOnly: boolean;
  /** the window's tables (their equal gaps run again on a resize) */
  tables: Set<XTable>;
}
export interface XDef {
  /** 'chart': a chart above the right table; 'table': the right panel is the table only */
  mode: 'chart' | 'table';
  /** a left panel that is a visual of a fixed width (the card's own: slope chart, compass tiles), else its table's width */
  leftW?: number;
  /** builds the window's state and binds its controls once; returns the draw of everything */
  open(x: XV): () => void;
}
const vw = () => innerWidth, vh = () => innerHeight;

export function openXv(def: XDef, page: Ctx, host: { ctx(S: State, win: boolean, redraw: () => void): Ctx & { alive: boolean } }, from: HTMLElement | null, title: string) {
  const S = cloneState(page.S);
  const win = openExpandWindow({ title, cls: 'xvw', width: Math.min(vw() - 48, 1400), height: Math.min(vh() - 48, 880), from, closeLabel: W.win.close,
    keepEsc: '.xv-q input:not(:placeholder-shown)', onResize: () => { if (x) { if ((vw() < 700) !== x.el.wb.classList.contains('narrow')) fit(def, x); x.repaint(); regapAll(x) } }, onClose: () => { if (c) c.alive = false; tipHide() } });
  win.body.innerHTML = `<div class="xv-rail fw-k"></div><div class="xv-wb">
    <aside class="xv-l"><div class="xv-h"><b class="xv-lt"></b><span class="xv-ls"></span></div><div class="xv-note" hidden></div><div class="xv-lb"></div></aside>
    <div class="xv-g v" role="separator" aria-orientation="vertical" tabindex="0" title="${esc(W.xv.drag)}"><span class="grip"></span></div>
    <section class="xv-r${def.mode === 'table' ? ' tonly' : ''}">
      <div class="xv-ch"><div class="xv-h"><b class="xv-cht"></b><span class="xv-chs"></span></div><div class="xv-lg"></div><div class="xv-cv" data-chart></div></div>
      <div class="xv-g h" role="separator" aria-orientation="horizontal" tabindex="0" title="${esc(W.xv.drag)}"><span class="grip"></span></div>
      <div class="xv-tb"><div class="xv-h xv-tbh"><b class="xv-tbt"></b><span class="xv-tbs"></span><span class="sp"></span>
        <label class="xv-q"><svg class="ic ic-sm" aria-hidden="true"><use href="#i-search"/></svg><input type="search" placeholder="${esc(W.search.stock)}" aria-label="${esc(W.search.stock)}"></label>
        <button type="button" class="btn sm xv-big"${def.mode === 'table' ? ' hidden' : ''}>${esc(W.xv.enlarge)}</button></div>
        <div class="xv-note xv-tn" hidden></div><div class="xv-tw" data-scroll="y"></div></div>
    </section></div>`;
  const b = win.body, q = (s: string) => $(s, b);
  const el: XEls = { rail: q('.xv-rail'), wb: q('.xv-wb'), left: q('.xv-l'), lt: q('.xv-lt'), ls: q('.xv-ls'), ln: q('.xv-l .xv-note'), lb: q('.xv-lb'),
    right: q('.xv-r'), ch: q('.xv-ch'), cht: q('.xv-cht'), chs: q('.xv-chs'), lg: q('.xv-lg'), cv: q('.xv-cv'),
    tb: q('.xv-tb'), tbt: q('.xv-tbt'), tbs: q('.xv-tbs'), tn: q('.xv-tn'), tw: q('.xv-tw'), q: q('.xv-q input') as HTMLInputElement, big: q('.xv-big') as HTMLButtonElement };
  let render: () => void = () => {};
  let c: Ctx & { alive: boolean };
  const x: XV = { c: null as any, get D() { return c.D }, el, win, q: '', hl: null, sorts: {}, fitted: false, chartOnly: false, tables: new Set(),
    draw: () => { if (!c.alive) return; try { render() } catch (e) { console.error(e) } if (!x.fitted) { x.fitted = true; requestAnimationFrame(() => fit(def, x)) } requestAnimationFrame(() => c.alive && scrollCues(x.win.body)) },
    repaint: () => { if (!c.alive) return; x.chartOnly = true; try { x.draw() } finally { x.chartOnly = false } },
    stocks: (s: string) => c.stocks(s) } as XV;
  c = host.ctx(S, true, () => x.draw()); x.c = c;
  splitters(x);
  el.q.oninput = () => { x.q = el.q.value.trim().toUpperCase(); x.draw() };
  el.big.onclick = () => { const on = el.right.classList.toggle('tfull'); el.big.textContent = on ? W.xv.showChart : W.xv.enlarge; el.big.setAttribute('aria-pressed', String(on)); x.draw(); regapAll(x) };
  legendHover(x);
  render = def.open(x);
  x.draw();
  return x;
}

/** the window opens in the middle of the screen as large as its content (the user 2026-12-13: "subpanel muncul di tengah layar
    dan user tidak perlu resize lagi"): the left panel at its table's width (or the visual's), the right one at its table's
    width (a chart side at least 640 px), never wider than the screen; a window without a chart as tall as its content */
function fit(def: XDef, x: XV) {
  const { el, win } = x, w0 = win.el;
  // UI_TABLES_LAYOUT L1: below about 620 px the panels stack, the chart first, each list capped, the body scrolling
  const narrow = vw() < 700; el.wb.classList.toggle('narrow', narrow);
  if (narrow) { const w = vw() - 16, h = vh() - 16; Object.assign(w0.style, { width: w + 'px', height: h + 'px', left: '8px', top: '8px' }); el.wb.style.removeProperty('--lw'); x.draw(); return }
  // a table's room: the width its columns need for equal gaps (XTable.need, UI_TABLES_LAYOUT T1), else as drawn; + a scrollbar
  const nat = (box: HTMLElement) => { const xt = (box as any).__xt as XTable | undefined; if (xt?.need) return Math.ceil(xt.need) + 18; const t = box.querySelector('table') as HTMLTableElement | null; if (!t) return 0;
    if (t.style.width) { const q = getComputedStyle(t); return t.offsetWidth + (parseFloat(q.marginLeft) || 0) + (parseFloat(q.marginRight) || 0) + 18 }   // a card visual of a set width (the pair matrix)
    const keep = t.style.minWidth; t.style.minWidth = '0'; t.style.width = 'max-content'; const w = t.offsetWidth; t.style.minWidth = keep; t.style.width = ''; return w + 18 };
  const chrome = w0.offsetWidth - el.wb.offsetWidth, nr = Math.max(def.mode === 'chart' ? 640 : 0, nat(el.tw));
  let nl = def.leftW ?? Math.max(340, nat(el.lb));
  // short of room for both, the left list gives up its equal gaps first (down to its natural width): the right side keeps its table
  const lt = (el.lb as any).__xt as XTable | undefined, room = vw() - 48 - chrome - 9;
  if (!def.leftW && lt?.nat && nl + nr > room) nl = Math.max(340, Math.ceil(lt.nat) + 18, room - nr);
  const w = Math.min(vw() - 48, nl + 7 + nr + chrome + 2);
  let h = Math.min(vh() - 48, 880);
  if (def.mode === 'table') {
    // each side as tall as its heading, notes and whole content (the scroll boxes counted at their content's height)
    const inner = (box: HTMLElement) => [...box.children].reduce((s, n) => s + (n as HTMLElement).offsetHeight, 0);
    const side = (p: HTMLElement, sc: HTMLElement) => [...p.children].reduce((s, n) => s + (n === sc ? inner(sc) : (n as HTMLElement).offsetHeight), 0);
    const hc = w0.offsetHeight - el.wb.offsetHeight, lH = side(el.left, el.lb), rH = side(el.tb, el.tw);
    h = Math.min(vh() - 48, Math.max(420, hc + Math.max(lH, rH) + 12));
  }
  w0.style.width = w + 'px'; w0.style.height = h + 'px';
  w0.style.left = Math.max(0, Math.round((vw() - w) / 2)) + 'px'; w0.style.top = Math.max(0, Math.round((vh() - h) / 2)) + 'px';
  el.wb.style.setProperty('--lw', Math.min(nl, w - chrome - 487) + 'px');
  x.draw(); regapAll(x);
}

/** the equal gaps of every table of the window again (after the window or a panel changed size: UI_TABLES_LAYOUT L3) */
const regapAll = (x: XV) => requestAnimationFrame(() => { x.tables.forEach(t => { if (t.el?.isConnected) t.regap(); else x.tables.delete(t) }); scrollCues(x.win.body) });
/* the borders left|right and chart/table: drag, arrow keys, a double-click gives the first size back */
function splitters(x: XV) {
  const { el } = x;
  const one = (g: HTMLElement, axis: 'x' | 'y', get: () => number, set: (v: number) => void, def: () => number) => {
    g.onpointerdown = e => { e.preventDefault(); g.setPointerCapture(e.pointerId); g.classList.add('drag'); const p0 = axis === 'x' ? e.clientX : e.clientY, v0 = get();
      g.onpointermove = ev => { set(v0 + (axis === 'x' ? ev.clientX : ev.clientY) - p0); x.repaint() }; g.onpointerup = () => { g.classList.remove('drag'); g.onpointermove = null; regapAll(x) } };
    g.ondblclick = () => { set(def()); x.repaint(); regapAll(x) };
    g.onkeydown = e => { const k = ({ ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 } as Record<string, number>)[e.key]; if (k) { e.preventDefault(); set(get() + k * (e.shiftKey ? 60 : 16)); x.repaint(); regapAll(x) } };
  };
  let lw0 = 0, chh: number | null = null;
  const lw = () => el.left.offsetWidth;
  one($('.xv-g.v', x.win.body), 'x', lw, v => { if (!lw0) lw0 = lw(); el.wb.style.setProperty('--lw', Math.max(300, Math.min(el.wb.clientWidth - 420, v)) + 'px') }, () => lw0 || lw());
  const rh = () => el.right.clientHeight - 7;
  one($('.xv-g.h', x.win.body), 'y', () => chh ?? el.ch.offsetHeight, v => { chh = Math.max(150, Math.min(rh() - 120, v)); el.right.style.setProperty('--chh', chh + 'px') }, () => { chh = null; el.right.style.removeProperty('--chh'); return rh() / 2 });
}

/* ===================== the legend: clickable chips; the hover spotlights the series (C16, the user "8 aja") ===================== */
export interface LgItem { id: string; t: string; c?: string; dash?: boolean; on?: boolean; rm?: boolean }
export function legend(x: XV, items: LgItem[]) {
  const h = items.map(it => `<button type="button" class="lgc${x.hl && x.hl.id !== it.id ? ' dim' : ''}" data-lg="${esc(it.id)}" aria-pressed="${it.on !== false}"><i class="${it.dash ? 'd' : ''}" style="${it.dash ? '' : 'background:' + (it.c || 'var(--text)')}"></i>${esc(it.t)}${it.rm ? '<span class="rm" aria-hidden="true">×</span>' : ''}</button>`).join('');
  const lg = x.el.lg as HTMLElement & { _h?: string };
  if (lg._h !== h) { lg._h = h; lg.innerHTML = h }
}
function legendHover(x: XV) {
  const lg = x.el.lg;
  const set = (b: HTMLElement | null) => { const v = b ? { id: b.dataset.lg as string, text: b.textContent || '' } : null; if ((v && x.hl && v.id === x.hl.id) || (!v && !x.hl)) return; x.hl = v;
    $$('.lgc', lg).forEach(e => e.classList.toggle('dim', !!b && e !== b)); x.repaint() };
  lg.addEventListener('mouseover', e => set((e.target as Element).closest('[data-lg]') as HTMLElement | null));
  lg.addEventListener('mouseleave', () => set(null));
}
/** whether a series matches the legend item under the pointer (true when none is) */
export const lgOn = (x: XV, lg: string | undefined) => !x.hl || x.hl.id === lg;

/* ===================== the table ===================== */
export interface XCol<R = any> { k: string; label: string | (() => string); name?: string; w: number; l?: boolean; txt?: boolean; html(r: R): string; hot?(): boolean; hidden?: boolean }
export interface XTableOpts<R = any> {
  id: string; cols: XCol<R>[]; rows(): R[]; key(r: R): string; def: M.SortKey | null;
  onRow?(k: string, e: MouseEvent | KeyboardEvent, cell: string | null): void; onPeek?(k: string | null): void; on?(r: R): boolean;
  foot?(): R[]; cls?: string; empty?(): string; search?(r: R): string; nosort?: boolean; note?: HTMLElement;
}
let HC: CanvasRenderingContext2D | null | undefined;
/** the width of a header's longest line (a header breaks only where its label says: <br>) */
export const headW = (label: string) => { if (HC === undefined) HC = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d'); if (!HC) return 60; HC.font = '600 12.5px Inter, system-ui, sans-serif'; return Math.max(...label.replace(/­/g, '').split(/<br\s*\/?>/).map(t => HC.measureText(t.replace(/<[^>]+>/g, '').replace(/&gt;/g, '>').replace(/&amp;/g, '&')).width)) };
/** UI_TABLES_LAYOUT T1 for a table whose text columns read from the left and whose figures read from the right: the extra
    width of each column that makes the gaps of a typical row equal. A left-aligned column's slack is on its right (it
    widens the gap after it), a right-aligned one's on its left (the gap before it); `w` the columns' widths, `med` each
    column's median text width, `left` its alignment, `free` the width left over. A gap no column can widen (a figure
    followed by a text) keeps its padding; whatever cannot even the gaps out goes to the last column. */
export function gapExtrasLR(w: number[], med: number[], left: boolean[], free: number, pl: number[] = [], pr: number[] = []): number[] {
  const n = w.length, extra = Array(n).fill(0) as number[];
  if (n < 2 || free <= 0) { if (n) extra[n - 1] = Math.max(0, free); return extra }
  const own = (g: number) => (!left[g + 1] ? g + 1 : left[g] ? g : -1);                 // the column that widens gap g
  const G = [...Array(n - 1).keys()].filter(g => own(g) >= 0), base = G.map(g => gapAt(w, med, left, g, pl, pr));
  if (!G.length) { extra[n - 1] = free; return extra }
  // water-filling: the level T at which the gaps below it take up `free`
  const srt = [...base].sort((a, b) => a - b); let T = srt[0], left2 = free;
  for (let i = 0; i < srt.length; i++) { const next = i + 1 < srt.length ? srt[i + 1] : Infinity, cost = (next - srt[i]) * (i + 1);
    if (cost >= left2) { T = srt[i] + left2 / (i + 1); left2 = 0; break } left2 -= cost; T = next }
  G.forEach((g, i) => (extra[own(g)] += Math.max(0, T - base[i])));
  const used = extra.reduce((q, v) => q + v, 0); if (free - used > 0.01) extra[n - 1] += free - used;
  return extra;
}
/** the gap of a typical row between columns g and g + 1: from the end of g's text to the start of g + 1's (paddings `pl`, `pr`) */
export function gapAt(w: number[], med: number[], left: boolean[], g: number, pl: number[] = [], pr: number[] = []): number {
  const L = (i: number) => pl[i] || 0, R = (i: number) => pr[i] || 0;
  return (left[g] ? w[g] - L(g) - med[g] : R(g)) + (left[g + 1] ? L(g + 1) : w[g + 1] - R(g + 1) - med[g + 1]);
}
/** the width a table needs for equal gaps: its columns' natural widths plus what lifts every gap a column can widen to the widest */
export function equalWidth(w: number[], med: number[], left: boolean[], pl: number[] = [], pr: number[] = []): number {
  const n = w.length, G = [...Array(Math.max(0, n - 1)).keys()].filter(g => !left[g + 1] || left[g]), gs = G.map(g => gapAt(w, med, left, g, pl, pr));
  const top = gs.length ? Math.max(...gs) : 0;
  return w.reduce((q, v) => q + v, 0) + gs.reduce((q, v) => q + (top - v), 0);
}
/** a text broken into at most `max` lines of `maxW` px (words kept whole; a word longer than a line, or what does not fit
    in the last line, ends in "…"); `font` a canvas font */
export function wrapText(t: string, maxW: number, max: number, font = '600 11px Inter, system-ui, sans-serif'): string[] {
  if (HC === undefined) HC = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  const mw = (q: string) => { if (!HC) return q.length * 6.4; HC.font = font; return HC.measureText(q).width };
  const fit = (q: string) => { if (mw(q) <= maxW) return q; while (q.length > 1 && mw(q + '…') > maxW) q = q.slice(0, -1); return q + '…' };
  const out: string[] = []; let cur = '';
  for (const wd of t.split(/\s+/)) { const nx = cur ? cur + ' ' + wd : wd; if (mw(nx) <= maxW) { cur = nx; continue } if (cur) out.push(cur); cur = wd; if (out.length === max) break }
  if (out.length < max && cur) out.push(cur);
  if (out.length > max) out.length = max;
  const used = out.join(' ').split(/\s+/).length, all = t.split(/\s+/).length;
  if (used < all && out.length) out[out.length - 1] = fit(out[out.length - 1] + ' ' + t.split(/\s+/).slice(used).join(' '));
  return out.map(fit);
}
/** the width of a cell's text, line by line (a Range over each text node: a block inside the cell, such as a ticker's name
    under it, is measured by its text, not by its box) */
export function textWidth(el: Element): number {
  // pieces on one line overlap vertically (a smaller font beside the figure sits a pixel lower), lines do not; a badge, a tag,
  // a swatch or a button counts as its box with its margins, a block inside the cell by its own content
  const g = document.createRange(), lines: { t: number; b: number; l: number; r: number }[] = [];
  const add = (l: number, t: number, r: number, b: number) => { if (r - l < 0.5) return; const q = lines.find(L => t < L.b - 1 && b > L.t + 1);
    if (q) { q.t = Math.min(q.t, t); q.b = Math.max(q.b, b); q.l = Math.min(q.l, l); q.r = Math.max(q.r, r) } else lines.push({ t, b, l, r }) };
  const walk = (n: Node) => {
    for (const c of n.childNodes) {
      if (c.nodeType === 3) { if (!c.textContent?.trim()) continue; g.selectNodeContents(c); for (const r of g.getClientRects()) add(r.left, r.top, r.right, r.bottom); continue }
      if (c.nodeType !== 1) continue;
      const e = c as HTMLElement, d = getComputedStyle(e).display;
      if (d === 'none') continue;
      if (d === 'inline' || d === 'block' || d === 'flex' || d === 'grid' || d === 'table' || d === 'contents') { walk(e); continue }
      const r = e.getBoundingClientRect(), q = getComputedStyle(e); add(r.left - (parseFloat(q.marginLeft) || 0), r.top, r.right + (parseFloat(q.marginRight) || 0), r.bottom);
    }
  };
  walk(el);
  return lines.reduce((w, L) => Math.max(w, L.r - L.l), 0);
}
const VMARGIN = 30;
/** the row count above which a table draws only the rows in view (PAGE_PERFORMANCE rule 4); a look check may lower it */
const VIRT = () => ((globalThis as any).__XV_VIRT as number) || 160;
/** a window's table. PAGE_PERFORMANCE rule 3: a view change keeps the table element and its rows; only the rows whose
    content changed are replaced, the body is rebuilt when the rows' order or set changed, the whole table when its columns
    did; a chart-only repaint (a hover, a legend, a splitter) leaves it alone. Rule 4: over 160 rows only the rows in view
    (and a margin) are drawn. UI_TABLES_LAYOUT T1: the width left over goes into equal gaps (again after a resize). */
export function table<R>(x: XV, box: HTMLElement, o: XTableOpts<R>) {
  const prev = (box as any).__xt as XTable | undefined;
  if (x.chartOnly && prev && prev.id === o.id) return prev;
  const keys = (x.sorts[o.id] = x.sorts[o.id] || []);
  const all = o.rows(), rows = o.nosort ? all : M.sortBy([...all], keys, o.def);
  const shown = o.search && x.q ? rows.filter(r => o.search!(r).toUpperCase().includes(x.q)) : rows;
  const lab = (c: XCol<R>) => (typeof c.label === 'function' ? c.label() : c.label);
  // a header's need: its longest line, the cell's padding and the sort mark; the column's first width also its definition's
  const need = o.cols.map((c, i) => (c.hidden ? 0 : Math.ceil(headW(lab(c))) + 20 + (i === 0 || i === o.cols.length - 1 ? 8 : 0) + (o.nosort ? 0 : 22)));
  const widths = o.cols.map((c, i) => (c.hidden ? 0 : Math.max(c.w, need[i])));
  const th = (c: XCol<R>) => (c.hidden ? `<th class="hid" aria-hidden="true"></th>` : o.nosort ? `<th class="${c.l ? 'l' : ''}">${lab(c)}</th>` : sortTh(M.sortKeys(keys, o.def), c.k, lab(c), `${c.l ? 'l' : ''}${c.hot?.() ? ' hot' : ''}`, '', { def: o.def }));
  const tr = (r: R, ft = false) => `<tr${ft ? '' : ` data-k="${esc(o.key(r))}" tabindex="0" class="ck${o.on?.(r) ? ' on' : ''}"`}>${o.cols.map(c => (c.hidden ? '<td class="hid"></td>' : c.html(r))).join('')}</tr>`;
  const head = `<tr>${o.cols.map(th).join('')}</tr>`, cls = `tbl padat xv-t ${o.cls || ''}`, foot = o.foot ? o.foot().map(r => tr(r, true)).join('') : '';
  const ks = shown.map(r => o.key(r)), html = shown.map(r => tr(r)), empty = `<tr><td class="l xv-empty" colspan="${o.cols.length}">${esc(o.empty ? o.empty() : W.win.noRows)}</td></tr>`;
  const t: XTable = prev && prev.id === o.id && box.contains(prev.el) ? prev : { id: o.id, el: null as any, head: '', foot: '', cls: '', keys: [], html: [], i0: 0, i1: -1, rh: 36, widths: [], shown: [], reveal: () => {}, regap: () => {}, redraw: () => {}, o: null as any };
  t.o = o as XTableOpts; t.shown = shown;
  const virt = html.length > VIRT();
  const range = () => { if (!virt) return [0, html.length - 1]; const top = box.scrollTop, hh = (t.el.tHead as HTMLElement)?.offsetHeight || 40, vh = box.clientHeight || 600;
    const a = Math.max(0, Math.floor((top - hh) / t.rh) - VMARGIN), b = Math.min(html.length - 1, Math.ceil((top + vh) / t.rh) + VMARGIN); return [a, b] };
  const body = () => { const tb = t.el.tBodies[0]; if (!html.length) { tb.innerHTML = empty; t.i0 = 0; t.i1 = -1; return }
    const [a, b] = range(); t.i0 = a; t.i1 = b;
    tb.innerHTML = (virt && a > 0 ? `<tr class="xv-vsp" aria-hidden="true"><td colspan="${o.cols.length}" style="height:${a * t.rh}px;padding:0;border:0"></td></tr>` : '') + html.slice(a, b + 1).join('')
      + (virt && b < html.length - 1 ? `<tr class="xv-vsp" aria-hidden="true"><td colspan="${o.cols.length}" style="height:${(html.length - 1 - b) * t.rh}px;padding:0;border:0"></td></tr>` : '') };
  const top = box.scrollTop;
  if (!t.el || t.head !== head || t.cls !== cls || t.widths.join() !== widths.join()) {
    box.innerHTML = `<table class="${cls}"><colgroup>${widths.map(w => `<col style="width:${w}px">`).join('')}</colgroup><thead>${head}</thead><tbody></tbody>${o.foot ? `<tfoot>${foot}</tfoot>` : ''}</table>`;
    t.el = box.firstElementChild as HTMLTableElement; t.head = head; t.cls = cls; t.widths = widths; t.foot = foot; t.keys = []; t.html = [];
    if (!o.nosort) sortWire(box, keys, k => { x.sorts[o.id] = k; x.draw() }, { def: o.def, text: k => !!o.cols.find(c => c.k === k)?.txt, sel: 'th[data-k]' });
  }
  if (t.foot !== foot) { const tf = t.el.tFoot; if (tf) tf.innerHTML = foot; t.foot = foot }
  let changed = false;
  if (virt || t.keys.join('\u0001') !== ks.join('\u0001')) { body(); changed = true }
  else { const tb = t.el.tBodies[0]; for (let i = 0; i < html.length; i++) if (t.html[i] !== html[i]) { const old = tb.rows[i]; if (old) { old.insertAdjacentHTML('afterend', html[i]); old.remove() } changed = true } if (!html.length && !tb.rows.length) tb.innerHTML = empty }
  t.keys = ks; t.html = html;
  box.scrollTop = top;
  if (!(box as any).__xt) {
    // the rows' handlers are delegated to the box (the rows come and go), reading the table's latest options
    box.onclick = e => { const tt = (box as any).__xt as XTable, el = e.target as Element, bt = el.closest('[data-term]') as HTMLElement | null;
      if (bt) { e.stopPropagation(); x.c.terminal(bt.dataset.term as string); return }
      const r = el.closest('tbody tr[data-k]') as HTMLElement | null; if (!r) return; const cell = el.closest('td[data-c]') as HTMLElement | null; tt.o.onRow?.(r.dataset.k as string, e, cell ? (cell.dataset.c as string) : null) };
    box.onkeydown = e => { const tt = (box as any).__xt as XTable, r = (e.target as Element).closest('tbody tr[data-k]') as HTMLElement | null; if (!r || e.target !== r) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tt.o.onRow?.(r.dataset.k as string, e, null) }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const i = tt.keys.indexOf(r.dataset.k as string) + (e.key === 'ArrowDown' ? 1 : -1); if (i >= 0 && i < tt.keys.length) { tt.reveal(tt.keys[i]); (box.querySelector(`tr[data-k="${CSS.escape(tt.keys[i])}"]`) as HTMLElement | null)?.focus() } } };
    let peek: string | null = null;
    box.onmouseover = e => { const tt = (box as any).__xt as XTable; if (!tt.o.onPeek) return; const r = (e.target as Element).closest('tbody tr[data-k]') as HTMLElement | null, k = r ? (r.dataset.k as string) : null; if (k !== peek) { peek = k; tt.o.onPeek(k) } };
    box.onmouseleave = () => { const tt = (box as any).__xt as XTable; if (peek !== null && tt.o.onPeek) { peek = null; tt.o.onPeek(null) } };
    let raf = 0;
    box.addEventListener('scroll', () => { const tt = (box as any).__xt as XTable; if (!tt.virt || raf) return; raf = requestAnimationFrame(() => { raf = 0; tt.redraw() }) }, { passive: true });
  }
  t.virt = virt;
  t.redraw = () => { const [a, b] = range(); if (a !== t.i0 || b !== t.i1) { const s = box.scrollTop; body(); box.scrollTop = s } };
  t.reveal = (k: string) => { const i = t.keys.indexOf(k); if (i < 0) return; if (virt) { const hh = (t.el.tHead as HTMLElement)?.offsetHeight || 40, y = hh + i * t.rh; if (y < box.scrollTop + hh || y + t.rh > box.scrollTop + box.clientHeight) box.scrollTop = Math.max(0, y - box.clientHeight / 2); t.redraw() }
    (box.querySelector(`tr[data-k="${CSS.escape(k)}"]`) as HTMLElement | null)?.scrollIntoView({ block: 'nearest' }) };
  // T1: the slack of a table narrower than its box goes into equal gaps (measured on the drawn rows: their text, not their cells)
  t.regap = () => {
    // the columns' natural widths (their header's need, their widest cell), then the box's slack into equal gaps
    const cols = [...t.el.querySelectorAll(':scope > colgroup > col')] as HTMLElement[], W0 = box.clientWidth;
    if (!W0 || !cols.length) return;
    const vis = o.cols.map((c, i) => [c, i] as const).filter(([c]) => !c.hidden);
    const body = [...t.el.tBodies[0].rows].filter(r => !r.classList.contains('xv-vsp') && r.cells.length === o.cols.length).slice(0, 120), foot = t.el.tFoot ? [...t.el.tFoot.rows] : [];
    if (!body.length) return;
    // the window may still be scaling in as it opens: the text is measured in the table's own pixels
    const sc = t.el.getBoundingClientRect().width / (t.el.offsetWidth || 1) || 1, tw = (el: Element) => textWidth(el) / sc;
    const cs = vis.map(([, i]) => getComputedStyle(body[0].cells[i])), pl = cs.map(q => parseFloat(q.paddingLeft) || 0), pr = cs.map(q => parseFloat(q.paddingRight) || 0);
    const med = vis.map(([, i]) => { const v = body.map(r => tw(r.cells[i])).sort((a, b) => a - b); return v.length % 2 ? v[v.length >> 1] : (v[(v.length >> 1) - 1] + v[v.length >> 1]) / 2 });
    // each cell with its own padding (a tree's industry rows are indented more than its sector rows)
    const padOf = new Map<string, number>(), pad = (c: HTMLTableCellElement) => { const k = c.className; let v = padOf.get(k); if (v == null) { const q = getComputedStyle(c); v = (parseFloat(q.paddingLeft) || 0) + (parseFloat(q.paddingRight) || 0); padOf.set(k, v) } return v };
    const all = [...body, ...foot].filter(r => r.cells.length === o.cols.length);
    const base = vis.map(([, i]) => Math.ceil(Math.max(need[i], Math.max(...all.map(r => tw(r.cells[i]) + pad(r.cells[i]))) + 1)));
    const left = vis.map(([c]) => !!c.l), sum = base.reduce((q, v) => q + v, 0);
    t.nat = sum; t.need = equalWidth(base, med, left, pl, pr); t.el.dataset.eq = W0 + 0.5 >= t.need ? '1' : '0';            // whether equal gaps fit (the look check reads it)
    const ex = W0 - sum > 0.5 ? gapExtrasLR(base, med, left, W0 - sum, pl, pr) : base.map(() => 0);
    vis.forEach(([, i], j) => (cols[i].style.width = (base[j] + ex[j]).toFixed(1) + 'px'));
    t.el.style.width = Math.max(sum, Math.min(W0, sum + ex.reduce((q, v) => q + v, 0))).toFixed(1) + 'px';
  };
  if (changed || !(box as any).__xt) requestAnimationFrame(() => { if (t.el.isConnected) { const r0 = t.el.tBodies[0].rows[virt && t.i0 > 0 ? 1 : 0] as HTMLElement | undefined; if (r0 && r0.offsetHeight) t.rh = r0.offsetHeight; t.regap() } });
  box.toggleAttribute('data-foot', !!o.foot); (box as any).__xt = t; x.tables.add(t);
  if (o.note) { const tx = sortLine(keys, k => (o.cols.find(c => c.k === k)?.name || lab(o.cols.find(c => c.k === k) as XCol<R>) || k).replace(/<br\s*\/?>/g, ' ').replace(/<[^>]+>/g, '').replace(/­/g, '')); if (o.note.innerHTML !== tx) { o.note.innerHTML = tx; o.note.hidden = !tx; $$('.rsr', o.note).forEach(bb => (bb.onclick = e => { e.stopPropagation(); x.sorts[o.id] = []; x.draw() })) } }
  return t;
}
export interface XTable { need?: number; nat?: number; id: string; el: HTMLTableElement; head: string; foot: string; cls: string; keys: string[]; html: string[]; i0: number; i1: number; rh: number; widths: number[]; shown: any[]; virt?: boolean; o: XTableOpts; reveal(k: string): void; regap(): void; redraw(): void }
/* cells */
export const tdNum = (v: N | undefined, f: (v: number) => string, tone = true) => `<td class="${tone && fin(v) ? M.clsText(v, f(v)) : ''}">${fin(v) ? esc(f(v)) : '—'}</td>`;
export const tdText = (t: string, cls = 'l') => `<td class="${cls}">${t}</td>`;
export const tdTicker = (t: string, name: string, mark = '') => `<td class="l tkc"><button type="button" class="tk" data-term="${esc(t)}" title="${esc(W.term.rowTip(t))}">${mark}${esc(t)}</button><small>${esc(name)}</small></td>`;
export const sw = (c: string | null, dash = false) => `<i class="xv-sw${dash ? ' d' : ''}" style="background:${c || 'var(--sx-dim)'}"></i>`;
export const qTag = (q: string | null) => (q ? `<span class="xv-qt" style="--qc:${QC[q] || 'var(--text-3)'}">${esc(W.quad[q] || q)}</span>` : '—');

/* ===================== a line chart of the series dates (dateZoom) ===================== */
export interface XSeries { n: string; label?: string; a: N[]; kind: 'other' | 'peek' | 'ih' | 'thin' | 'col' | 'sel' | 'hi'; color?: string; lg?: string; tag?: boolean }
export interface XLineOpts {
  id: string; key: string; dates: string[]; lo: number; hi: number;
  series(): XSeries[];
  /** values as a return since the start of the view (the cumulative charts), else as they are */
  rebase?: boolean;
  /** with rebase: this series' return since the start of the view is taken off every value (a return vs IHSG, pp) */
  bench?: N[] | null;
  fmt(v: number): string; invert?: boolean; noZero?: boolean;
  right?: { n: string; a: N[]; fmt(v: number): string } | null;
  /** the sessions in view after a gesture (the tables follow the view) */
  view?(a: number, b: number): void;
  click?(s: XSeries, e: MouseEvent): void;
  tipHead?(i: number): string;
}
const STY: Record<string, string> = { other: 'stroke="var(--sx-dim)" stroke-width="1"', peek: 'stroke="var(--text-3)" stroke-width="2"', ih: 'stroke="var(--text-3)" stroke-width="1.4" stroke-dasharray="4 3"',
  thin: 'stroke-width="1.2"', col: 'stroke-width="1.9"', sel: 'stroke="var(--text)" stroke-width="2.4"', hi: 'stroke="var(--text)" stroke-width="3"' };
const ORDER = ['other', 'peek', 'ih', 'thin', 'col', 'sel', 'hi'];
export function lineChart(x: XV, box: HTMLElement, o: XLineOpts) {
  const Wd = box.clientWidth, H = box.clientHeight;
  box.querySelector(':scope > svg')?.remove();
  if (!Wd || !H || o.hi - o.lo < 2) return;
  const ser = o.series(), lo = o.lo, hi = o.hi;
  const rb = (a: N[], i: number, b: number): N => { const v = a[i], p = a[b]; return fin(v) && fin(p) && p > 0 ? (v / p - 1) * 100 : null };
  const val = (s: { a: N[] }, i: number, b: number): N => { if (!o.rebase) { const v = s.a[i]; return fin(v) ? v : null } const r = rb(s.a, i, b); if (r == null || !o.bench) return r; const q = rb(o.bench, i, b); return q == null ? null : r - q };
  const range = (a: number, b: number, base: number) => { let mn = Infinity, mx = -Infinity; for (const s of ser) for (let i = Math.max(lo, a); i <= Math.min(hi, b); i++) { const v = val(s, i, base); if (v == null) continue; if (v < mn) mn = v; if (v > mx) mx = v }
    if (!isFinite(mn)) { mn = 0; mx = 1 } if (!o.invert && !o.noZero) { mn = Math.min(mn, 0); mx = Math.max(mx, 0) } const p = (mx - mn) * 0.06 + (o.invert ? 0.5 : 0.3); return [mn - p, mx + p] };
  const rr = (a: number, b: number) => { if (!o.right) return null; let mn = Infinity, mx = -Infinity; for (let i = Math.max(lo, a); i <= Math.min(hi, b); i++) { const v = o.right.a[i]; if (!fin(v)) continue; mn = Math.min(mn, v); mx = Math.max(mx, v) } if (!isFinite(mn)) return null; const p = (mx - mn) * 0.08 || 1; return [mn - p, mx + p] };
  const [fy0, fy1] = range(lo, hi, lo), fr = rr(lo, hi);
  const F: DWin = { x0: lo, x1: hi, y0: fy0, y1: fy1, ...(fr ? { r0: fr[0], r1: fr[1] } : {}) };
  const z = dateView(o.id, `${o.key}|${lo}|${hi}`, F) as DWin & { _fy?: [number, number]; _fr?: [number, number] };
  const RW = o.right ? 58 : Math.max(48, ...ser.filter(s => s.kind !== 'other' && s.kind !== 'thin' || s.tag).map(s => (s.label || s.n).length * 6.4 + 12));
  const P = { L: 52, T: 10, R: Wd - RW, B: H - 24 };
  let ax: AxLayer | null = null, near: XSeries | null = null, hovI = -1;
  const draw = () => {
    const a = Math.ceil(z.x0 - 1e-9), b = Math.floor(z.x1 + 1e-9), base = o.rebase ? Math.max(lo, Math.round(z.x0)) : lo;
    // the value axis follows the dates in view until the viewer stretches it (a drag on the axis); a double-click on it gives it back
    const fitY = range(a, b, base);
    if (!z._fy || (Math.abs(z.y0 - z._fy[0]) < 1e-9 && Math.abs(z.y1 - z._fy[1]) < 1e-9) || (Math.abs(z.y0 - F.y0) < 1e-9 && Math.abs(z.y1 - F.y1) < 1e-9)) { z.y0 = fitY[0]; z.y1 = fitY[1]; z._fy = [z.y0, z.y1] }
    const fitR = rr(a, b); if (fitR && (!z._fr || (Math.abs((z.r0 as number) - z._fr[0]) < 1e-9 && Math.abs((z.r1 as number) - z._fr[1]) < 1e-9))) { z.r0 = fitR[0]; z.r1 = fitR[1]; z._fr = [z.r0, z.r1] }
    const X = (i: number) => P.L + ((i - z.x0) / (z.x1 - z.x0)) * (P.R - P.L), Y = (v: number) => (o.invert ? P.T + ((v - z.y0) / (z.y1 - z.y0)) * (P.B - P.T) : P.T + (1 - (v - z.y0) / (z.y1 - z.y0)) * (P.B - P.T));
    const yt = winTicks(z.y0, z.y1, 4);
    let s = '';
    yt.out.filter(t => t >= z.y0 - 1e-9 && t <= z.y1 + 1e-9 && (!o.invert || (t >= 1 && Number.isInteger(t)))).forEach(t => (s += `<line x1="${P.L}" x2="${P.R}" y1="${Y(t)}" y2="${Y(t)}" stroke="${!o.invert && !o.noZero && Math.abs(t) < 1e-9 ? 'var(--chart-base)' : 'var(--chart-grid)'}"/><text x="${P.L - 6}" y="${Y(t) + 3.5}" text-anchor="end" class="ax" data-ax="y">${esc(o.invert ? '#' + t : o.fmt(t))}</text>`));
    const picks = (P.R - P.L < 260 ? [0, 0.5, 1] : P.R - P.L < 520 ? [0, 1 / 3, 2 / 3, 1] : [0, 0.25, 0.5, 0.75, 1]).map(f => Math.round(a + f * (b - a))).filter((v, k, arr) => arr.indexOf(v) === k);
    M.axisDates(o.dates, picks).forEach((t, k) => (s += `<text x="${X(picks[k])}" y="${H - 6}" text-anchor="${k === 0 ? 'start' : k === picks.length - 1 ? 'end' : 'middle'}" class="ax" data-ax="x">${esc(t)}</text>`));
    const cid = `xvc${Math.random().toString(36).slice(2, 8)}`;
    s += `<defs><clipPath id="${cid}"><rect x="${P.L}" y="${P.T}" width="${P.R - P.L}" height="${P.B - P.T}"/></clipPath></defs><g clip-path="url(#${cid})">`;
    const i0 = Math.max(lo, a - 1), i1 = Math.min(hi, b + 1);
    const path = (f: (i: number) => N) => { let d = '', pen = false; for (let i = i0; i <= i1; i++) { const v = f(i); if (v == null) { pen = false; continue } d += (pen ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); pen = true } return d };
    for (const k of ORDER) for (const l of ser.filter(q => q.kind === k)) {
      const on = lgOn(x, l.lg);
      s += `<path d="${path(i => val(l, i, base))}" fill="none" ${STY[k]}${l.color ? ` stroke="${l.color}"` : ''}${x.hl ? (on ? ' style="stroke-width:3px"' : ' stroke-opacity=".14"') : ''}/>`;
    }
    if (o.right && fin(z.r0)) {
      const R0 = z.r0 as number, R1 = z.r1 as number, YR = (v: number) => P.T + (1 - (v - R0) / (R1 - R0)) * (P.B - P.T), on = lgOn(x, 'right');
      let d = '', pen = false; for (let i = i0; i <= i1; i++) { const v = o.right.a[i]; if (!fin(v)) { pen = false; continue } d += (pen ? 'L' : 'M') + X(i).toFixed(1) + ' ' + YR(v).toFixed(1); pen = true }
      s += `<path d="${d}" fill="none" stroke="var(--text-3)" stroke-width="${x.hl && on ? 2.6 : 1.3}" stroke-dasharray="4 3"${x.hl && !on ? ' stroke-opacity=".14"' : ''}/>`;
    }
    s += '</g>';
    if (o.right && fin(z.r0)) {
      const R0 = z.r0 as number, R1 = z.r1 as number, YR = (v: number) => P.T + (1 - (v - R0) / (R1 - R0)) * (P.B - P.T), rt = winTicks(R0, R1, 4);
      rt.out.filter(t => t >= R0 && t <= R1).forEach(t => (s += `<text x="${P.R + 6}" y="${YR(t) + 3.5}" class="ax" data-ax="r">${esc(o.right!.fmt(t))}</text>`));
      s += `<text x="${P.R + 6}" y="${P.T - 1}" class="ax xv-axt">${esc(o.right.n)}</text>`;
    } else {
      const lab = ser.filter(l => l.kind !== 'other' && l.kind !== 'thin' || l.tag).map(l => { let v: N = null; for (let i = b; i >= a; i--) { v = val(l, i, base); if (v != null) break } return { l, y: v == null ? NaN : Y(v) } }).filter(q => isFinite(q.y) && q.y >= P.T - 1 && q.y <= P.B + 1).sort((p, q) => p.y - q.y);
      for (let i = 1; i < lab.length; i++) lab[i].y = Math.max(lab[i].y, lab[i - 1].y + 12);
      lab.forEach(({ l, y }) => (s += `<text x="${P.R + 6}" y="${y + 3.5}" class="dl" style="fill:${l.kind === 'sel' || l.kind === 'hi' ? 'var(--text)' : l.color || 'var(--text-3)'};font-weight:${l.kind === 'sel' || l.kind === 'hi' ? 700 : 600}${x.hl && !lgOn(x, l.lg) ? ';opacity:.3' : ''}">${esc((l.label || l.n).slice(0, 14))}</text>`));
    }
    s += `<circle class="hd" r="4" stroke="var(--surface)" stroke-width="1.5" display="none"/>`;
    box.querySelector(':scope > svg')?.remove();
    box.insertAdjacentHTML('afterbegin', `<svg width="${Wd}" height="${H}" aria-hidden="true">${s}</svg>`);
    ax = axHover(box.querySelector(':scope > svg') as SVGSVGElement, [P.L, P.R]);
    return { X, Y, base, a, b };
  };
  let g = draw();
  let viewT = 0;
  const tellView = () => { clearTimeout(viewT); viewT = window.setTimeout(() => o.view?.(Math.max(lo, Math.round(z.x0)), Math.min(hi, Math.round(z.x1))), 140) };
  const hover = (mx: number, my: number) => {
    const i = Math.max(g.a, Math.min(g.b, Math.round(z.x0 + ((mx - P.L) / (P.R - P.L)) * (z.x1 - z.x0)))); hovI = i;
    let best: XSeries | null = null, bd = 14;
    for (const l of ser) { const v = val(l, i, g.base); if (v == null) continue; const d = Math.abs(g.Y(v) - my); if (d < bd) { bd = d; best = l } }
    near = best;
    const yv = o.invert ? z.y0 + ((my - P.T) / (P.B - P.T)) * (z.y1 - z.y0) : z.y0 + ((P.B - my) / (P.B - P.T)) * (z.y1 - z.y0);
    ax?.show({ lines: [[mx, P.T, mx, P.B], [P.L, my, P.R, my]], chips: [{ ax: 'yl', x: P.L - 6, y: my + 3.5, a: 'end', t: o.invert ? '#' + Math.round(yv) : o.fmt(yv) }, { ax: 'x', x: g.X(i), y: H - 6, a: 'middle', t: M.tagDate(o.dates[i]) }] });
    const list = ser.filter(l => l.kind !== 'other' && l.kind !== 'thin' || l === near).map(l => ({ l, v: val(l, i, g.base) })).filter(q => q.v != null).sort((p, q) => (o.invert ? (p.v as number) - (q.v as number) : (q.v as number) - (p.v as number)));
    const rv = o.right ? o.right.a[i] : null;
    const html = `<b>${esc(o.tipHead ? o.tipHead(i) : M.dateLabel(o.dates[i], true, true))}</b>` + (fin(rv) ? `<br>${esc(o.right!.n)} ${esc(o.right!.fmt(rv))}` : '') + list.map(q => `<br><span class="ctsw" style="background:${q.l.kind === 'sel' || q.l.kind === 'hi' ? 'var(--text)' : q.l.color || 'var(--text-3)'}"></span>${esc(q.l.label || q.l.n)} <b class="${o.invert ? '' : M.cls(q.v)}">${esc(o.invert ? '#' + Math.round(q.v as number) : o.fmt(q.v as number))}</b>`).join('') + (near && o.click ? `<br><span class="mut">${esc(W.xv.clickLine)}</span>` : '');
    const svg = box.querySelector(':scope > svg') as SVGSVGElement, sr = svg.getBoundingClientRect();
    tipShow(html, { clientX: sr.left + mx, clientY: sr.top + my }, { left: sr.left + P.L, top: sr.top + P.T, right: sr.left + P.R, bottom: sr.top + P.B });
    return near && o.click ? 'pointer' : undefined;
  };
  dateZoom(box, {
    view: () => ({ z, F }), svg: () => box.querySelector(':scope > svg') as SVGSVGElement | null, plot: () => P as Plot,
    min: { x: Math.min(4, hi - lo) }, reset: W.zoom.reset,
    paint: () => { g = draw(); if (hovI >= 0) ax?.hide() }, hover, leave: () => { near = null; hovI = -1; tipHide(); ax?.hide() },
    commit: tellView,
  });
  box.onclick = e => { if ((box as any).__noClick) return; if (near && o.click) o.click(near, e) };
  box.addEventListener('glideend', tellView);
  return { z, F };
}

/* ===================== a scatter (scatterZoom): labels that never overlap, the selection as opsi 2 or the card's own ===================== */
export interface XPoint { n: string; x: number; y: number; r: number; fill: string; op?: number; stroke?: string; sw?: number; label?: string; lc?: string; strong?: boolean; tail?: [number, number][]; tailOp?: number; tailC?: string; lg?: string; tip?: string; data?: any }
export interface XScatOpts {
  id: string; key: string; points(): XPoint[];
  cx?: number; cy?: number; quads?: [string, string, string, string]; xt: string; yt: string;
  fx(v: number): string; fy(v: number): string;
  /** the selected point (opsi 2), or none (the card's own selection drawn by the points) */
  sel?(): XPoint | null;
  click?(p: XPoint, e: MouseEvent): void;
  /** the window after a gesture, or null at the full view (a table lists only the points in view) */
  view?(z: Win | null): void;
}
export function scatterChart(x: XV, box: HTMLElement, o: XScatOpts) {
  const Wd = box.clientWidth, H = box.clientHeight;
  if (!Wd || !H) return;
  const pts0 = o.points();
  const xs = pts0.flatMap(p => [p.x, ...(p.tail || []).map(t => t[0])]).concat(o.cx ?? []), ys = pts0.flatMap(p => [p.y, ...(p.tail || []).map(t => t[1])]).concat(o.cy ?? []);
  if (!xs.length) { box.querySelector(':scope > svg')?.remove(); return }
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const px = (x1 - x0) * 0.08 || 0.5;
  // a chart with quadrant names keeps a band of QB px free of dots at its top and bottom for them (the full view)
  const QB = o.quads ? 20 : 0, ph = Math.max(80, H - 44 - 12), py = ((y1 - y0) || 1) * (0.08 + QB / Math.max(40, ph - 2 * QB));
  const F: Win = { x0: x0 - px, x1: x1 + px, y0: y0 - py, y1: y1 + py };
  const z = scatterView(o.id, `${o.key}|${F.x0.toFixed(4)}|${F.x1.toFixed(4)}|${F.y0.toFixed(4)}|${F.y1.toFixed(4)}`, F);
  const P = { L: 70, T: 12, R: Wd - 16, B: H - 44 };
  let ax: AxLayer | null = null, dots: { p: XPoint; x: number; y: number }[] = [], hov: XPoint | null = null;
  const draw = () => {
    const pts = o.points(), sel = o.sel?.() || null;
    const X = (v: number) => P.L + ((v - z.x0) / (z.x1 - z.x0)) * (P.R - P.L), Y = (v: number) => P.T + (1 - (v - z.y0) / (z.y1 - z.y0)) * (P.B - P.T);
    const cx = o.cx ?? 0, cy = o.cy ?? 0, cid = `xvs${Math.random().toString(36).slice(2, 8)}`;
    let s = `<defs><clipPath id="${cid}"><rect x="${P.L}" y="${P.T}" width="${P.R - P.L}" height="${P.B - P.T}"/></clipPath></defs>`;
    if (o.quads) { const qx = Math.max(P.L, Math.min(P.R, X(cx))), qy = Math.max(P.T, Math.min(P.B, Y(cy)));
      s += `<g class="xv-qbg"><rect x="${qx}" y="${P.T}" width="${P.R - qx}" height="${qy - P.T}" class="q1"/><rect x="${qx}" y="${qy}" width="${P.R - qx}" height="${P.B - qy}" class="q2"/><rect x="${P.L}" y="${qy}" width="${qx - P.L}" height="${P.B - qy}" class="q3"/><rect x="${P.L}" y="${P.T}" width="${qx - P.L}" height="${qy - P.T}" class="q4"/></g>` }
    const xt = winTicks(z.x0, z.x1, Math.max(3, Math.round((P.R - P.L) / 90))), yt = winTicks(z.y0, z.y1, 4);
    xt.out.filter(t => t >= z.x0 && t <= z.x1).forEach(t => (s += `<line x1="${X(t)}" x2="${X(t)}" y1="${P.T}" y2="${P.B}" stroke="var(--chart-grid)"/><text x="${X(t)}" y="${P.B + 16}" text-anchor="middle" class="ax" data-ax="x">${esc(o.fx(t))}</text>`));
    yt.out.filter(t => t >= z.y0 && t <= z.y1).forEach(t => (s += `<line x1="${P.L}" x2="${P.R}" y1="${Y(t)}" y2="${Y(t)}" stroke="var(--chart-grid)"/><text x="${P.L - 6}" y="${Y(t) + 3.5}" text-anchor="end" class="ax" data-ax="y">${esc(o.fy(t))}</text>`));
    if (X(cx) >= P.L && X(cx) <= P.R) s += `<line x1="${X(cx)}" x2="${X(cx)}" y1="${P.T}" y2="${P.B}" stroke="var(--chart-base)"/>`;
    if (Y(cy) >= P.T && Y(cy) <= P.B) s += `<line x1="${P.L}" x2="${P.R}" y1="${Y(cy)}" y2="${Y(cy)}" stroke="var(--chart-base)"/>`;
    s += `<text x="${(P.L + P.R) / 2}" y="${H - 10}" text-anchor="middle" class="xv-axt">${esc(o.xt)}</text><text transform="translate(14 ${(P.T + P.B) / 2}) rotate(-90)" text-anchor="middle" class="xv-axt">${esc(o.yt)}</text>`;
    const qbox: { x0: number; y0: number; x1: number; y1: number }[] = [];
    if (o.quads) { const qw = (t: string) => t.length * 7.6 + 4;
      s += `<text x="${P.R - 6}" y="${P.T + 14}" text-anchor="end" class="xv-ql q1">${esc(o.quads[0])}</text><text x="${P.R - 6}" y="${P.B - 8}" text-anchor="end" class="xv-ql q2">${esc(o.quads[1])}</text><text x="${P.L + 6}" y="${P.B - 8}" class="xv-ql q3">${esc(o.quads[2])}</text><text x="${P.L + 6}" y="${P.T + 14}" class="xv-ql q4">${esc(o.quads[3])}</text>`;
      qbox.push({ x0: P.R - 6 - qw(o.quads[0]), y0: P.T + 2, x1: P.R, y1: P.T + 18 }, { x0: P.R - 6 - qw(o.quads[1]), y0: P.B - 20, x1: P.R, y1: P.B }, { x0: P.L, y0: P.B - 20, x1: P.L + 6 + qw(o.quads[2]), y1: P.B }, { x0: P.L, y0: P.T + 2, x1: P.L + 6 + qw(o.quads[3]), y1: P.T + 18 }) }
    s += `<g clip-path="url(#${cid})">`;
    const hit = (p: XPoint) => lgOn(x, p.lg);
    for (const p of pts.filter(q => q.tail)) { const op = (p.tailOp ?? 0.5) * (x.hl ? (hit(p) ? 1.6 : 0.2) : 1); let d = ''; p.tail!.forEach((t, i) => (d += (i ? 'L' : 'M') + X(t[0]).toFixed(1) + ' ' + Y(t[1]).toFixed(1))); d += 'L' + X(p.x).toFixed(1) + ' ' + Y(p.y).toFixed(1);
      s += `<path d="${d}" fill="none" stroke="${p.tailC || p.fill}" stroke-width="${p.strong ? 2 : 1.1}" stroke-opacity="${Math.min(1, op)}"/>` + p.tail!.map(t => `<circle cx="${X(t[0])}" cy="${Y(t[1])}" r="${p.strong ? 2.4 : 1.6}" fill="${p.tailC || p.fill}" fill-opacity="${Math.min(1, op)}"/>`).join('') }
    dots = []; const labs: M.LabelIn[] = [], labP: XPoint[] = [];
    for (const p of pts) {
      if (sel && p.n === sel.n) continue;                 // the selection is drawn once, in ink at its own size (opsi 2)
      const cxp = X(p.x), cyp = Y(p.y), op = (p.op ?? 1) * (x.hl ? (hit(p) ? 1.4 : 0.18) : 1);
      s += `<circle cx="${cxp.toFixed(1)}" cy="${cyp.toFixed(1)}" r="${p.r}" fill="${p.fill}" fill-opacity="${Math.min(1, op)}" stroke="${p === hov ? 'var(--text-2)' : p.stroke || 'var(--surface)'}" stroke-width="${p === hov ? 1.6 : p.sw ?? 1.2}"${p.tip ? ` data-tip="${esc(p.tip)}"` : ''}/>`;
      dots.push({ p, x: cxp, y: cyp });
      if (p.label && (!x.hl || hit(p))) { labs.push({ x: cxp, y: cyp, r: p.r, text: p.label, strong: !!p.strong, w: p.label.length * (p.strong ? 6.6 : 6.1) + 2 }); labP.push(p) }
    }
    if (sel) { const sx = X(sel.x), sy = Y(sel.y), r = Math.max(5.5, sel.r);
      if (sx >= P.L - 1 && sx <= P.R + 1 && sy >= P.T - 1 && sy <= P.B + 1) { s += `<g class="selo"><circle cx="${sx}" cy="${sy}" r="${r}" fill="var(--text)" stroke="var(--surface)" stroke-width="1.5"/></g>`; labs.push({ x: sx, y: sy, r, text: sel.label || sel.n, strong: true, w: (sel.label || sel.n).length * 6.6 + 2 }); labP.push({ ...sel, lc: 'var(--text)', strong: true }); dots.push({ p: sel, x: sx, y: sy }) } }
    M.placeLabels(labs, { x0: P.L + 2, y0: P.T + 2, x1: P.R - 2, y1: P.B - 2 }, qbox).forEach(l => (s += `<text x="${l.x.toFixed(1)}" y="${l.y.toFixed(1)}" class="ax xv-lbl" style="fill:${labP[l.i].lc || 'var(--text-2)'};font-weight:${labP[l.i].strong ? 700 : 500}">${esc(labs[l.i].text)}</text>`));
    s += '</g>';
    box.querySelector(':scope > svg')?.remove();
    box.insertAdjacentHTML('afterbegin', `<svg width="${Wd}" height="${H}" aria-hidden="true">${s}</svg>`);
    const sv = box.querySelector(':scope > svg') as SVGSVGElement;
    ax = axHover(sv, [P.L, P.R]);
    showSel();
  };
  const showSel = () => { const sel = o.sel?.(); ax?.hide(); if (!sel) return; const X = P.L + ((sel.x - z.x0) / (z.x1 - z.x0)) * (P.R - P.L), Y = P.T + (1 - (sel.y - z.y0) / (z.y1 - z.y0)) * (P.B - P.T);
    if (!(X >= P.L - 0.5 && X <= P.R + 0.5 && Y >= P.T - 0.5 && Y <= P.B + 0.5)) return; const r = Math.max(5.5, sel.r) + 1;
    ax?.show({ lines: [[P.L, Y, X - r, Y], [X, Y + r, X, P.B]], chips: [{ ax: 'yl', x: P.L - 6, y: Y + 3.5, a: 'end', t: o.fy(sel.y) }, { ax: 'x', x: X, y: P.B + 16, a: 'middle', t: o.fx(sel.x) }] }) };
  draw();
  let vt = 0;
  const tell = () => { clearTimeout(vt); vt = window.setTimeout(() => { const full = z.x0 <= F.x0 + 1e-9 && z.x1 >= F.x1 - 1e-9 && z.y0 <= F.y0 + 1e-9 && z.y1 >= F.y1 - 1e-9; o.view?.(full ? null : { ...z }) }, 140) };
  scatterZoom(box, { z, F, plot: () => P as Plot, svg: () => box.querySelector(':scope > svg') as SVGSVGElement | null, paint: () => { draw(); tell() }, reset: W.zoom.reset,
    hover: (mx, my) => {
      let best: { p: XPoint; x: number; y: number } | null = null, bd = 196;
      for (const d of dots) { const q = (d.x - mx) ** 2 + (d.y - my) ** 2; if (q < Math.max(bd, (d.p.r + 3) ** 2)) { bd = q; best = d } }
      hov = best ? best.p : null;
      const gx = best ? best.x : mx, gy = best ? best.y : my, vx = best ? best.p.x : z.x0 + ((mx - P.L) / (P.R - P.L)) * (z.x1 - z.x0), vy = best ? best.p.y : z.y0 + ((P.B - my) / (P.B - P.T)) * (z.y1 - z.y0), r = best ? best.p.r + 2 : 0;
      ax?.show({ lines: [[gx, best ? gy + r : P.T, gx, P.B], [P.L, gy, best ? gx - r : P.R, gy]], chips: [{ ax: 'yl', x: P.L - 6, y: gy + 3.5, a: 'end', t: o.fy(vy) }, { ax: 'x', x: gx, y: P.B + 16, a: 'middle', t: o.fx(vx) }] });
      const svg = box.querySelector(':scope > svg') as SVGSVGElement, sr = svg.getBoundingClientRect();
      if (best && best.p.tip) tipShow(best.p.tip, { clientX: sr.left + gx, clientY: sr.top + gy }, { left: sr.left + P.L, top: sr.top + P.T, right: sr.left + P.R, bottom: sr.top + P.B }); else tipHide();
      return !!best;
    },
    leave: () => { hov = null; tipHide(); showSel() } });
  box.onclick = e => { if ((box as any).__noClick) return; if (hov && o.click) o.click(hov, e) };
}

/* ===================== the market map (a treemap the shared scatter gestures zoom) ===================== */
export interface XTile { n: string; x: number; y: number; w: number; h: number; bg: string; fg: string; label: string; sub: string; tip: string; dim?: boolean; sel?: boolean; group: string; data?: any }
export interface XGroup { n: string; x: number; y: number; w: number; h: number; top: number; on?: boolean; dim?: boolean }
export function treemap(x: XV, box: HTMLElement, o: { id: string; key: string; ar: number; tiles(): XTile[]; groups(): XGroup[]; click?(t: XTile | null, g: XGroup | null, e: MouseEvent): void; view?(z: Win | null): void; target?: Win | null }) {
  const Wd = box.clientWidth, H = box.clientHeight; if (!Wd || !H) return null;
  const F: Win = { x0: 0, x1: o.ar, y0: 0, y1: 1 };
  const z = scatterView(o.id, o.key, F);
  const P = { L: 0, T: 0, R: Wd, B: H };
  let near: XTile | null = null, nearG: XGroup | null = null;
  // layout y runs down; the window's y runs up (the shared gestures' sense): a tile at y..y+h sits at 1-y-h..1-y
  const X = (v: number) => ((v - z.x0) / (z.x1 - z.x0)) * Wd, Y = (v: number) => (1 - ((1 - v) - z.y0) / (z.y1 - z.y0)) * H;
  let hovXY: [number, number] | null = null;
  const draw = () => {
    let s = '';
    for (const t of o.tiles()) { const x0 = X(t.x), y0 = Y(t.y), w = X(t.x + t.w) - x0, h = Y(t.y + t.h) - y0; if (x0 > Wd || y0 > H || x0 + w < 0 || y0 + h < 0) continue;
      s += `<g opacity="${t.dim ? 0.28 : 1}"${t.sel ? ' class="tsel"' : ''}><rect x="${x0 + 1}" y="${y0 + 1}" width="${Math.max(0, w - 2)}" height="${Math.max(0, h - 2)}" rx="3" fill="${t.bg}"/>`;
      if (w > 34 && h > 22) s += `<text x="${x0 + w / 2}" y="${y0 + h / 2 - (h > 36 ? 2 : -4)}" text-anchor="middle" style="fill:${t.fg};font-size:${Math.min(16, Math.max(10, w / 6))}px;font-weight:600">${esc(t.label)}</text>` + (h > 36 ? `<text x="${x0 + w / 2}" y="${y0 + h / 2 + 13}" text-anchor="middle" style="fill:${t.fg};font-size:10.5px">${esc(t.sub)}</text>` : '');
      s += '</g>' }
    for (const g of o.groups()) { const x0 = X(g.x), y0 = Y(g.y), w = X(g.x + g.w) - x0, h = Y(g.y + g.h) - y0, th = Y(g.y + g.top) - y0;
      s += `<rect x="${x0 + 0.5}" y="${y0 + 0.5}" width="${Math.max(0, w - 1)}" height="${Math.max(0, h - 1)}" fill="none" stroke="var(--surface)" stroke-width="3"/>`;
      // the group's name on as many lines as its band holds (the layout sizes the band for them: MX2-9), never past its edge
      if (th > 10 && w > 30) { const ls = wrapText(g.n, w - 12, Math.max(1, Math.floor((th - 3) / 13)));
        s += `<text class="xv-gl${g.on ? ' on' : ''}" opacity="${g.dim ? 0.4 : 1}" data-gw="${(w - 12).toFixed(1)}" data-gh="${h.toFixed(1)}">${ls.map((l, i) => `<tspan x="${x0 + 6}" y="${y0 + 12 + 13 * i}">${esc(l)}</tspan>`).join('')}</text>` } }
    box.querySelector(':scope > svg')?.remove();
    box.insertAdjacentHTML('afterbegin', `<svg width="${Wd}" height="${H}" aria-hidden="true">${s}</svg>`);
  };
  draw();
  let vt = 0;
  const tell = () => { clearTimeout(vt); vt = window.setTimeout(() => { const full = z.x0 <= 1e-9 && z.x1 >= o.ar - 1e-9 && z.y0 <= 1e-9 && z.y1 >= 1 - 1e-9; o.view?.(full ? null : { ...z }) }, 140) };
  scatterZoom(box, { z, F, plot: () => P as Plot, svg: () => box.querySelector(':scope > svg') as SVGSVGElement | null, paint: () => { draw(); tell() }, reset: W.zoom.reset,
    hover: (mx, my) => {
      hovXY = [mx, my]; near = null; nearG = null;
      for (const t of o.tiles()) { const x0 = X(t.x), y0 = Y(t.y), x1 = X(t.x + t.w), y1 = Y(t.y + t.h); if (mx >= x0 && mx < x1 && my >= y0 && my < y1) near = t }
      for (const g of o.groups()) { const x0 = X(g.x), y0 = Y(g.y), x1 = X(g.x + g.w), th = Y(g.y + g.top); if (mx >= x0 && mx < x1 && my >= y0 && my < th) nearG = g }
      const svg = box.querySelector(':scope > svg') as SVGSVGElement, sr = svg.getBoundingClientRect();
      if (near && !nearG) tipShow(near.tip, { clientX: sr.left + mx, clientY: sr.top + my }); else if (nearG) tipShow(`<b>${esc(nearG.n)}</b><br>${esc(W.xv.zoomIndustry)}`, { clientX: sr.left + mx, clientY: sr.top + my }); else tipHide();
      return !!(near || nearG);
    },
    leave: () => { near = null; nearG = null; hovXY = null; tipHide() } });
  box.onclick = e => { if ((box as any).__noClick) return; o.click?.(near, nearG, e) };
  return {
    z, F,
    /** glides to the box of the layout (x, y down), as a box zoom does */
    goTo(t: Win | null) { const w = t ? { x0: t.x0, x1: t.x1, y0: 1 - t.y1, y1: 1 - t.y0 } : F; Object.assign(z, w); draw(); tell(); (box as any).__zoomSync?.() },
  };
}

/* ===================== helpers the windows share ===================== */
/** the sectors a window compares: the chosen one, then the ones added with Ctrl+click (at most four, the oldest goes) */
export function addTo(st: { sel: string; extra: string[] }, n: string) {
  if (n === st.sel) return; const i = st.extra.indexOf(n);
  if (i >= 0) st.extra.splice(i, 1); else { if (st.extra.length >= 4) st.extra.shift(); st.extra.push(n) }
}
export function choose(st: { sel: string; extra: string[] }, n: string) { if (n === st.sel) return false; st.extra = st.extra.filter(q => q !== n); st.sel = n; return true }
export const colOf = (st: { sel: string; extra: string[] }, n: string) => (n === st.sel ? 'var(--text)' : st.extra.includes(n) ? XC[st.extra.indexOf(n)] : null);
/** a segmented control of the rail (data-rail, its value in data-v) */
export const seg = (key: string, label: string, opts: ([string, string] | [string, string, string])[], on: string) =>
  `<span class="g"><span class="plab">${esc(label)}</span><div class="seg sm" role="group" aria-label="${esc(label)}" data-rail="${esc(key)}">${opts.map(([v, t, tip]) => `<button type="button" data-v="${esc(v)}"${tip ? ` title="${esc(tip)}"` : ''}${v === on ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"'}>${esc(t)}</button>`).join('')}</div></span>`;
/** SW7 A (the user 2026-12-13: "A - jalankan"): a card on a Custom range opens its window on that range, as a "Custom" choice
    of the window's rail, chosen; `cr` the range as the card resolves it (null: the card is on a preset, no such choice) */
export interface XCustom { b: number; e: number; label: string }
export const customOpt = (cr: XCustom | null): [string, string, string][] => (cr ? [['C', W.range.custom, cr.label]] : []);
export function railWire(x: XV, set: (k: string, v: string) => void) {
  x.el.rail.onclick = e => { const b = (e.target as Element).closest('[data-rail] button') as HTMLElement | null; if (!b) return; const k = (b.parentElement as HTMLElement).dataset.rail as string;
    $$('button', b.parentElement as HTMLElement).forEach(q => { q.classList.toggle('on', q === b); q.setAttribute('aria-pressed', String(q === b)) }); set(k, b.dataset.v as string) };
}
/** a stock file's state as a line under a table that waits for it */
export function stocksNote(st: StocksState): string | null {
  return st.state === 'loading' ? W.rsL.loading : st.state === 'missing' ? W.xv.noStocks : st.state === 'error' ? W.rsL.failed : null;
}
export const fileOf = (st: StocksState): StocksFile | null => (st.state === 'ready' ? st.file : null);
/** the stocks of the day of a sector (the page's date), by ticker */
export const dayRows = (D: M.Data, sector: string) => new Map(D.members(sector).map(r => [r.t, r]));
export const nameOf = (D: M.Data, t: string) => D.rows.find(r => r.t === t)?.n || t;
/** every stock's closes of a sector file on the series dates, once per file (the windows read them on every drawing) */
const CLOSES = new WeakMap<StocksFile, { dates: string[]; m: Map<string, N[]> }>();
export function closesAll(f: StocksFile, dates: string[]): Map<string, N[]> {
  const got = CLOSES.get(f); if (got && got.dates === dates) return got.m;
  const ix = new Map(f.dates.map((d, i) => [d, i])), at = dates.map(d => ix.get(d)), m = new Map<string, N[]>();
  f.ticker.forEach((t, k) => { const row = f.close[k] || []; m.set(t, at.map(i => (i == null ? null : row[i] ?? null))) });
  CLOSES.set(f, { dates, m }); return m;
}

/** the chosen sectors' stocks: each one's closes, with the file's state for the note under the table */
export function stocksOf(x: XV, names: string[]) {
  const out: { t: string; n: string; sec: string; ind: string; c: N[]; w: N }[] = [], notes: string[] = [], files: Record<string, StocksFile> = {};
  for (const sec of names) {
    const s = x.stocks(sec), f = fileOf(s), note = stocksNote(s); if (note) notes.push(note); if (!f) continue;
    files[sec] = f; const cm = closesAll(f, x.D.dates), dr = dayRows(x.D, sec);
    f.ticker.forEach(t => out.push({ t, n: nameOf(x.D, t), sec, ind: dr.get(t)?.ind || '—', c: cm.get(t) || [], w: dr.get(t)?.w ?? null }));
  }
  return { list: out, note: notes[0] || null, files };
}
