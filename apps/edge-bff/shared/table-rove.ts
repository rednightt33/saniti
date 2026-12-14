/* One Tab stop per table (UD238 A, the user 2026-12-14: "4A", on every EDGE page; SECTOR-QA-20261214 G-11: a window's 70
   stock rows were 70 Tab stops before its search or splitter).

   A table whose body rows take the focus (a <tr> with a tabindex, as every EDGE list writes them) is one stop in the Tab
   order: Tab enters it on its current row (the row the focus was on last, else its first), the next Tab leaves it; the
   arrow keys move between its rows (↑ ↓; Home and End its first and last; Page Up and Page Down by the rows in view). A list
   that draws only the rows in view (a windowed list) is scrolled so it draws the next one. A page's own keys come first: a
   key the page already handled (its handler called preventDefault) is left alone, and Enter, Space and clicks stay the
   page's.

   How: the rows keep the tabindex their page writes ("0"); when the focus enters a row, and again just before a Tab leaves
   one, the other rows of its body get tabindex -1 (marked data-rove, so they still count as rows); a drawing that writes the
   rows anew gives them "0" again until the next focus. Every page entry imports this module (tests/test_table_rove.py), as
   it imports shared/focus-modality.ts. It stores nothing. */

const ROW = 'tr[tabindex="0"], tr[data-rove]';
/** the body (tbody) a focusable row belongs to, or null */
export const bodyOf = (el: Element | null): HTMLTableSectionElement | null => {
  const tr = el?.closest?.('tr') as HTMLTableRowElement | null;
  if (!tr || el !== tr || !tr.parentElement || tr.parentElement.tagName !== 'TBODY') return null;
  return tr.matches(ROW) ? (tr.parentElement as HTMLTableSectionElement) : null;
};
/** the rows of a body that take the focus, in order (hidden ones left out) */
export const rowsOf = (tb: Element): HTMLElement[] =>
  [...tb.querySelectorAll<HTMLElement>(`:scope > :is(${ROW})`)].filter(r => !r.hidden && r.getClientRects().length > 0);
/** makes `cur` the body's one Tab stop */
export function rove(tb: Element, cur: HTMLElement) {
  for (const r of tb.querySelectorAll<HTMLElement>(`:scope > :is(${ROW})`)) {
    if (r === cur) { if (r.getAttribute('tabindex') !== '0') r.setAttribute('tabindex', '0'); r.removeAttribute('data-rove') }
    else if (r.getAttribute('tabindex') !== '-1') { r.setAttribute('tabindex', '-1'); r.setAttribute('data-rove', '') }
  }
}
const last = new WeakMap<Element, HTMLElement>();
const scroller = (el: Element): HTMLElement | null => {
  for (let p = el.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowY; if ((o === 'auto' || o === 'scroll') && p.scrollHeight > p.clientHeight + 1) return p }
  return null;
};
const go = (tb: Element, to: HTMLElement) => { rove(tb, to); to.focus({ preventScroll: true }); to.scrollIntoView({ block: 'nearest' }); last.set(tb, to) };

/** the step of a key, in rows (Infinity: to the end), or null for a key this module does not move by */
export function stepOf(key: string, page: number): number | null {
  return ({ ArrowDown: 1, ArrowUp: -1, PageDown: page, PageUp: -page, Home: -Infinity, End: Infinity } as Record<string, number>)[key] ?? null;
}

export function trackTableRove(win: Window): () => void {
  const doc = win.document;
  let tabbing = false;
  const focusin = (e: FocusEvent) => {
    const t = e.target as HTMLElement, tb = bodyOf(t); if (!tb) return;
    // entered by Tab from outside the body: the row the focus was on last, when it is still drawn (a click keeps its row)
    const from = e.relatedTarget as Element | null, back = last.get(tb);
    if (tabbing && back && back !== t && back.isConnected && back.parentElement === tb && !(from && tb.contains(from)) && rowsOf(tb).includes(back)) { go(tb, back); return }
    rove(tb, t); last.set(tb, t);
  };
  // in the capture phase, before a page's or a window's own Tab handling reads which elements take the focus
  const tab = (e: KeyboardEvent) => {
    tabbing = e.key === 'Tab';
    if (!tabbing) return;
    const t = e.target as HTMLElement, tb = bodyOf(t); if (tb) rove(tb, t);   // the next Tab leaves the table
  };
  const point = () => { tabbing = false };
  const keydown = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement, tb = bodyOf(t); if (!tb || e.key === 'Tab') return;
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    const rows = rowsOf(tb), i = rows.indexOf(t); if (i < 0) return;
    const sc = scroller(tb), page = Math.max(1, Math.floor((sc ? sc.clientHeight : win.innerHeight) / Math.max(1, t.offsetHeight)) - 1);
    const step = stepOf(e.key, page); if (step == null) return;
    e.preventDefault();
    const j = Math.max(0, Math.min(rows.length - 1, i + (Number.isFinite(step) ? step : step > 0 ? rows.length : -rows.length)));
    const atEdge = (step > 0 && i + step > rows.length - 1) || (step < 0 && i + step < 0);
    if (j !== i && !(atEdge && sc)) { go(tb, rows[j]); return }
    // a windowed list: scroll so it draws the rows beyond, then move (its drawing keeps the rows it shows: shared morph, xv.ts)
    if (!sc) { if (j !== i) go(tb, rows[j]); return }
    const before = sc.scrollTop;
    sc.scrollTop = !Number.isFinite(step) ? (step > 0 ? sc.scrollHeight : 0) : before + (step > 0 ? 1 : -1) * Math.max(t.offsetHeight, Math.abs(step) * t.offsetHeight);
    if (sc.scrollTop === before) { if (j !== i) go(tb, rows[j]); return }
    win.requestAnimationFrame(() => win.requestAnimationFrame(() => {
      const now = rowsOf(tb), k = now.indexOf(t);
      const to = !Number.isFinite(step) ? now[step > 0 ? now.length - 1 : 0] : k >= 0 ? now[Math.max(0, Math.min(now.length - 1, k + step))] : now[step > 0 ? now.length - 1 : 0];
      if (to) go(tb, to);
    }));
  };
  doc.addEventListener('focusin', focusin);
  doc.addEventListener('keydown', tab, true);
  doc.addEventListener('pointerdown', point, true);
  doc.addEventListener('keydown', keydown);
  return () => { doc.removeEventListener('focusin', focusin); doc.removeEventListener('keydown', tab, true); doc.removeEventListener('pointerdown', point, true); doc.removeEventListener('keydown', keydown) };
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') trackTableRove(window);
