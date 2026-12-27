/* EXEC-LEADERBOARD: the page's tables (the cards' sp-net, sp-cons, the non-regular rows, the per-stock premiums, and every
   expand window's table): the design system's .tbl (36 px rows, sticky header, right-aligned tabular numbers, selected
   row tr.on), the header sort of every EDGE table (shared/table-sort.ts, UI_TABLES_LAYOUT.md T9, EXEC-UI-CONSISTENCY 1A:
   click, Enter or Space; multiple: first descending for numbers, ascending for text, again reverses, a third time
   removes; up to three keys, LB-I56; the mark ▼/▲ with its rank, the note "Ranked by … · Clear sort" while a sort is
   chosen), a search, and the rows windowed (PAGE_PERFORMANCE rule
   4: the rows in view and a margin are drawn, the scroll height and the column widths kept; a selection or a sort never
   replaces the table element, rule 3).
   Check C1207 (2026-12-07):
   - F01: the rows drawn are those of the part of the table's box on screen, whether the box scrolls itself or grows with
     its rows inside a scrolling window or page (viewRows), and a scroll anywhere above the table draws them;
   - D04, E03, F05: a scroll keeps the rows still in view as the same nodes (a focused row keeps its focus; rule 4 "keeps
     the keyboard working past the drawn rows"), a new order puts the focus back on its stock, and Tab from the last drawn
     row draws the next ones first;
   - D01, D02, E04, F09: every column is as wide as its header and its widest figure, measured from the rows (fitCols);
     only a name or a sector column (`cut`) may be narrower than its text; a table still wider than its box fades on the
     side that has more columns;
   - E08 (its mechanism on every table): the order a table shows when none is chosen (its `base`) is marked on its headers
     as a chosen one is (a key with no column of its own is named in the note), a click on a header starts from that order,
     and the sort mark keeps its room on a narrow header (the label is cut before the mark). */
import { htmlText } from '../../shared/html-text.ts';
import { esc } from './fmt.ts';
import { matches, multiSort, vRange } from './model.ts';
import { sortClick, sortMark, sortNote, type SortKey } from '../../shared/table-sort.ts';
import { fitList, gapAt, gapSpread, median, textW } from '../../shared/table-fit.ts';
import { INFO, tipOf } from './info.ts';
import { S } from './state.ts';
import { W } from './words.ts';

export interface Col<R> {
  k: string; label: string; l?: boolean; text?: boolean; tip?: string; w: number;
  /** EXEC-REFINE-23DEC D16 (the user: "D"): the term's one sentence, behind an ⓘ on the header */
  info?: string;
  /** a text column right after a figure: its share of the gap is room on its left (its cells carry `gpl`) */
  gp?: boolean;
  /** a name or a sector: the column may be narrower than its text (cut with an ellipsis); every other column is as wide
      as its header and its widest cell (C1207-D01, E04, F09) */
  cut?: boolean;
  /** a sort key with no column of its own: drawn 0 px wide, out of the Tab order */
  hid?: boolean;
  get(r: R): number | string | null | undefined; html(r: R): string;
}
export interface TableSpec<R> {
  id: string; cols: Col<R>[]; rows: R[];
  /** the stock of a row (selection and search) and its name */
  key(r: R): string; name?(r: R): string;
  rowH: number; empty: string;
  /** the sort when none is chosen (the table's own order) */
  base?: SortKey[];
  /** the column whose header carries the mark of a base order by a key with no column (the size of a signed figure: D18's
      mockup marks the Off-board column); its ⓘ says the order. No note then, and the first click turns the mark round (▲: the
      check of 2026-12-23, a click that changed the order and left the mark as it was) */
  baseAt?: string;
  /** whether the heads show their ⓘ (they fit), told after each fit: a card's title carries the terms when they do not */
  onInfo?: (shown: boolean) => void;
  /** the table's own selection (a window's own pick) or the page's */
  sel?: () => string | null; pick?: (t: string) => void;
  /** RF16: where the sort note stands when not above the table (a window's search row); its Clear sort works there */
  noteIn?: HTMLElement;
}
/** the density classes (leaderboard.css), each on top of the one before */
const DENSE = ['dn1', 'dn2', 'dn3', 'dn4'];
export interface TableView {
  /** new rows, or a new order or search of those there; `fits` false: rows of a drag still moving, whose columns keep their
      widths (measuring them takes most of a drawing) until the update that ends it */
  update(rows?: unknown[], fits?: boolean): void;
  select(reveal?: boolean): void; el: HTMLElement }
interface Live extends TableView { scrolled(from: Node): void }
const TABLES = new Map<HTMLElement, Live>();
/** the selection moved: every drawn table marks its row (the table itself stays); `reveal` (a pick on a chart or in another
    list, UI_TABLES_LAYOUT.md T5/T6) also scrolls each table's own box to the row when it is out of view */
export const tablesSelect = (reveal = false) => { for (const [el, v] of [...TABLES]) { if (!el.isConnected) TABLES.delete(el); else v.select(reveal) } };
/** where a table's box scrolls to show row `i` of rows `rowH` high under a sticky header `head` high (T5): unchanged when the
    row is in view whole, else two rows under the header */
export function revealTop(i: number, rowH: number, head: number, scrollTop: number, boxH: number): number {
  const top = i * rowH, view = boxH - head;
  if (top >= scrollTop && top + rowH <= scrollTop + view) return scrollTop;
  return Math.max(0, (i - 2) * rowH);
}

/** the rows a table draws (C1207-F01): those of the part of its box on screen, then vRange's margin. `scrollTop` and
    `boxH` are the box's own scroll and height, `boxTop` its top on the screen and `screenH` the screen's height: a box
    that scrolls itself is on screen whole (its own scroll picks the rows); a box that grew with its rows inside a
    scrolling window (its height the rows' height) shows only the part between the screen's top and bottom. */
export function viewRows(scrollTop: number, boxH: number, boxTop: number, screenH: number, rowH: number, n: number): [number, number] {
  const a = scrollTop + Math.min(boxH, Math.max(0, -boxTop)), b = scrollTop + Math.max(0, Math.min(boxH, screenH - boxTop));
  return vRange(a, Math.max(0, b - a), rowH, n);
}

/** how a table goes from its drawn rows [p, q) to [A, B) (C1207-D04, E03, F05): without `force`, when the two overlap,
    the rows of both (`keep`) stay the same nodes, so a focused row keeps its focus; `dropFront` rows go from the start and
    `dropBack` from the end, `addFront` rows come before and `addBack` after. Otherwise (`all`) every row is drawn anew. */
export interface RowPlan { all: boolean; keep: [number, number]; dropFront: number; dropBack: number; addFront: [number, number] | null; addBack: [number, number] | null }
export function rowPlan(p: number, q: number, A: number, B: number, force = false): RowPlan {
  if (force || !(q > p && A < q && B > p)) return { all: true, keep: [0, 0], dropFront: 0, dropBack: 0, addFront: [A, B], addBack: null };
  return { all: false, keep: [Math.max(A, p), Math.min(B, q)], dropFront: Math.max(0, A - p), dropBack: Math.max(0, q - B), addFront: A < p ? [A, p] : null, addBack: B > q ? [q, B] : null };
}
/** the rows to draw before Tab leaves row `i` (C1207-D04): from the last drawn row (Shift+Tab: the first) of a table with
    more rows, `by` rows more on that side, so the focus moves on to them; null when nothing needs drawing */
export function tabGrow(i: number, drawn: [number, number], n: number, back: boolean, by = 20): [number, number] | null {
  if (!back && i === drawn[1] - 1 && drawn[1] < n) return [drawn[0], Math.min(n, drawn[1] + by)];
  if (back && i === drawn[0] && drawn[0] > 0) return [Math.max(0, drawn[0] - by), drawn[1]];
  return null;
}

/** a column's measures for fitCols: its specified width, its header on one line, on two lines and down to its longest
    word (each with room for the sort mark), its widest cell, and whether it may be cut */
export interface Fit { spec: number; head: number; headTwo?: number; headMin: number; body: number; cut?: boolean; hid?: boolean }
/** the column widths (C1207-D01, D02, E04, F09): every column as wide as its header and its widest cell; a name or a
    sector column no wider than specified. When the sum passes the box (`avail`): first the headers wrap onto two lines,
    the column whose header is widest over its own cells first, then further down to their longest word; then, only when
    that makes the table fit, the name and sector columns shrink, to three quarters of their width at most (a table that
    scrolls sideways anyway keeps its names whole). What is still over scrolls sideways (the table fades on that side).
    A column is never narrower than its widest cell; `wrap` names the headers drawn on more than one line. */
export function fitCols(cs: Fit[], avail: number): { w: number[]; wrap: boolean[] } {
  const body = (c: Fit) => (c.cut ? Math.min(c.spec, c.body) : c.body);
  const w = cs.map(c => (c.hid ? 0 : Math.max(c.head, body(c))));
  const wrap = cs.map(() => false);
  let sum = w.reduce((s, x) => s + x, 0);
  if (!(avail > 0) || sum <= avail) return { w, wrap };
  for (const lim of [(c: Fit) => Math.max(c.headTwo ?? c.head, c.headMin, body(c)), (c: Fit) => Math.max(c.headMin, body(c))]) {
    const gain = cs.map((c, i) => (c.hid ? 0 : w[i] - lim(c)));
    for (const i of cs.map((_, i) => i).filter(i => gain[i] > 0).sort((a, b) => gain[b] - gain[a] || a - b)) {
      if (sum <= avail) break;
      const nw = Math.max(w[i] - gain[i], w[i] - (sum - avail));
      sum -= w[i] - nw; w[i] = nw; wrap[i] = nw < cs[i].head;
    }
  }
  const floor = (c: Fit) => Math.max(c.headMin, Math.ceil(c.spec * 0.75));
  const room = cs.reduce((s, c, i) => s + (c.cut && !c.hid ? Math.max(0, w[i] - floor(c)) : 0), 0);
  if (sum <= avail || sum - room > avail) return { w, wrap };
  for (let i = 0; i < cs.length && sum > avail; i++) {
    const c = cs[i]; if (!c.cut || c.hid) continue;
    const nw = Math.max(floor(c), w[i] - (sum - avail));
    if (nw >= w[i]) continue;
    sum -= w[i] - nw; w[i] = nw; if (nw < c.head) wrap[i] = true;
  }
  return { w, wrap };
}

/* a scroll anywhere (a table's own box, a window's body, the page) draws the rows that came into view (C1207-F01), and a
   sideways scroll of a table moves its fade */
let bound = false;
function bind() {
  if (bound) return; bound = true;
  document.addEventListener('scroll', e => {
    const t = e.target as Node;
    for (const [el, v] of [...TABLES]) {
      if (!el.isConnected) { TABLES.delete(el); continue }
      if (t === document || el.contains(t) || t.contains?.(el)) v.scrolled(t);
    }
  }, { capture: true, passive: true });
}
/** a cell's text as the browser shows it (shared/html-text.ts, ERRORS M625) */
const textOf = htmlText;
const attr = (v: string) => v.replace(/["\\]/g, '\\$&');
/** the width of a cell's text as drawn: a ticker over its name (block children) is as wide as its wider line, not as its
    column (a Range over a block measures the box) */
function cellText(c: Element): number {
  if (!c.querySelector('.sym:not(.inl), .sub')) return textW(c);
  return Math.max(0, ...[...c.children].map(textLine));
}
const textLine = (e: Element) => { let a = Infinity, b = -Infinity; const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), r = document.createRange(); for (let n = w.nextNode(); n; n = w.nextNode()) { r.selectNodeContents(n); const q = r.getBoundingClientRect(); a = Math.min(a, q.left); b = Math.max(b, q.right) } return b > a ? b - a : 0 };
/** a header's two-line splits: [first line, second line] at each space */
const split = (label: string): [string, string][] => { const ws = label.split(' '); return ws.slice(1).map((_, k) => [ws.slice(0, k + 1).join(' '), ws.slice(k + 1).join(' ')]) };

export function drawTable<R>(host: HTMLElement, o: TableSpec<R>, onPick: (t: string) => void): TableView {
  bind();
  host.classList.add('tbh'); host.classList.remove('xl', 'xr');
  const width = o.cols.reduce((s, c) => s + (c.hid ? 0 : c.w), 0);
  host.innerHTML = `<div class="tnote" hidden></div><div class="tw" tabindex="-1"><table class="tbl lbt" style="min-width:${width}px"><colgroup>${o.cols.map(c => `<col style="width:${c.hid ? 0 : c.w}px">`).join('')}</colgroup><thead><tr>${o.cols.map(c => c.hid
    ? `<th class="hid" data-k="${c.k}" aria-hidden="true"></th>`
    : `<th class="sort${c.l ? ' l' : ''}${c.gp ? ' gpl' : ''}" data-k="${c.k}" tabindex="0" role="columnheader" aria-sort="none"${c.info ? ` data-tip="${esc(tipOf(c.label, c.info))}"` : c.tip ? ` title="${esc(c.tip)}"` : ''}><span class="lb">${esc(c.label)}</span>${c.info ? INFO(c.label, c.info) : ''}<span class="ar"></span></th>`).join('')}</tr></thead><tbody></tbody></table><div class="tempty" hidden></div></div>`;
  const tw = host.querySelector('.tw') as HTMLElement, tb = host.querySelector('tbody') as HTMLElement, note = o.noteIn ?? (host.querySelector('.tnote') as HTMLElement), empty = host.querySelector('.tempty') as HTMLElement;
  const table = host.querySelector('table') as HTMLElement;
  let rows = o.rows, shown: R[] = [], drawn: [number, number] = [0, 0];
  const keys = () => S.sorts.get(o.id) ?? [];
  /** the order shown: the one chosen on the headers, else the table's own */
  const current = () => { const ks = keys(); return ks.length ? ks : o.base ?? [] };
  const colOf = (k: string) => o.cols.find(c => c.k === k);
  const selT = () => (o.sel ? o.sel() : S.sel);
  const get = (r: R, k: string) => o.cols.find(c => c.k === k)?.get(r);
  function order() {
    const q = S.q.get(o.id) ?? '';
    const f = q ? rows.filter(r => matches(q, o.key(r), o.name?.(r))) : rows;
    const ks = keys(), cur = current(); shown = cur.length ? multiSort(f, cur, get, !ks.length) : f;
    empty.hidden = shown.length > 0; empty.textContent = q ? W.noMatch(q) : o.empty;
    // the header's marks (the chosen order, else the table's own: C1207-E08, T9 "the table's default order shows its mark
    // from the start") and, while a sort is chosen, the note "Ranked by … · Clear sort" (T9: the order is named with two
    // keys or more, D-18); an own order by a key with no column names it
    host.querySelectorAll<HTMLElement>('th.sort').forEach(th => {
      const at = !ks.length && o.baseAt === th.dataset.k ? cur.findIndex(x => colOf(x.k)?.hid) : -1, i = at >= 0 ? at : cur.findIndex(x => x.k === th.dataset.k), on = i >= 0;
      th.classList.toggle('on', on); th.setAttribute('aria-sort', on ? (cur[i].dir > 0 ? 'ascending' : 'descending') : 'none');
      const m = sortMark(cur, at >= 0 ? cur[at].k : th.dataset.k as string).trim(); (th.querySelector('.ar') as HTMLElement).innerHTML = m.slice(0, 1) + (m.length > 1 ? `<span>${m.slice(1)}</span>` : '');
    });
    const label = (k: string) => colOf(k)?.label ?? k;
    const hidKey = !ks.length && !o.baseAt && cur.some(x => colOf(x.k)?.hid);
    note.hidden = !ks.length && !hidKey;
    if (ks.length) { const t = sortNote(ks, label); note.innerHTML = `${t ? `${esc(t)} · ` : ''}<button type="button" class="lnk" data-clr>${esc(W.clearSort)}</button>` }
    else if (hidKey) note.textContent = W.sortedBy(cur.map(x => `${label(x.k)} ${x.dir > 0 ? '↑' : '↓'}`).join(', then '));
  }
  /* EXEC-TERMINAL-REFINE R24 (UI_TABLES_LAYOUT T2, the user 2026-12-10: whole rows): the rows' height, o.rowH, grown (at most
     1.5x, on the layout's 1/64 px grid) so that the table's box shows whole rows only; its spacers follow it */
  let rh = o.rowH;
  const rowHtml = (i: number, sel: string | null) => { const r = shown[i], t = o.key(r); return `<tr data-t="${esc(t)}" data-i="${i}" tabindex="0" style="height:${rh}px"${t === sel ? ' class="on" aria-selected="true"' : ''}>${o.cols.map(c => (c.info && !c.l ? c.html(r).replace(/^<td(?: class=")?/, m => (m.length > 3 ? '<td class="hi ' : '<td class="hi"')) : c.html(r))).join('')}</tr>` };
  const rowsHtml = (a: number, b: number) => { const sel = selT(); let s = ''; for (let i = a; i < b; i++) s += rowHtml(i, sel); return s };
  const spH = (n: number) => `${n * rh}px`;
  /** the row of this table that holds the focus */
  const focused = () => { const a = document.activeElement as HTMLElement | null; return a && a.parentElement === tb && a.dataset.i !== undefined ? a : null };
  function range(): [number, number] {
    const h = tw.clientHeight;
    if (!h) return vRange(tw.scrollTop, 600, rh, shown.length);
    return viewRows(tw.scrollTop, h, tw.getBoundingClientRect().top, window.innerHeight || h, rh, shown.length);
  }
  /** draws the rows [A, B). Without `force` the rows still in range stay the same nodes (a focused row keeps its focus),
      those that left go and the new ones come at either end; `force` (a new order, new rows) draws them all again and puts
      the focus back on its stock. A focused row that left the drawn rows (a scroll far away) leaves the focus on the box. */
  function draw(A: number, B: number, force: boolean) {
    const top = tb.firstElementChild as HTMLElement | null, bot = tb.lastElementChild as HTMLElement | null, f = focused();
    const plan = rowPlan(drawn[0], drawn[1], A, B, force || !top || top === bot);
    drawn = [A, B];
    if (!plan.all && top && bot) {
      for (let k = 0; k < plan.dropFront; k++) (top.nextElementSibling as HTMLElement).remove();
      for (let k = 0; k < plan.dropBack; k++) (bot.previousElementSibling as HTMLElement).remove();
      if (plan.addFront) top.insertAdjacentHTML('afterend', rowsHtml(...plan.addFront));
      if (plan.addBack) bot.insertAdjacentHTML('beforebegin', rowsHtml(...plan.addBack));
      top.style.height = spH(A); bot.style.height = spH(shown.length - B);
      if (f && !f.isConnected) tw.focus({ preventScroll: true });
      return;
    }
    tb.innerHTML = `<tr class="sp" style="height:${spH(A)}" aria-hidden="true"></tr>${rowsHtml(A, B)}<tr class="sp" style="height:${spH(shown.length - B)}" aria-hidden="true"></tr>`;
    if (f) {
      const t = attr(f.dataset.t ?? ''), n = tb.querySelector<HTMLElement>(`tr[data-t="${t}"][data-i="${f.dataset.i}"]`) ?? tb.querySelector<HTMLElement>(`tr[data-t="${t}"]`);
      (n ?? tw).focus({ preventScroll: true });
    }
  }
  function paint(force = false) {
    const [a, b] = range();
    if (!force && a >= drawn[0] && b <= drawn[1] && drawn[1] > drawn[0]) return;
    draw(Math.max(0, a - 10), Math.min(shown.length, b + 10), force);
  }
  /** whole rows in the box the layout gives the table (shared/table-fit.ts fitList): after each new order, search or set of
      rows, and each change of the box's room (a window resized, a note shown) */
  const setRow = (v: number | null) => { const want = v ?? o.rowH; if (want === rh) return; const top = tw.scrollTop; rh = want; drawn = [0, 0]; paint(true); tw.scrollTop = top };
  function fitRows() { if (host.isConnected && host.getClientRects().length) fitList(tw, { rows: 'tbody tr[data-t]', setRow, total: shown.length }) }
  /** a table wider than its box says so (C1207-D02): a fade on the side that has more columns */
  function cue() {
    const x = tw.scrollLeft, r = tw.scrollWidth - tw.clientWidth - x > 1, l = x > 1;
    host.classList.toggle('xr', r); host.classList.toggle('xl', l);
    if (r || l) for (const [k, v] of [['--tw-t', tw.offsetTop + tw.clientTop], ['--tw-h', tw.clientHeight], ['--tw-l', tw.offsetLeft + tw.clientLeft], ['--tw-w', tw.clientWidth]] as const) host.style.setProperty(k, `${v}px`);
  }
  /** the column widths from the rows (C1207-D01, D02, E04, F09): measured when the table is drawn or gets new rows, kept
      through sorts, searches and scrolls. The cells measured per column: the 3 with the longest text among the column's
      extremes and an even sample of the rows. */
  function fit() {
    const live = o.cols.map((c, i) => ({ c, i })).filter(x => !x.c.hid);
    if (!live.length) return;
    const step = Math.max(1, Math.floor(rows.length / 400)), cand = new Set<R>();
    for (let i = 0; i < rows.length; i += step) cand.add(rows[i]);
    for (const { c } of live) {
      let hi: R | null = null, lo: R | null = null, hv = -Infinity, lv = Infinity;
      for (const r of rows) { const v = c.get(r), n = typeof v === 'number' ? v : typeof v === 'string' ? v.length : NaN; if (n > hv) { hv = n; hi = r } if (n < lv) { lv = n; lo = r } }
      if (hi) cand.add(hi); if (lo) cand.add(lo);
    }
    // the candidates ranked by their text's width in the table's font (letters differ: "MG, QA" is wider than "AK, BK"),
    // or by its length where there is no canvas; the 3 widest of each column are measured in the page
    const g = document.createElement('canvas').getContext?.('2d') ?? null, seen = new Map<string, number>();
    if (g) g.font = getComputedStyle(table).font;
    const wide = (h: string) => { const x = textOf(h); let n = seen.get(x); if (n === undefined) { n = g ? g.measureText(x).width : x.length; seen.set(x, n) } return n };
    const best = live.map(() => [] as { h: string; n: number }[]);
    for (const r of cand) live.forEach(({ c }, j) => { const h = c.html(r), n = wide(h), t = best[j]; if (t.length < 3 || n > t[t.length - 1].n) { t.push({ h, n }); t.sort((x, y) => y.n - x.n); if (t.length > 3) t.pop() } });
    // a header's room: its label (on one line, on two, down to its longest word) and its padding, in whose right part the
    // sort mark stands (T9), so neither the label nor the mark is ever cut
    /** the table laid out at a density (the check of 2026-12-23, KNOWN SLOP KS-01, KS-40: the Foreign card cut its last column at
        1280 px and showed uneven gaps up to 1600): 0 the page's own type, 1 smaller heads, 2 smaller figures too, 3 narrow
        paddings too (a phone; the sort mark without its rank, which the note names), 4 figures without their "Rp" */
    const at = (dense: 0 | 1 | 2 | 3 | 4, infs: boolean) => {
    DENSE.forEach((c, i) => table.classList.toggle(c, dense > i)); table.classList.toggle('lr', !live[1]?.c.l);
    const dc = DENSE.filter((_, i) => dense > i).join(' ') + (live[1]?.c.l ? '' : ' lr');
    const box = document.createElement('div');
    box.className = 'tfit'; box.setAttribute('aria-hidden', 'true');
    box.innerHTML = `<table class="tbl lbt ${dc}"><thead><tr>${live.map(({ c }) => `<th class="sort${c.l ? ' l' : ''}${c.gp ? ' gpl' : ''}"><span class="mp">${esc(c.label)}</span><span class="mw">${esc(c.label)}</span>${c.info ? `<span class="mi">${INFO(c.label, c.info)}</span>` : ''}${split(c.label).map(([a, b]) => `<span class="mp">${esc(a)}</span><span class="mp">${esc(b)}</span>`).join('')}</th>`).join('')}</tr></thead></table>`
      + `<table class="tbl lbt ${dc}"><tbody>${[0, 1, 2].map(k => `<tr>${best.map(t => (t.length ? (t[k] ?? t[0]).h : '<td></td>')).join('')}</tr>`).join('')}</tbody></table>`;
    host.appendChild(box);
    const sw = (e: Element) => e.getBoundingClientRect().width;
    const B = [...box.children[1].querySelectorAll('tr:first-child > td')].map(x => Math.ceil(sw(x))), H: number[] = [], Hm: number[] = [], H2: number[] = [], I: number[] = [];
    const ths = [...box.children[0].querySelectorAll('th')], mk = 0;   // T9: the mark stands in the cell's right padding
    ths.forEach((th, j) => {
      const cs = getComputedStyle(th), inf = th.querySelector('.mi .inf'), pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + mk + (I[j] = inf ? Math.ceil(sw(inf)) + 4 : 0), mp = [...th.querySelectorAll('.mp:not(.mk)')].map(sw);
      let two = Infinity; for (let k = 1; k + 1 < mp.length; k += 2) two = Math.min(two, Math.max(mp[k], mp[k + 1]));
      H[j] = Math.ceil(mp[0] + pad); Hm[j] = Math.ceil(sw(th.querySelector('.mw') as Element) + pad); H2[j] = Number.isFinite(two) ? Math.ceil(two + pad) + (j ? (dense >= 3 ? 2 : 5) : 0) : H[j];   // 5 (2 at the smallest type): a wrapped head's left room (th.wr)
    });
    box.remove();
    table.style.setProperty('--mk', `${mk}px`);
    if (!H.some(x => x > 0) || B.length !== live.length) return null;      // not laid out (hidden): the widths stay as specified
    /* UI_TABLES_LAYOUT T1 (EXEC-REFINE-23DEC D18, the user 2026-12-23: "jarak antara kolom harus rapi"): the width left over
       goes into the gaps, equal in a typical row (each column's median text width, read from the rows drawn). A head on one
       line can be so much wider than its figures that the gaps cannot be equal: then the heads take two lines where they
       have a space. D16: the ⓘ of the heads show where the table holds them all, else the panel's title carries the terms */
    const cols = table.querySelectorAll<HTMLElement>('col'), heads = table.querySelectorAll<HTMLElement>('thead th'), avail = tw.clientWidth;
    table.style.setProperty('--gp', '0px');
    // a figure's head with an ⓘ: the text ends on its figures' edge (KS-40), so the figures leave the ⓘ's room at their right (`hi`)
    const hasInf = I.some(x => x > 0), hang = live.map(({ c }, j) => (c.info && !c.l ? I[j] : 0));
    if (hang.some(x => x > 0)) table.classList.add('noinf');       // the paddings below are read without it, `lay` adds it
    const drawnRows = [...tb.querySelectorAll('tr[data-t]')] as HTMLTableRowElement[], cs = live.map(({ i }) => getComputedStyle(drawnRows[0]?.cells[i] ?? heads[i]));
    const pl = cs.map(c => parseFloat(c.paddingLeft) || 0), pr = cs.map(c => parseFloat(c.paddingRight) || 0), left = live.map(({ c }) => !!c.l), med = live.map(({ i }) => median(drawnRows.map(r => cellText(r.cells[i]))));
    const lay = (inf: boolean, two: boolean) => {
      const h = live.map((_, j) => (inf ? 0 : -I[j])), one = H.map((x, j) => x + h[j] + 1), h2 = H2.map((x, j) => x + h[j] + 1);
      const { w } = fitCols(live.map(({ c }, j) => ({ spec: c.w, head: two ? h2[j] : one[j], headTwo: h2[j], headMin: Hm[j] + h[j] + 1, body: B[j] + 1 + (inf ? hang[j] : 0), cut: c.cut })), avail);
      const sum = w.reduce((q, x) => q + x, 0), R1 = pr.map((x, j) => x + (inf ? hang[j] : 0)), sp = gapSpread(w, med, left, Math.max(0, avail - sum), pl, R1), W1 = w.map((x, j) => x + sp.extra[j]), P1 = pl.map((x, j) => x + sp.pad[j]);
      const g = W1.slice(1).map((_, k) => gapAt(W1, med, left, k, P1, R1));
      return { inf, sum, W1, pad: Math.max(0, ...sp.pad), over: sum > avail + 0.5, spread: g.length ? Math.max(...g) - Math.min(...g) : 0, wrap: W1.map((x, j) => x < one[j] - 0.5) };
    };
      return (infs ? (hasInf ? [lay(true, false), lay(true, true)] : []) : [lay(false, false), lay(false, true)]).map(t => ({ ...t, dense, hasInf, I, heads, cols }));
    };
    // the first layout that shows every column whole with equal gaps: with the heads' ⓘ first (D16), then without, then smaller
    // figures; else the evenest whole one; else the narrowest, which scrolls sideways
    const all: NonNullable<ReturnType<typeof at>> = []; let l: typeof all[number] | undefined;
    for (const [d, i] of [[0, true], [1, true], [0, false], [1, false], [2, false], [3, false], [4, false]] as const) {
      if (d && host.closest('.fw') && all.some(x => !x.over)) break;        // a window has room: its type stays the page's
      const t = at(d, i); if (!t) return;
      if ((l = t.find(x => !x.over && x.spread <= 1.5))) break;
      all.push(...t);
    }
    l ??= all.filter(t => !t.over).sort((a, b) => a.spread - b.spread)[0] ?? all.sort((a, b) => a.sum - b.sum)[0];
    const { heads, cols, hasInf, dense } = l;
    DENSE.forEach((c, i) => table.classList.toggle(c, dense > i));
    if (hasInf) table.style.setProperty('--inf', `${Math.max(...l.I)}px`);
    live.forEach(({ i }, j) => { cols[i].style.width = `${l.W1[j].toFixed(2)}px`; heads[i].classList.toggle('wr', l.wrap[j]) });
    table.style.setProperty('--gp', `${l.pad.toFixed(2)}px`);      // the one text column after a figure (`gpl`)
    table.style.minWidth = `${l.sum}px`;
    table.toggleAttribute('data-tight', l.over || l.spread > 1.5);       // no room for equal gaps: the columns are as narrow as their widest cells
    if (hasInf) { table.classList.toggle('noinf', !l.inf); o.onInfo?.(l.inf) }
    cue();
  }
  const view: Live = {
    el: host,
    update(next, fits = true) { if (next) rows = next as R[]; order(); drawn = [0, 0]; paint(true); if (!fits) return; if (next) fit(); fitRows() },
    select(reveal = false) {
      const t = selT(); tb.querySelectorAll('tr[data-t]').forEach(tr => { const on = (tr as HTMLElement).dataset.t === t; tr.classList.toggle('on', on); if (on) tr.setAttribute('aria-selected', 'true'); else tr.removeAttribute('aria-selected') });
      if (!reveal || t === null || tw.scrollHeight <= tw.clientHeight + 1) return;
      const i = shown.findIndex(r => o.key(r) === t); if (i < 0) return;
      const head = (table.querySelector('thead') as HTMLElement | null)?.offsetHeight ?? 0, to = revealTop(i, rh, head, tw.scrollTop, tw.clientHeight);
      // a short way glides, a long one (more than two boxes) jumps (T5)
      if (to !== tw.scrollTop) tw.scrollTo({ top: to, behavior: Math.abs(to - tw.scrollTop) > 2 * tw.clientHeight ? 'auto' : 'smooth' });
    },
    scrolled(from) { paint(); if (from === tw) cue() },
  };
  // a click starts from the order shown: a header of the table's own order reverses it, another header sorts by itself
  const sortBy = (th: HTMLElement) => { const c = colOf(th.dataset.k as string); if (!c) return; const ks = keys(), from = ks.length ? ks : (o.base ?? []).some(x => x.k === c.k) ? o.base! : o.baseAt === c.k ? [{ k: c.k, dir: -1 as const }] : []; S.sorts.set(o.id, sortClick(from, c.k, !!c.text)); order(); paint(true); fitRows() };
  if (o.noteIn && !(o.noteIn as HTMLElement & { _clr?: boolean })._clr) { (o.noteIn as HTMLElement & { _clr?: boolean })._clr = true; o.noteIn.addEventListener('click', e => { if ((e.target as HTMLElement).closest('[data-clr]')) { S.sorts.delete(o.id); order(); paint(true); fitRows() } }) }
  host.addEventListener('click', e => {
    const t = e.target as HTMLElement;
    if (t.closest('[data-clr]')) { S.sorts.delete(o.id); order(); paint(true); fitRows(); return }
    if (t.closest('.inf')) return;                                        // D16: a tap on the ⓘ reads it (app.ts), never sorts
    const th = t.closest('th.sort[data-k]') as HTMLElement | null; if (th) { sortBy(th); return }
    const tr = t.closest('tr[data-t]') as HTMLElement | null; if (tr) (o.pick ?? onPick)(tr.dataset.t as string);
  });
  host.addEventListener('keydown', e => {
    const t = e.target as HTMLElement;
    if (e.key === 'Tab') {
      // C1207-D04: Tab from the last (Shift+Tab from the first) drawn row draws the next (previous) rows first, so the
      // focus moves on to them instead of leaving the table or the window's Tab cycle wrapping before the table's end
      if (t.parentElement !== tb || t.dataset.i === undefined) return;
      const g = tabGrow(+t.dataset.i, drawn, shown.length, e.shiftKey);
      if (g) draw(g[0], g[1], false);
      return;
    }
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const th = t.closest('th.sort[data-k]') as HTMLElement | null;
    if (th) { e.preventDefault(); sortBy(th); (host.querySelector(`th[data-k="${th.dataset.k}"]`) as HTMLElement)?.focus(); return }
    const tr = t.closest('tr[data-t]') as HTMLElement | null;
    if (tr) { e.preventDefault(); const k = tr.dataset.t as string, i = tr.dataset.i; (o.pick ?? onPick)(k); if (!tr.isConnected) tb.querySelector<HTMLElement>(`tr[data-i="${i}"]`)?.focus() }
  });
  order(); paint(true); fit(); fitRows();
  if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(() => { if (host.isConnected && TABLES.get(host) === view) { fit(); fitRows() } });
  // the box's room changes with the window or the page (a resize, Enlarge table): whole rows again, once per frame
  if (typeof ResizeObserver !== 'undefined') { let raf = 0, last = -1, lw = host.getBoundingClientRect().width, tm = 0; const ro = new ResizeObserver(() => { const { height: h, width: bw } = host.getBoundingClientRect();
    if (Math.abs(bw - lw) > 0.5) { lw = bw; clearTimeout(tm); tm = window.setTimeout(() => { if (host.isConnected && TABLES.get(host) === view) fit() }, 120) }   // T1 again once a new width rests (KS-05)
    if (Math.abs(h - last) < 0.01) return; last = h; cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if (!host.isConnected) { ro.disconnect(); return } if (TABLES.get(host) === view) fitRows() }) }); ro.observe(host) }
  TABLES.set(host, view);
  return view;
}
