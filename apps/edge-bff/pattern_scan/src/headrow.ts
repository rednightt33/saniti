/* CP77 (the user 2026-12-18: "Diperbaiki sekarang"; KNOWN SLOP KS-36, UI_TABLES_LAYOUT L9): a card's title row (its title, a
   grey note such as the dates or the count, and its buttons at the right) breaks only between whole groups, its lines from
   one left edge. One line when they fit; else the title and its buttons on the first line and the note under them (`two`);
   else the title, the note and the buttons each on a line of its own (`stack`). Before, the buttons went alone to the right
   of a line of their own (the chart's "Open in Terminal" at 1152 px and on a phone, the heatmap's "Expand all" at a 1152 px
   screen). The CSS is pattern_scan.css `.ph.two`, `.ph.stack`. */
const box = (e: Element) => e.getBoundingClientRect();
/** a and b share a line (their boxes overlap down the page) */
const beside = (a: Element, b: Element) => box(b).top < box(a).bottom - 1 && box(a).top < box(b).bottom - 1;
/** an element's parts on one line (a title made of parts wraps inside itself when its room is short) */
const oneLine = (e: Element) => { const k = [...e.children].map(box).filter(q => q.width); return !k.length || k.every(q => q.top < k[0].bottom - 1) };

export function headRow(ph: HTMLElement) {
  const title = ph.querySelector(':scope > b'), note = ph.querySelector(':scope > .n'), acts = ph.querySelector(':scope > .acts');
  ph.classList.remove('two', 'stack');
  if (!title || !acts || !ph.clientWidth || !(acts as HTMLElement).offsetWidth) return;
  const shown = !!note?.textContent;
  if (beside(title, acts) && (!shown || beside(title, note as Element)) && oneLine(title)) return;
  ph.classList.add('two');
  if (beside(title, acts) && oneLine(title)) return;
  ph.classList.replace('two', 'stack');
}
/** headRow again when the row's width changes (its height follows the layout chosen, so only the width is watched) */
export function watchHeadRow(ph: HTMLElement) {
  if (typeof ResizeObserver === 'undefined') return;
  let w0 = 0;
  new ResizeObserver(() => { if (ph.clientWidth !== w0) { w0 = ph.clientWidth; headRow(ph) } }).observe(ph);
}
