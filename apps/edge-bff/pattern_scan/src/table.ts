/* EXEC-CHART-PATTERNS F3: the Patterns table (mockup v8; UI_TABLES_LAYOUT.md T1 equal gaps with text columns on the left,
   shared/table-fit.ts evenGaps; T2 whole rows; T5 the selected row; T9 sortable heads, several keys by default,
   shared/table-sort.ts; T11 one Tab stop, shared/table-rove.ts). PAGE_PERFORMANCE rule 4: over 160 rows only the rows in view
   (and a margin) are drawn, the column widths and the scroll height kept; rule 3: a selection changes two rows' classes, a
   scroll draws the window's rows, a sort the body (the widths stay: they follow the set of rows, not its order).
   Since 2026-12-26 (EXEC CP238, CP239) the list stands beside the chart: it fills its card (`fill`), shows the columns its width
   holds (setCols, model.ts listCols) and drops the company's name under the ticker before it cuts a pattern's; the same table with
   every column opens in a window ("All columns").
   PS-R6 (the user 2026-12-18): a click on a row or Enter on it chooses it (the page brings the chart into view); the arrow
   keys move between the rows inside the list's own box and never move the page. PS-R11: no default-order sentence under
   the title; the line "Ranked by … · Clear sort" shows while the person has sorted (T9). */
import { evenGaps, median, roomsOf, setGaps, type Col } from '../../shared/table-fit.ts';
import { stepOf } from '../../shared/table-rove.ts';
import { orderRows, sortClick, sortMark, sortNote, type SortKey } from '../../shared/table-sort.ts';
import { cmpKey, COL, colName, COLS as EVERY, type Col as Column, defaultCmp, endOf, esc, fPct, fPrice, fRp, fTimes, lowerTfNote, patOf, pglyph, pname, rowKey, stageTag, stocksOf, upDown } from './model.ts';
import { logo } from './logos.ts';
import { dragging } from './split.ts';
import type { Row } from './types.ts';

const VIRT = () => ((globalThis as any).__PS_VIRT as number) || 160, MARGIN = 20, ROW = 44, ROW_SHORT = 38, EDGE = 16, PADX = 6;
/* CP77 (the user 2026-12-18: "Diperbaiki sekarang"; KNOWN SLOP KS-01, UI_TABLES_LAYOUT T1): every head on one line with the
   room of the widest sort mark (" ▼3", T9); on a laptop the columns fit the box without a sideways scroll: where they do not,
   the name line under the ticker gives way first (to NAME_MID), then the cells' padding (to PAD_MIN), then the name line
   again (to NAME_MIN), then the pattern's name (to PAT_MIN), each cut with "…" and whole in its cell's title; then the same
   steps at the table's dense size (12 px, the design system's dense table cell); narrower than that (a phone) the columns
   keep their own widths and the table scrolls sideways inside its box (T1) */
const NAME_MAX = 180, NAME_MID = 120, NAME_MIN = 72, PAD_MIN = 4, PAT_MIN = 160;
const tags = (r: Row) => (r.textbook ? '<span class="tag tb" title="Meets the strict published standard of this pattern">Textbook</span>' : '')
  + (r.lower_tf ? `<span class="tag ltf" title="${lowerTfNote(r, true)}">Lower TF</span>` : '');
export function cell(r: Row, k: string): string {
  switch (k) {
    case 'tk': { const sub = [r.name, r.sector].filter(Boolean).join(' · '); return `<td class="l" title="${esc([r.ticker, r.name, r.sector].filter(Boolean).join(' · '))}"><div class="tkc">${logo(r.ticker, 24)}<div><b>${esc(r.ticker)}</b><small>${esc(sub)}</small></div></div></td>` }
    case 'tf': return `<td class="l">${esc(r.tf)}</td>`;
    case 'pat': { const tg = tags(r); return `<td class="l${tg ? ' two' : ''}" title="${esc(pname(r))}">${pglyph(patOf(r.type, r.dir))}${esc(pname(r))}${tg ? `<small class="tgl">${tg}</small>` : ''}</td>` }
    case 'stage': return `<td class="l">${stageTag(r)}</td>`;
    case 'c': return `<td>${fPrice(r.close)}</td>`;
    case 'b': return `<td>${fPrice(r.breakout)}</td>`;
    case 'tob': return r.stage === 'forming' || r.stage === 'awaiting' ? `<td>${fPct(r.to_breakout)}</td>` : `<td class="mut">${endOf(r) === 'no_breakout' ? '—' : 'passed'}</td>`;
    case 't': return r.target == null ? '<td class="mut" title="The engine gives no target for this pattern">—</td>' : `<td>${fPrice(r.target)}</td>`;
    case 'tot': return `<td class="${upDown(r.to_target)}">${fPct(r.to_target)}</td>`;
    case 'i': return r.invalidation == null ? '<td class="mut">—</td>' : `<td>${fPrice(r.invalidation)}</td>`;
    // "—" keeps the bar's width (the user 2026-12-17)
    case 'prog': return r.progress == null ? '<td title="No breakout yet"><span class="pb"><span class="pv mut">—</span><i></i></span></td>'
      : `<td><span class="pb"><span class="pv">${Math.round(r.progress * 100)}%</span><i><b style="width:${(Math.max(0, Math.min(1, r.progress)) * 100).toFixed(1)}%"></b></i></span></td>`;
    case 'age': return `<td title="${r.t_confirmed ? 'Bars since the breakout' : 'Bars since first seen'}">${r.age_bars}</td>`;
    case 'val': return `<td>${fRp(r.value20)}</td>`;
    case 'rvol': return `<td>${fTimes(r.rvol)}</td>`;
  }
  return '<td></td>';
}
/** the ink of a cell: its text and its small graphics (a logo, a glyph, a tag, a bar), not its boxes; a text cut with "…"
    is measured as shown, by its box (UI_TABLES_LAYOUT T1), a text the cell cuts by its own content box (CP77) */
const rg = typeof document !== 'undefined' ? document.createRange() : null;
const cut = (e: Element) => (e as HTMLElement).scrollWidth > (e as HTMLElement).clientWidth + 1 && getComputedStyle(e).textOverflow === 'ellipsis';
export function ink(el: Element): number {
  let lo = Infinity, hi = -Infinity;
  const add = (q: DOMRect) => { if (q.width > 0) { lo = Math.min(lo, q.left); hi = Math.max(hi, q.right) } };
  const walk = (n: Node) => {
    for (const c of n.childNodes) {
      if (c.nodeType === 3) { if (c.textContent?.trim()) { rg!.selectNodeContents(c); add(rg!.getBoundingClientRect()) } continue }
      if (c.nodeType !== 1) continue;
      const e = c as Element;
      if (e.matches('svg,.slg,.tag,.pb>i,.qd') || cut(e)) add(e.getBoundingClientRect()); else walk(e);
    }
  };
  walk(el);
  const b = el.getBoundingClientRect(), s = getComputedStyle(el);
  if (s.overflowX !== 'visible') { lo = Math.max(lo, b.left + parseFloat(s.paddingLeft)); hi = Math.min(hi, b.right - parseFloat(s.paddingRight)) }
  return hi > lo ? (hi - lo) * grown : 0;
}
/** the natural width of an element's text (a Range: whole, even where its box cuts it) */
const textW = (e: Element | null) => { if (!e || !rg) return 0; rg.selectNodeContents(e); return rg.getBoundingClientRect().width * grown };
/** EDGE's window opens at 99 % of its size for 0.14 s (shared/expand-window.css) and a box in it measures that much too narrow ("15m" read "1…", ERRORS
    M1423): what a drawn width is multiplied by to be the laid out one, taken when a table is measured */
let grown = 1;
const scaleOf = (e: HTMLElement) => { const w = e.getBoundingClientRect().width; return w > 0 && e.offsetWidth > 0 ? e.offsetWidth / w : 1 };

/** seen: the rows drawn now (those in view and MARGIN on each side), whenever they change (CP241: their candles are read before a click) */
export interface TableHooks { select(r: Row, how: 'click' | 'enter' | 'key'): void; sortChanged(): void; seen?(rows: Row[]): void }
/** cols: the columns shown (every one by default); fill: the list is as tall as its card or window leaves it; brief: it stands beside the
    chart (the short line of keys under it, the name line dropped before a pattern's name is cut) */
export interface TableOpts { cols?: Column[]; fill?: boolean; brief?: boolean }
/** the room before a sort mark (.evg th .ar): the measured table does not carry that class yet, and its last column's mark passed the edge by 1 px */
const MARK_GAP = 2;
const KEYS_LINE = '<span><span class="ky"><kbd>↑</kbd> <kbd>↓</kbd> browse, the chart follows · </span>Levels are geometry, not a forecast</span>';   // .ky: not on a phone, which has no such keys
export function makeTable(tw: HTMLElement, t: HTMLTableElement, hint: HTMLElement, count: HTMLElement, foot: HTMLElement, hooks: TableHooks, opt: TableOpts = {}) {
  let COLS = opt.cols ?? EVERY, RH = ROW;
  /** CP77: the shorter heads shown (the columns do not fit the box with the whole ones) */
  let short = false;
  let rows: Row[] = [], keys: SortKey[] = [], sel: string | null = null, setSig = '', widths: number[] | null = null, fitted: ReturnType<typeof evenGaps> | null = null, virt = false, i0 = 0, i1 = 0, empty = '';
  const sorted = (all: Row[]) => (keys.length ? orderRows(all, keys, cmpKey, defaultCmp) : all.slice().sort(defaultCmp));
  const head = () => `<thead><tr>${COLS.map(c => { const i = keys.findIndex(x => x.k === c.k), m = sortMark(keys, c.k);
    return `<th class="${c.l ? 'l' : ''}${i >= 0 ? ' on' : ''}" data-k="${c.k}" tabindex="0" aria-sort="${i < 0 ? 'none' : keys[i].dir < 0 ? 'descending' : 'ascending'}" title="${esc(c.s ? `${c.h}: ${c.tip}. Sort by it` : `Sort by ${c.h}`)}">${esc(short && c.s ? c.s : c.h)}<span class="ar" aria-hidden="true">${m.trim()}</span></th>` }).join('')}</tr></thead>`;
  const rowHtml = (r: Row) => { const k = rowKey(r), on = k === sel; return `<tr data-k="${esc(k)}" tabindex="0" class="${on ? 'on' : ''}" aria-selected="${on}">${COLS.map(c => cell(r, c.k)).join('')}</tr>` };
  const spacer = (h: number) => (h > 0 ? `<tr class="vsp" aria-hidden="true"><td colspan="${COLS.length}" style="height:${h}px"></td></tr>` : '');
  const headH = () => (t.tHead as HTMLElement | null)?.getBoundingClientRect().height || 40;
  function range(): [number, number] {
    if (!virt) return [0, rows.length - 1];
    const top = Math.max(0, tw.scrollTop - headH()), a = Math.max(0, Math.floor(top / RH) - MARGIN), b = Math.min(rows.length - 1, Math.ceil((top + tw.clientHeight) / RH) + MARGIN);
    return [a, b];
  }
  function body() {
    [i0, i1] = range();
    const html = spacer(i0 * RH) + rows.slice(i0, i1 + 1).map(rowHtml).join('') + spacer((rows.length - 1 - i1) * RH);
    let tb = t.tBodies[0]; if (!tb) { tb = document.createElement('tbody'); t.appendChild(tb) }
    tb.innerHTML = html; seen();
  }
  const seen = () => { if (rows.length) hooks.seen?.(rows.slice(i0, i1 + 1)) };
  /* a scroll or a key moves the window: the rows that stay keep their nodes and the columns their widths, only the rows that come
     and go are written (ERRORS M1109: the 50 rows and every column were written anew each frame of a scroll, 31 to 42 ms a frame) */
  function slide() {
    const [a, b] = range(), tb = t.tBodies[0];
    if (a === i0 && b === i1) return;
    if (!tb || a > i1 || b < i0) { body(); return }
    tb.querySelectorAll(':scope > tr.vsp').forEach(x => x.remove());
    for (let i = i0; i < a; i++) tb.firstElementChild?.remove();
    for (let i = i1; i > b; i--) tb.lastElementChild?.remove();
    const some = (x: number, y: number) => (y > x ? rows.slice(x, y).map(rowHtml).join('') : '');
    tb.insertAdjacentHTML('afterbegin', spacer(a * RH) + some(a, i0));
    tb.insertAdjacentHTML('beforeend', some(i1 + 1, b + 1) + spacer((rows.length - 1 - b) * RH));
    [i0, i1] = [a, b]; seen();
  }
  /* T1: every column at least as wide as its widest cell and its header on one line with the room of the widest sort mark
     (CP77); the width left over goes into the gaps so that a typical row shows equal gaps. Narrower than the columns: the
     name line and the padding give way in turn, then the table's dense size, then the pattern's name (CP77, above;
     EXEC-REFINE-23DEC D14: the dense size before a cut name) */
  /* The widths follow the whole set of rows, not the rows drawn when they are measured (EXEC-REFINE-23DEC, KS-01): a long list
     draws its window only, and a sort or a scroll brings rows whose cells are wider ("Awaiting" lost its last letter). For each
     column the rows with the widest texts (measured in the table's font, the same text once) are drawn in a body of their own
     while the columns are measured. */
  /* A row's widths are worked out once and kept (its text does not change once read), so a filter, a search or a resize only
     compares numbers: building every cell of 8,240 rows each time held the page 90 to 130 ms (ERRORS M1021, KS-13). A width is the
     sum of its characters' (each measured once); the two widest rows of a column are then drawn and measured as they are. */
  const chars = new Map<string, number>(); let rowW = new WeakMap<Row, Float32Array>(), cx: CanvasRenderingContext2D | null = null;
  const textWidth = (x: string) => { let n = 0; for (const c of x) { let v = chars.get(c); if (v === undefined) { v = cx!.measureText(c).width; chars.set(c, v) } n += v } return n };
  /* only compared within its column: a price by its digits (the figures are tabular), a word that comes back (a pattern's name, a
     stage, a value of the same stock) once */
  const PRICES = new Set(['c', 'b', 't', 'i']), words = new Map<string, number>(), values = new Map<number, number>();
  function widthOf(c: Column, r: Row): number {
    if (c.k === 'tk') return 0;
    if (PRICES.has(c.k)) { const v = c.v(r) as number | null; return v == null ? 0 : v < 0.5 ? 1 : 1 + Math.floor(Math.log10(Math.round(v))) }
    if (c.k === 'val') { const v = r.value20; let n = values.get(v); if (n === undefined) values.set(v, n = textWidth(c.show(r))); return n }
    if (c.k === 'pat') { const p = pname(r); let n = words.get(p); if (n === undefined) words.set(p, n = textWidth(p)); return n }
    return textWidth(c.show(r));
  }
  function widest(): HTMLTableSectionElement | null {
    if (!virt) return null;
    if (!cx) { cx = document.createElement('canvas').getContext('2d'); if (!cx) return null; cx.font = getComputedStyle(t).font }
    const n = COLS.length, wa = new Float32Array(n).fill(-1), wb = new Float32Array(n).fill(-1), a: (Row | null)[] = COLS.map(() => null), b: (Row | null)[] = COLS.map(() => null);
    for (const r of rows) {
      let w = rowW.get(r); if (!w) { w = Float32Array.from(COLS, c => widthOf(c, r)); rowW.set(r, w) }
      for (let k = 0; k < n; k++) { const v = w[k]; if (v > wa[k]) { b[k] = a[k]; wb[k] = wa[k]; a[k] = r; wa[k] = v } else if (v > wb[k]) { b[k] = r; wb[k] = v } }
    }
    const want = new Set<Row>(); COLS.forEach((c, k) => { if (c.k === 'tk') return; if (a[k]) want.add(a[k] as Row); if (b[k]) want.add(b[k] as Row) });
    const tb = document.createElement('tbody'); tb.setAttribute('aria-hidden', 'true'); tb.style.visibility = 'hidden'; tb.innerHTML = [...want].map(rowHtml).join(''); t.appendChild(tb); return tb;
  }
  /** the columns as the table is drawn now (its size, dense or not): each column's cells, and for a set of head labels each
      head on one line in the weight of a sorted head; the widest sort mark (" ▼3" as this browser draws it) stands in the room
      after it (T9) */
  function measure(drawn: HTMLTableRowElement[], far: HTMLTableRowElement[]) {
    grown = scaleOf(tw);
    t.querySelector(':scope > colgroup')?.remove(); t.style.tableLayout = 'auto'; t.style.width = 'auto';
    t.style.setProperty('--nm', NAME_MAX + 'px'); t.style.setProperty('--px', PADX + 'px');
    const ths = [...(t.tHead as HTMLTableSectionElement).rows[0].cells];
    const cx = (fit as any).c || ((fit as any).c = document.createElement('canvas').getContext('2d'));
    const probe = document.createElement('span'); probe.className = 'ar'; probe.style.fontWeight = '600'; probe.textContent = '▼3'; ths[0].appendChild(probe);
    const mark = Math.ceil(probe.getBoundingClientRect().width * grown + Math.max(MARK_GAP, parseFloat(getComputedStyle(probe).marginLeft))); probe.remove();
    const fonts = ths.map(h => { const f = getComputedStyle(h); return `${f.fontStyle} 600 ${f.fontSize} ${f.fontFamily}` });
    const sample = drawn.slice(0, 200), wf = COLS.map((_, i) => Math.max(0, ...far.map(r => ink(r.cells[i])))), ws = COLS.map((_, i) => sample.map(r => ink(r.cells[i])));
    const p90 = (v: number[]) => { const q = [...v].sort((a, b) => a - b); return q[Math.floor(q.length * 0.9)] ?? 0 };
    const med = ws.map(v => median(v)), inks = [...sample.map((_, j) => ws.map(v => v[j])), ...far.map(r => COLS.map((_, i) => ink(r.cells[i])))], cells = ws.map((v, i) => (COLS[i].k === 'tk' ? p90(v) : Math.max(wf[i], ...v)));
    // the two text columns as they give way: the ticker's cell (logo, ticker, the name line at most nm px) and the pattern's
    const iTk = COLS.findIndex(c => c.k === 'tk'), iPat = COLS.findIndex(c => c.k === 'pat');
    const tkRows = sample.map(r => { const c = r.cells[iTk], d = c.querySelector('.tkc > div'), lo = c.querySelector('.tkc')?.getBoundingClientRect().left ?? 0;
      return { lead: d ? (d.getBoundingClientRect().left - lo) * grown : 0, b: textW(c.querySelector('b')), nm: textW(c.querySelector('small')) } });
    // the longest name, not most of them: a pattern's name is one of a short list and is cut only where nothing else gives way (EXEC-REFINE-23DEC D14)
    const patInk = Math.ceil(Math.max(0, ...[...sample, ...far].map(r => { const c = r.cells[iPat], g = c.querySelector('svg'), tx = [...c.childNodes].find(x => x.nodeType === 3);
      if (!tx || !rg) return 0; rg.selectNodeContents(tx); const q = rg.getBoundingClientRect(); return (q.right - (g ? g.getBoundingClientRect().left : q.left)) * grown })));
    return (labels: string[]) => {
      const hw = labels.map((l, i) => { cx.font = fonts[i]; return Math.ceil(cx.measureText(l).width) });
      const own = cells.map((v, i) => Math.ceil(Math.max(hw[i], v)));
      const tkW = (nm: number) => Math.ceil(Math.max(hw[iTk], p90(tkRows.map(x => x.lead + Math.max(x.b, Math.min(x.nm, nm))))));
      const patW = (pc: number) => Math.ceil(Math.max(hw[iPat], Math.min(patInk, pc)));
      const colW = (nm: number, pc: number) => own.map((v, i) => (i === iTk ? tkW(nm) : i === iPat ? patW(pc) : v));
      /* UD540 A (the user 2026-12-24: "3A", the picture "Jarak rata"; T1, KS-40): the room between two columns is what the texts
         that stand side by side need (a row's two cells; two heads, the first one's sort mark between them, T9), not the two
         widest of different rows; a long list draws a part of its rows: 4 px at least stay between any two of its texts */
      const least = (nm: number, px: number, pc: number) => { const cols = colW(nm, pc).map((max, i): Col => ({ max, med: Math.min(med[i], max), side: COLS[i].l ? 'l' : 'r' }));
        return { cols, o: { lead: EDGE, tail: Math.max(EDGE, mark + 1), after: mark, room: roomsOf(cols, hw, inks, 2 * px, mark + 3).map(x => Math.max(x, virt ? 4 : 0)) } } };
      const sumOf = (nm: number, px: number, pc: number) => { const q = least(nm, px, pc); return evenGaps(q.cols, 0, q.o).least };
      return { med, patInk, least, sumOf };
    };
  }
  type Model = ReturnType<ReturnType<typeof measure>>;
  /** how far the name line, the padding and the pattern's name give way for the columns to fit W; null when they cannot */
  function plan(M: Model, W: number): { nm: number; px: number; pc: number } | null {
    const fits = (nm: number, px: number, pc: number) => M.sumOf(nm, px, pc) <= W + 0.5;
    /** the largest whole value in [lo, hi] at which the columns fit (lo when none does) */
    const most = (lo: number, hi: number, at: (v: number) => boolean) => { if (at(hi)) return hi; let a = lo, b = hi; while (b - a > 1) { const m = (a + b) >> 1; if (at(m)) a = m; else b = m } return a };
    let nm = NAME_MAX, px = PADX, pc = Infinity;
    if (fits(nm, px, pc)) return { nm, px, pc };
    nm = most(NAME_MID, NAME_MAX, v => fits(v, px, pc)); if (fits(nm, px, pc)) return { nm, px, pc };
    px = most(PAD_MIN, PADX, v => fits(nm, v, pc)); if (fits(nm, px, pc)) return { nm, px, pc };
    nm = most(NAME_MIN, NAME_MID, v => fits(v, px, pc)); if (fits(nm, px, pc)) return { nm, px, pc };
    pc = most(PAT_MIN, Math.max(PAT_MIN, M.patInk), v => fits(nm, px, v)); if (fits(nm, px, pc)) return { nm, px, pc };
    return null;
  }
  /** the box the columns were fitted to: its observer asks for no second fit of the same size */
  let w0 = 0, h0 = 0;
  function fit() {
    const W = tw.clientWidth; if (!W || !t.tBodies[0]) return; w0 = W;
    const drawn = [...t.tBodies[0].rows].filter(r => !r.classList.contains('vsp'));
    if (!drawn.length) { t.querySelector(':scope > colgroup')?.remove(); t.style.tableLayout = ''; t.style.width = ''; return }
    const n = COLS.length, left = COLS.map(c => !!c.l);
    /* measured at the cells' natural widths (no column cut by a former fit): the whole heads where the columns fit with them
       as they are; else the shorter heads and the steps above, first at the table's own size, then dense */
    const whole = COLS.map(c => c.h), brief = COLS.map(c => c.s || c.h);
    t.classList.remove('dense', 'nonm');
    const fb = widest(), far = fb ? [...fb.rows] : [], own = measure(drawn, far);
    let M = own(whole), P = plan(M, W), sh = false;
    if (!P || P.nm < NAME_MID || P.px < PADX || Number.isFinite(P.pc)) {
      sh = true; M = own(brief); P = plan(M, W);
      // the dense size where it shows more of the pattern's name (KS-01: a name read whole at 12 px beats a cut one at 13)
      if (!P || Number.isFinite(P.pc)) { t.classList.add('dense'); const D = measure(drawn, far)(brief), Q = plan(D, W); if (Q && (!P || !Number.isFinite(Q.pc) || Q.pc / D.patInk > P.pc / M.patInk)) { M = D; P = Q } else { t.classList.remove('dense'); M = own(brief) } }
    }
    /* a list beside the chart: before a name line of a few letters or a cut pattern, the name line goes whole (it is in the row's title
       and in the window of every column) and the rows are shorter */
    if (opt.brief && (!P || P.nm < NAME_MID || P.px < PADX || Number.isFinite(P.pc))) {
      t.classList.remove('dense'); t.classList.add('nonm'); sh = false; M = measure(drawn, far)(whole); P = plan(M, W);
      if (!P || P.px < PADX || Number.isFinite(P.pc)) { sh = true; M = measure(drawn, far)(brief); P = plan(M, W) }
      if (!P || Number.isFinite(P.pc)) { t.classList.add('dense'); M = measure(drawn, far)(brief); P = plan(M, W) }
    }
    fb?.remove();
    if (sh !== short) { short = sh; [...(t.tHead as HTMLTableSectionElement).rows[0].cells].forEach((h, i) => { if (h.firstChild) h.firstChild.textContent = short ? brief[i] : whole[i] }); notesLine() }
    // still wider than the box (a phone): the columns keep their own widths and the table scrolls sideways in its box (T1)
    const { nm, px, pc } = P || { nm: NAME_MAX, px: PADX, pc: Infinity };
    t.style.setProperty('--nm', nm + 'px'); t.style.setProperty('--px', px + 'px');
    // what the box is wider goes to the narrowest gaps: a typical row's gaps are as equal as the box allows (UD540 A)
    const { cols, o } = M.least(nm, px, pc), g = evenGaps(cols, P ? W : 0, o), sum = g.w.reduce((a, b) => a + b, 0);
    widths = g.w; fitted = g;
    // whether equal gaps fit, and whether the columns fit at all (narrower, the table scrolls sideways in its box): the look check reads them
    tw.dataset.eq = W + 0.5 >= evenGaps(cols, 0, o).need ? '1' : '0'; tw.dataset.fits = W + 0.5 >= sum ? '1' : '0';
    tw.dataset.give = `${nm},${px},${Number.isFinite(pc) ? pc : ''}${t.classList.contains('dense') ? ',dense' : ''}`;
    // the free width each gap took, on the column it follows or leads (the look check: a gap wider than the others took none, its
    // head or its widest cell sets it)
    { const least = evenGaps(cols, 0, o).gap, ex = cols.map(() => 0); g.gap.forEach((v, i) => { const c = !left[i + 1] ? i + 1 : left[i] ? i : -1; if (c >= 0) ex[c] += v - least[i] }); tw.dataset.ex = ex.map(x => x.toFixed(1)).join(',') }
    apply();
  }
  function apply() {
    if (!widths || !fitted) return;
    t.querySelector(':scope > colgroup')?.remove();
    setGaps(t, fitted); t.style.tableLayout = 'fixed'; t.style.width = widths.reduce((a, b) => a + b, 0).toFixed(2) + 'px';
  }
  /* T2: whole rows, 5 to 12 of them (the rows are 44 px, the head as laid out); a list that fills its card (T3) as many as the card
     holds, each a little taller so that they end on its foot */
  function height() {
    if (opt.fill) {
      tw.style.height = ''; tw.style.flex = '1 1 0';
      const fr = tw.offsetHeight - tw.clientHeight, base = t.classList.contains('nonm') ? ROW_SHORT : ROW, up = scaleOf(tw), room = (tw.getBoundingClientRect().height - headH()) * up - fr, k = Math.max(3, Math.floor(room / base)), was = RH;
      RH = rows.length > k ? Math.floor(Math.max(base, room / k) * 64) / 64 : base; t.style.setProperty('--rh', RH + 'px');
      tw.style.flex = 'none'; tw.style.height = rows.length ? (headH() * up + fr + Math.min(k, rows.length) * RH) + 'px' : '';
      if (was !== RH) body();
      return;
    }
    const k = Math.max(5, Math.min(12, rows.length)), sb = tw.offsetHeight - tw.clientHeight;
    tw.style.height = rows.length ? (headH() + k * RH + Math.max(0, sb)) + 'px' : '';
  }
  let rq = 0;
  tw.addEventListener('scroll', () => { if (!virt || rq) return; rq = requestAnimationFrame(() => { rq = 0; slide() }) }, { passive: true });
  t.addEventListener('click', e => {
    const th = (e.target as Element).closest('th[data-k]') as HTMLElement | null;
    if (th) { sort(th.dataset.k as string); return }
    const tr = (e.target as Element).closest('tr[data-k]') as HTMLElement | null; if (!tr) return;
    const r = rows.find(x => rowKey(x) === tr.dataset.k); if (r) { mark(rowKey(r)); hooks.select(r, 'click') }
  });
  t.addEventListener('keydown', e => {
    const th = (e.target as Element).closest('th[data-k]') as HTMLElement | null; if (th && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); sort(th.dataset.k as string); return }
    const tr = e.target as HTMLElement; if (tr.tagName !== 'TR' || !tr.dataset.k || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    const i = rows.findIndex(x => rowKey(x) === tr.dataset.k); if (i < 0) return;
    if (e.key === 'Enter') { e.preventDefault(); mark(tr.dataset.k); hooks.select(rows[i], 'enter'); return }
    // the arrow keys (shared/table-rove.ts's steps): the row reached is brought into the list's box (its scroll only), drawn
    // (a windowed list draws it at once) and chosen; the page does not move (preventDefault: table-rove leaves the key)
    const step = stepOf(e.key, Math.max(1, Math.floor((tw.clientHeight - headH()) / RH) - 1)); if (step == null) return;
    e.preventDefault();
    const j = Math.max(0, Math.min(rows.length - 1, Number.isFinite(step) ? i + step : step > 0 ? rows.length - 1 : 0)); if (j === i) return;
    const top = j * RH, vis = tw.clientHeight - headH();
    if (top < tw.scrollTop) tw.scrollTop = top; else if (top + RH > tw.scrollTop + vis) tw.scrollTop = top + RH - vis;
    if (virt) slide();
    const k = rowKey(rows[j]); mark(k); hooks.select(rows[j], 'key');
    (t.querySelector(`tbody tr[data-k="${CSS.escape(k)}"]`) as HTMLElement | null)?.focus({ preventScroll: true });
  });
  // the arrow keys (shared/table-rove.ts) move the focus between the rows: the row reached is drawn
  t.addEventListener('focusin', e => { const tr = e.target as HTMLElement; if (tr.tagName !== 'TR' || !tr.dataset.k || tr.dataset.k === sel || document.documentElement.dataset.modality === 'pointer') return;
    const r = rows.find(x => rowKey(x) === tr.dataset.k); if (r) { mark(rowKey(r)); hooks.select(r, 'key') } });
  function sort(k: string) {
    keys = sortClick(keys, k, !!COL[k]?.text);
    rows = sorted(rows); t.querySelector(':scope > thead')?.remove(); t.insertAdjacentHTML('afterbegin', head()); body(); apply(); notes(); height(); tw.scrollTop = 0;      // the line "Sorted by" takes its room from the list, never from the line under it (E4-3)
    (t.querySelector(`th[data-k="${k}"]`) as HTMLElement | null)?.focus({ preventScroll: true });
    hooks.sortChanged();
  }
  /** the line under the table; CP77: with the shorter heads it says each one's whole name and what it holds (their titles
      say it too) */
  function notesLine() {
    if (!rows.length) return;
    const words = 'Breakout and target are geometry from the pattern\'s height, not a forecast. Textbook = meets the strict published standard of its pattern; Lower TF = small enough to read as the same pattern on a lower timeframe (a short sideways box, a short continuation, a small triple top or bottom). Both are marks, not filters (a search for "Textbook" finds them). '
      + (short ? 'To go = To breakout or To target, the move from the close to the breakout (passed once broken) or to the target; Fails at = Invalidation, the price that ends the pattern; '
        + 'Age = Age bars, since the breakout or since first seen; Value = Value 20D, the average value traded a day over 20 days; Vol = Volume ÷ 20 bars, the last bar\'s volume ÷ its 20-bar average.'
        : 'Value 20D = average value traded a day; Volume ÷ 20 bars = the last bar\'s volume ÷ its 20-bar average.');
    if (opt.brief) { foot.innerHTML = KEYS_LINE; foot.title = words } else foot.textContent = words;
  }
  function notes() {
    const lab = (k: string) => colName(k);
    // PS-R11 (the user 2026-12-18: "Hilangkan teks yang saya screenshot"): no line in the default order
    hint.innerHTML = keys.length > 1 ? `${esc(sortNote(keys, lab))} · <button class="lnk" type="button" data-clr>Clear sort</button>`
      : keys.length ? `Sorted by ${esc(lab(keys[0].k))} ${keys[0].dir > 0 ? '↑' : '↓'} · <button class="lnk" type="button" data-clr>Clear sort</button>` : '';
    hint.hidden = !keys.length;
    const c = hint.querySelector('[data-clr]') as HTMLButtonElement | null; if (c) c.onclick = () => { keys = []; rows = sorted(rows); t.querySelector(':scope > thead')?.remove(); t.insertAdjacentHTML('afterbegin', head()); body(); apply(); notes(); hooks.sortChanged() };
  }
  /** T5: the selected row marked (two rows' classes change; the others stay the same elements) */
  function mark(k: string | null) {
    sel = k;
    t.querySelectorAll('tbody tr.on').forEach(tr => { if ((tr as HTMLElement).dataset.k !== k) { tr.classList.remove('on'); tr.setAttribute('aria-selected', 'false') } });
    const tr = k ? t.querySelector(`tbody tr[data-k="${CSS.escape(k)}"]`) : null; if (tr) { tr.classList.add('on'); tr.setAttribute('aria-selected', 'true') }
  }
  /** T5: a row chosen from elsewhere is brought into view, two rows under the head (a glide over a short way) */
  function reveal(k: string) {
    const i = rows.findIndex(x => rowKey(x) === k); if (i < 0) return;
    const top = i * RH, vis = tw.clientHeight - headH();
    if (top >= tw.scrollTop && top + RH <= tw.scrollTop + vis) return;
    const to = Math.max(0, top - 2 * RH), far = Math.abs(tw.scrollTop - to) > 2 * tw.clientHeight;
    tw.scrollTo({ top: to, behavior: far || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  /** new rows (a filter, a new scan): the body and, when the set changed, the widths; `keepScroll` keeps the list where it is */
  function set(all: Row[], selected: string | null, opts: { empty?: string; keepScroll?: boolean } = {}) {
    rows = sorted(all); sel = selected; virt = rows.length > VIRT();
    const sig = rows.length + '|' + rows.map(rowKey).sort().join(',').length + '|' + rows.slice(0, 50).map(rowKey).sort().join(',');
    empty = opts.empty || '';
    if (!t.tHead) t.insertAdjacentHTML('afterbegin', head());
    if (!opts.keepScroll) tw.scrollTop = 0;
    body();
    const ns = stocksOf(rows);
    count.textContent = !rows.length ? '' : opt.brief ? `${rows.length.toLocaleString('en-US')} on ${ns.toLocaleString('en-US')} stock${ns === 1 ? '' : 's'}` : `${rows.length.toLocaleString('en-US')} pattern${rows.length === 1 ? '' : 's'} on ${ns.toLocaleString('en-US')} stock${ns === 1 ? '' : 's'} · click a row to draw it`;
    if (!rows.length) { foot.innerHTML = empty; foot.title = ''; widths = null; t.querySelector(':scope > colgroup')?.remove(); t.style.width = ''; t.style.tableLayout = ''; tw.style.height = ''; setSig = ''; tw.hidden = !!empty; notes(); return }
    tw.hidden = false;
    notesLine();
    if (sig !== setSig || !widths) { setSig = sig; fit() } else apply();
    height(); notes();
  }
  /* a new width fits the columns again; while a border is dragged, once the pointer rests (split.ts) */
  if (typeof ResizeObserver !== 'undefined') {
    let wait = 0; const card = tw.parentElement as HTMLElement;
    const again = () => { clearTimeout(wait); if (dragging()) wait = window.setTimeout(again, 90); else { fit(); height() } };
    new ResizeObserver(() => { const w = tw.clientWidth, h = opt.fill ? card.clientHeight : 0; if (w !== w0) { w0 = w; h0 = h; again() } else if (h !== h0) { h0 = h; height() } }).observe(opt.fill ? card : tw);
  }
  /** other columns: the widths are measured again; a sort by a column that leaves goes with it (T9, ERRORS M1107) */
  function setCols(c: Column[]) {
    if (c.map(x => x.k).join() === COLS.map(x => x.k).join()) return;
    COLS = c; rowW = new WeakMap(); widths = null; const kept = keys.filter(k => COLS.some(x => x.k === k.k)), other = kept.length !== keys.length; keys = kept;
    if (!t.tHead) return;
    t.querySelector(':scope > colgroup')?.remove(); t.tHead.remove(); if (other) rows = sorted(rows);
    t.insertAdjacentHTML('afterbegin', head()); body(); if (rows.length) { fit(); height() } notes();
  }
  /** while the border beside it is dragged the list keeps its width (its card clips it): its rows are not laid out on every move */
  const hold = (on: boolean) => { tw.style.width = on ? tw.offsetWidth + 'px' : '' };
  return { set, setCols, hold, mark, reveal, rows: () => rows, keys: () => keys, refit: () => { fit(); height() }, first: () => rows[0] ?? null };
}
