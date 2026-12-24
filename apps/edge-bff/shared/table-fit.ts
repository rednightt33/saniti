/* UI_TABLES_LAYOUT.md (EXEC-UD188-PANELS, the user 2026-12-10: "kenapa gap kolom di kotak ini tidak sama?", "nggak mau ada
   blank space", "Institutional 5, retail 5. Tapi bisa di scroll down each"): the measured table rules of every EDGE page.
   1. Equal gaps: a table's first column (a name) reads from the left, the others (figures) from the right; every column is
      at least as wide as its widest cell, and the free width goes into the gaps so that a typical row (each column's median
      text width) shows the same gap between every two columns.
   2. Whole rows: a list that scrolls shows whole rows only; no row is cut at its foot.
   3. No blank space: lists that sit beside a chart share the chart's height; their rows grow (at most 1.5x) to fill it.
   The arithmetic is pure (the tests read it); the DOM helpers measure the rendered table and apply it. */

/** the extra width of each column (pixels) that makes the gaps of a typical row equal: `box` the columns' natural widths
    (their widest cell), `med` and `max` each column's median and widest text width, `free` the width left over. Column 0 is
    left-aligned, the others right-aligned: the gap between column c and c + 1 is (column 0 only: its slack max - med) +
    the slack of column c + 1 + its extra. Whatever cannot even the gaps out goes to the last column. */
export function gapExtras(med: number[], max: number[], free: number): number[] {
  const n = med.length, extra = Array(n).fill(0) as number[];
  if (n < 2 || free <= 0) return extra;
  if (n === 2) { extra[1] = free; return extra }
  const d = max.map((m, c) => Math.max(0, m - med[c]));
  const base = [...Array(n - 1)].map((_, c) => (c === 0 ? d[0] : 0) + d[c + 1]);
  const target = (free + base.reduce((a, b) => a + b, 0)) / (n - 1);
  let left = free;
  for (let c = 0; c < n - 1; c++) { const e = Math.max(0, Math.min(left, target - base[c])); extra[c + 1] = e; left -= e }
  extra[n - 1] += left;
  return extra;
}

/** UI_TABLES_LAYOUT T1 (section 3, the Sector windows' arithmetic, sector/src/xv.ts until EXEC-CHART-PATTERNS F3) for a table whose text columns read from the left and whose figures read from the right: the extra
    width of each column that makes the gaps of a typical row equal. A left-aligned column's slack is on its right (it
    widens the gap after it), a right-aligned one's on its left (the gap before it); `w` the columns' widths, `med` each
    column's median text width, `left` its alignment, `free` the width left over. A gap no column can widen (a figure
    followed by a text) keeps its padding; whatever cannot even the gaps out goes to the last column. */
export function gapExtrasLR(w: number[], med: number[], left: boolean[], free: number, pl: number[] = [], pr: number[] = []): number[] { return gapSpread(w, med, left, free, pl, pr, false).extra }
/** the same arithmetic, with `pads`: a text column after a figure is widened too, by room on its left (`pad`, added to the
    cell's left padding and part of `extra`), so that every gap of a typical row is equal (EXEC-REFINE-23DEC D18, the user
    2026-12-23: "jarak antara kolom foreign net regular dengan total dan direction tidak sama") */
export function gapSpread(w: number[], med: number[], left: boolean[], free: number, pl: number[] = [], pr: number[] = [], pads = true): { extra: number[]; pad: number[] } {
  const n = w.length, extra = Array(n).fill(0) as number[], pad = Array(n).fill(0) as number[];
  if (n < 2 || free <= 0) { if (n) extra[n - 1] = Math.max(0, free); return { extra, pad } }
  const byPad = (g: number) => pads && left[g + 1] && !left[g];
  const own = (g: number) => (!left[g + 1] ? g + 1 : left[g] ? g : byPad(g) ? g + 1 : -1);  // the column that widens gap g
  const G = [...Array(n - 1).keys()].filter(g => own(g) >= 0), base = G.map(g => gapAt(w, med, left, g, pl, pr));
  if (!G.length) { extra[n - 1] = free; return { extra, pad } }
  // water-filling: the level T at which the gaps below it take up `free`
  const srt = [...base].sort((a, b) => a - b); let T = srt[0], left2 = free;
  for (let i = 0; i < srt.length; i++) { const next = i + 1 < srt.length ? srt[i + 1] : Infinity, cost = (next - srt[i]) * (i + 1);
    if (cost >= left2) { T = srt[i] + left2 / (i + 1); left2 = 0; break } left2 -= cost; T = next }
  G.forEach((g, i) => { const e = Math.max(0, T - base[i]); extra[own(g)] += e; if (byPad(g)) pad[g + 1] += e });
  const used = extra.reduce((q, v) => q + v, 0); if (free - used > 0.01) extra[n - 1] += free - used;
  return { extra, pad };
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
/** the browser lays boxes out on a grid of 1/64 px: a height between two of its steps is laid at the lower one, so k rows of
    a height off the grid add up to less than k times it, and a list cut to k times it showed a sliver of the next row
    (EXEC-TERMINAL-REFINE R28, KNOWN SLOP KS-03) */
export const LAYOUT_STEP = 1 / 64;
export const onGrid = (v: number) => Math.floor(v / LAYOUT_STEP + 1e-6) * LAYOUT_STEP;
/** the rows a list of height h shows and the height of each: k whole rows of natural height `row` under a header `head`,
    stretched to fill h (at most 1.5x) on the layout's grid; `n` the rows it holds. `first`: what the first row has over the
    others while it keeps its natural height (a border-collapse table gives it half of the header's bottom border); a
    stretched first row holds it inside its height. `height`: the k rows and the header as they are laid out (never over h) */
export function rowFit(h: number, head: number, row: number, n: number, first = 0): { k: number; rh: number; height: number } {
  const k = Math.max(1, Math.min(Math.max(1, n), Math.floor((h - head - first + 1e-6) / row)));
  let rh = Math.max(row, onGrid(Math.min(row * 1.5, (h - head) / k)));
  if (rh < row + first) rh = row;                    // too little to stretch past the first row's own extra: natural rows
  const height = head + (rh === row ? first + row * k : rh * k);
  return { k, rh, height };
}

/** heights for lists that share `avail` pixels: each gets what its rows need, the short ones first, the rest shared evenly;
    `need` each list's full height (header and every row) */
export function shareHeights(need: number[], avail: number): number[] {
  const total = need.reduce((a, b) => a + b, 0);
  if (total <= avail) return need.map(n => n + (avail - total) / need.length);
  const out: number[] = [], order = need.map((n, i) => [n, i] as [number, number]).sort((a, b) => a[0] - b[0]);
  let left = avail, rest = need.length;
  for (const [n, i] of order) { const h = Math.min(n, left / rest); out[i] = h; left -= h; rest-- }
  return out;
}

/** the median of `v` (the mean of the two middle values when their count is even; 0 when empty): a column whose rows are
    half 6 and half 7 characters wide takes the width between them, so no row's gap is off by a whole character (UD188:
    the upper middle value left half the rows 7.8 px wider apart in the Foreign × Domestic window) */
export function median(v: number[]): number {
  if (!v.length) return 0;
  const s = [...v].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/* ---- the DOM side ---- */
export const textW = (c: Element) => { const g = document.createRange(); g.selectNodeContents(c); return g.getBoundingClientRect().width };

/** sets a table's column widths (a colgroup) for equal gaps in its container's width. `o.head` the width of a head's text when
    its cell holds more (a sort mark drawn in the cell's padding, which must not move the columns: T9); `o.seen` the width a
    reader sees of a body cell that also holds something hidden (a button shown on hover: its room is part of the gap); `o.keep`
    how many last columns keep their own width (a column of × buttons is no figure: no gap of the row is evened with it) */
export function equalGaps(table: HTMLTableElement, o: { head?: (th: Element) => number; seen?: (td: Element) => number; keep?: number } = {}): void {
  const headW = o.head ?? textW, seenW = o.seen ?? textW;
  table.querySelector(':scope > colgroup')?.remove();
  table.style.tableLayout = 'auto'; table.style.width = 'auto';
  const head = table.rows[0]; if (!head) return;
  const n = head.cells.length, box = [...head.cells].map(c => c.getBoundingClientRect().width);
  const rows = [...(table.tBodies[0]?.rows || [])].filter(r => r.cells.length === n);
  const med = [...Array(n)].map((_, c) => median(rows.map(r => seenW(r.cells[c]))));
  const max = [...Array(n)].map((_, c) => Math.max(headW(head.cells[c]), ...rows.map(r => textW(r.cells[c]))));
  const at = table.parentElement as HTMLElement, cs = getComputedStyle(at), W = at.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), free = Math.max(0, W - box.reduce((a, b) => a + b, 0));
  const m = n - (o.keep ?? 0), extra = [...gapExtras(med.slice(0, m), max.slice(0, m), free), ...Array(n - m).fill(0)];
  const cg = document.createElement('colgroup');
  cg.innerHTML = box.map((w, c) => `<col style="width:${(w + extra[c]).toFixed(2)}px">`).join('');
  table.prepend(cg); table.style.tableLayout = 'fixed'; table.style.width = '100%';
}

/** how a list's rows are found and sized: `rows` the body rows (default every `tbody tr`; a list drawn in a window of its
    rows names them, its spacer rows left out), `setRow` a list that sizes its rows itself (its spacers follow): null gives
    the natural height back */
export interface ListRows { rows?: string; setRow?: (rh: number | null) => void }
const bodyRows = (sc: HTMLElement, o: ListRows) => [...sc.querySelectorAll(o.rows ?? 'tbody tr')] as HTMLElement[];
/** the natural heights of a scrolling list (`sc` holds one table), as the browser lays them out (rendered boxes: an
    offsetHeight rounds to a whole pixel, EXEC-TERMINAL-REFINE R28): a body row (the second: the first of a border-collapse
    table also holds half of the header's bottom border, `first`), the header (with the table's place in the box), the
    number of rows (`n`: `total` when the list draws only some), and the list box's own frame (its borders: EXEC-IR-TIDY, a
    bordered list cut its last row by 1 px when they were left out) */
export function listMetrics(sc: HTMLElement, o: ListRows & { total?: number } = {}): { row: number; head: number; n: number; fr: number; first: number } {
  if (o.setRow) o.setRow(null); else bodyRows(sc, o).forEach(r => (r.style.height = ''));
  const trs = bodyRows(sc, o).filter(r => r.offsetParent !== null || r.getClientRects().length > 0);
  const cs = getComputedStyle(sc), bd = (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.borderBottomWidth) || 0);
  /* a sideways scrollbar is no row's room either (UI_TABLES_LAYOUT T2; ERRORS M897: a list that scrolls both ways ended in
     its last row by the bar's height, Corporate Actions M895): the box's height less its client height and borders; under
     2 px it is rounding, not a bar */
  const sbRaw = sc.offsetHeight - sc.clientHeight - bd, fr = bd + (sbRaw >= 2 ? sbRaw : 0);
  const t = sc.querySelector('table'), th = sc.querySelector('thead') as HTMLElement | null, top = sc.getBoundingClientRect().top + sc.clientTop - sc.scrollTop;
  const at = t ? t.getBoundingClientRect().top - top : 0, hh = th ? th.getBoundingClientRect().height : 0;
  const h0 = trs[0]?.getBoundingClientRect().height ?? 24, h1 = trs[1]?.getBoundingClientRect().height ?? h0;
  return { row: h1 || 24, head: at + hh, n: o.total ?? trs.length, fr, first: Math.max(0, h0 - h1) };
}

/** a scrolling list `sc` of height h: whole rows, each stretched (at most 1.5x, on the layout's grid) to fill h; the list
    ends on the foot of its last whole row as the browser lays it out, so no sliver of the next row shows under it (R28) */
export function fillList(sc: HTMLElement, h: number, o: ListRows & { total?: number } = {}): void {
  const m = listMetrics(sc, o), f = rowFit(h - m.fr, m.head, m.row, m.n, m.first), grown = f.rh !== m.row;
  if (o.setRow) o.setRow(grown ? f.rh : null);
  else if (grown) bodyRows(sc, o).forEach(r => (r.style.height = f.rh + 'px'));
  sc.style.maxHeight = 'none'; sc.style.height = f.height + m.fr + 'px';
  // the k-th row's foot where the browser put it (a list that draws all its rows): the list ends there exactly
  const trs = o.setRow ? [] : bodyRows(sc, o).filter(r => r.getClientRects().length > 0);
  if (trs[f.k - 1] && sc.scrollTop === 0) {
    const top = sc.getBoundingClientRect().top + sc.clientTop, foot = (i: number) => trs[i].getBoundingClientRect().bottom - top;
    let end = foot(f.k - 1);
    if (end + m.fr > h + 0.01 && f.k > 1) end = foot(f.k - 2);          // never past the room: one row fewer
    if (Math.abs(end - f.height) > 0.01 && end > 0) sc.style.height = end + m.fr + 'px';
  }
}

/** a list whose room its layout gives (a flex share, a split the viewer drags; UI_TABLES_LAYOUT T2, EXEC-TERMINAL-REFINE
    R24): the room as laid out with the list's own height taken off, then whole rows in it (fillList). Again after each
    drawing and each change of the room */
export function fitList(sc: HTMLElement, o: ListRows & { total?: number } = {}): void {
  /* a box that is still moving in (a window's scale-in, `.xw`): its rendered sizes are scaled, not the layout's: fit it once
     it rests (the Leaderboard's windows measured 0.99 of their rows while they opened) */
  const moving = typeof document.getAnimations === 'function' ? document.getAnimations().filter(a => { const t = (a.effect as KeyframeEffect | null)?.target; return a.playState === 'running' && !!t && t !== sc && t.contains(sc) }) : [];
  if (moving.length) { Promise.all(moving.map(a => a.finished.catch(() => null))).then(() => { if (sc.isConnected) fitList(sc, o) }); return }
  sc.style.height = ''; sc.style.maxHeight = ''; sc.style.flex = '';
  const h = sc.getBoundingClientRect().height;
  if (!(h > 0)) return;
  // a list whose rows all fit keeps them as they are (the room under them is the window's, not the list's)
  const m = listMetrics(sc, o);
  if (m.head + m.first + m.n * m.row + m.fr <= h + 0.01) return;
  sc.style.flex = 'none';
  fillList(sc, h, o);
}

/** lists that share `avail` pixels beside a chart */
export function shareLists(lists: HTMLElement[], avail: number): void {
  const ms = lists.map(sc => listMetrics(sc)), hs = shareHeights(ms.map(m => m.head + m.first + m.n * m.row + m.fr), avail);
  lists.forEach((sc, i) => fillList(sc, hs[i]));
}

/** a list of at most `k` whole rows (a narrow layout, the lists stacked) */
export function capList(sc: HTMLElement, k: number): void {
  const m = listMetrics(sc); fillList(sc, m.head + m.first + Math.min(k, Math.max(1, m.n)) * m.row + m.fr);
}

/** scrolls list `sc` by whole rows so that row `i` sits `above` rows under the header (smooth) */
export function scrollToRow(sc: HTMLElement, i: number, above = 2): void {
  const trs = [...sc.querySelectorAll('tbody tr')] as HTMLElement[]; if (!trs[i]) return;
  const rh = trs[0].getBoundingClientRect().height, head = (sc.querySelector('thead') as HTMLElement | null)?.offsetHeight || 0;
  const vis = Math.max(1, Math.round((sc.clientHeight - head) / rh));
  sc.scrollTo({ top: Math.max(0, Math.min(trs.length - vis, i - above)) * rh, behavior: 'smooth' });
}
