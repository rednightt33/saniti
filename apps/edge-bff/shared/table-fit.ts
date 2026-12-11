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

/** the rows a list of height h shows and the height of each: k whole rows of natural height `row` under a header `head`,
    stretched to fill h (at most 1.5x); `n` the rows it holds */
export function rowFit(h: number, head: number, row: number, n: number): { k: number; rh: number; height: number } {
  const k = Math.max(1, Math.min(Math.max(1, n), Math.floor((h - head) / row)));
  const rh = Math.min(row * 1.5, Math.max(row, (h - head) / k));
  return { k, rh, height: head + rh * k };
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
const textW = (c: Element) => { const g = document.createRange(); g.selectNodeContents(c); return g.getBoundingClientRect().width };

/** sets a table's column widths (a colgroup) for equal gaps in its container's width */
export function equalGaps(table: HTMLTableElement): void {
  table.querySelector(':scope > colgroup')?.remove();
  table.style.tableLayout = 'auto'; table.style.width = 'auto';
  const head = table.rows[0]; if (!head) return;
  const n = head.cells.length, box = [...head.cells].map(c => c.getBoundingClientRect().width);
  const rows = [...(table.tBodies[0]?.rows || [])].filter(r => r.cells.length === n);
  const med = [...Array(n)].map((_, c) => median(rows.map(r => textW(r.cells[c]))));
  const max = [...Array(n)].map((_, c) => Math.max(textW(head.cells[c]), ...rows.map(r => textW(r.cells[c]))));
  const W = (table.parentElement as HTMLElement).clientWidth, free = Math.max(0, W - box.reduce((a, b) => a + b, 0));
  const extra = gapExtras(med, max, free);
  const cg = document.createElement('colgroup');
  cg.innerHTML = box.map((w, c) => `<col style="width:${(w + extra[c]).toFixed(2)}px">`).join('');
  table.prepend(cg); table.style.tableLayout = 'fixed'; table.style.width = '100%';
}

/** the natural heights of a scrolling list (`sc` holds one table): a body row, the header, the number of rows, and the
    list box's own frame (its borders: EXEC-IR-TIDY, a bordered list cut its last row by 1 px when they were left out) */
export function listMetrics(sc: HTMLElement): { row: number; head: number; n: number; fr: number } {
  const trs = [...sc.querySelectorAll('tbody tr')] as HTMLElement[];
  trs.forEach(r => (r.style.height = ''));
  const cs = getComputedStyle(sc), fr = (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.borderBottomWidth) || 0);
  return { row: trs[0] ? trs[0].offsetHeight : 24, head: (sc.querySelector('thead') as HTMLElement | null)?.offsetHeight || 0, n: trs.length, fr };
}

/** a scrolling list `sc` of height h: whole rows, each stretched to fill h */
export function fillList(sc: HTMLElement, h: number): void {
  const m = listMetrics(sc), f = rowFit(h - m.fr, m.head, m.row, m.n);
  sc.querySelectorAll('tbody tr').forEach(r => ((r as HTMLElement).style.height = f.rh.toFixed(2) + 'px'));
  sc.style.maxHeight = 'none'; sc.style.height = (f.height + m.fr).toFixed(2) + 'px';
}

/** lists that share `avail` pixels beside a chart */
export function shareLists(lists: HTMLElement[], avail: number): void {
  const ms = lists.map(listMetrics), hs = shareHeights(ms.map(m => m.head + m.n * m.row + m.fr), avail);
  lists.forEach((sc, i) => fillList(sc, hs[i]));
}

/** a list of at most `k` whole rows (a narrow layout, the lists stacked) */
export function capList(sc: HTMLElement, k: number): void {
  const m = listMetrics(sc); fillList(sc, m.head + Math.min(k, Math.max(1, m.n)) * m.row + m.fr);
}

/** scrolls list `sc` by whole rows so that row `i` sits `above` rows under the header (smooth) */
export function scrollToRow(sc: HTMLElement, i: number, above = 2): void {
  const trs = [...sc.querySelectorAll('tbody tr')] as HTMLElement[]; if (!trs[i]) return;
  const rh = trs[0].getBoundingClientRect().height, head = (sc.querySelector('thead') as HTMLElement | null)?.offsetHeight || 0;
  const vis = Math.max(1, Math.round((sc.clientHeight - head) / rh));
  sc.scrollTo({ top: Math.max(0, Math.min(trs.length - vis, i - above)) * rh, behavior: 'smooth' });
}
