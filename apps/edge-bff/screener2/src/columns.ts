/* UI_TABLES_LAYOUT T1 on the results table (the user 2026-12-24: the gap after "Stock" far too wide): the width the box
   has left over goes into the gaps from the Stock column on, so a typical row shows the same gap between every two
   columns. The tick and star columns keep their own width. A long company name is shortened ("…") where it alone would
   keep the gap after "Stock" wider than the others. The arithmetic is EDGE's (apps/edge-bff/shared/table-fit.ts). */
import { gapAt, gapSpread, median } from '../../shared/table-fit.ts';

const KEEP = 2;   // the tick box and the star
/** the width a reader sees in a cell: from the first to the last mark drawn (a text, a logo, a square). The stock cell is a
    grid as wide as its column, so the width of its box says nothing about its text */
function seen(cell: HTMLElement) {
  let a = Infinity, z = -Infinity;
  const add = (r: DOMRect, clip: DOMRect) => { if (!r.width) return; a = Math.min(a, Math.max(r.left, clip.left)); z = Math.max(z, Math.min(r.right, clip.right)) };
  const g = document.createRange(), walk = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    if (n.nodeType === 3) { if (!n.textContent!.trim()) continue; g.selectNodeContents(n); add(g.getBoundingClientRect(), n.parentElement!.getBoundingClientRect()) }
    else if (!(n as Element).firstChild || (n as Element).classList.contains('logo')) { const r = (n as Element).getBoundingClientRect(); add(r, r) }
  }
  return z > a ? z - a : 0;
}
const NAME_MIN = 84, NAME_READ = 110, known = new WeakMap<HTMLElement, { key: string; sub: string }>();
/** returns how far apart the widest and the narrowest gap are, in px; Infinity when the table is wider than its box */
export function equalColumns(table: HTMLTableElement | null): number {
  let uneven = 0; if (!table?.tHead) return uneven;
  const head = table.tHead.rows[0], n = head.cells.length, rows = [...table.tBodies[0].rows].filter(r => r.cells.length === n), box = table.parentElement as HTMLElement;
  // a column that gave way is there without a box (page.ts): it takes no part
  const cols = [...Array(n - KEEP).keys()].map(i => i + KEEP).filter(i => head.cells[i].getClientRects().length), names = [...table.querySelectorAll<HTMLElement>('.sub')];
  // the names' width found before for this box and these columns is where it starts: a sort or another page costs one measure
  const key = `${box.clientWidth} ${cols.map(i => head.cells[i].dataset.ck).join()}`, was = known.get(box); if (was?.key === key && was.sub) table.style.setProperty('--sub', was.sub); else table.style.removeProperty('--sub');
  const measure = () => [...head.cells].map(c => c.getBoundingClientRect().width);
  for (let pass = 0; ; pass++) {
    table.querySelector(':scope > colgroup')?.remove();
    for (const c of table.querySelectorAll<HTMLElement>('th,td')) c.style.paddingLeft = '';
    for (const b of table.querySelectorAll<HTMLElement>('th.cc>button:last-child')) b.style.maxWidth = '';
    // every column at its narrowest first: a figure on one line, a head broken at a space where it is wider than its figures
    table.style.tableLayout = 'auto'; table.style.width = '1px';
    const w = measure(), free = box.clientWidth - w.reduce((a, b) => a + b, 0), widest = Math.max(0, ...names.map(x => x.getBoundingClientRect().width));
    const shorten = (by: number) => { if (pass > 2 || widest <= NAME_MIN || by < 1) return false; table.style.setProperty('--sub', Math.max(NAME_MIN, Math.floor(widest - by)) + 'px'); return true };
    if (!rows.length) { table.style.width = ''; break }
    // too narrow: the names give way only where that saves the sideways scroll; else they stay whole and the table scrolls
    if (free <= 0) { if (-free <= widest - NAME_MIN && shorten(-free)) continue; table.style.width = ''; uneven = Infinity; break }
    // the usual width of a figure: 40 rows of the page tell it as well as 100, at less than half the cost
    const some = rows.filter((_, i) => i % Math.ceil(rows.length / 40) === 0), med = cols.map(c => median(some.map(r => seen(r.cells[c])))), css = (c: number) => getComputedStyle(rows[0].cells[c]);
    const left = cols.map(c => css(c).textAlign === 'left' || css(c).textAlign === 'start');
    const pl = cols.map(c => parseFloat(css(c).paddingLeft)), pr = cols.map(c => parseFloat(css(c).paddingRight));
    const at = cols.map(c => w[c]), { extra, pad } = gapSpread(at, med, left, free, pl, pr);
    const fit = at.map((x, i) => x + extra[i]), gap = (g: number) => gapAt(fit, med, left, g, pl.map((p, i) => p + pad[i]), pr);
    if (shorten(gap(0) - gap(1))) continue;
    // a table with little room: the names give what the narrower gaps lack, where they stay readable after it
    const gaps = cols.slice(1).map((_, i) => gap(i)), most = Math.max(...gaps), lack = gaps.reduce((a, g) => a + most - g, 0); uneven = most - Math.min(...gaps);
    if (uneven > 1.5 && widest - lack >= NAME_READ && shorten(lack)) continue;
    pad.forEach((p, i) => { if (p) for (const r of [head, ...rows]) { const cell = r.cells[cols[i]]; cell.style.paddingLeft = parseFloat(getComputedStyle(cell).paddingLeft) + p + 'px' } });
    cols.forEach((c, i) => { w[c] = fit[i] });
    const cg = document.createElement('colgroup');
    cg.innerHTML = w.map((x, i) => i < KEEP || cols.includes(i) ? `<col style="width:${x.toFixed(2)}px">` : '').join('');
    table.prepend(cg); table.style.tableLayout = 'fixed'; table.style.width = '100%';
    break;
  }
  known.set(box, { key, sub: table.style.getPropertyValue('--sub') });
  // a condition's head keeps to the room its gear leaves, and breaks there
  for (const th of head.querySelectorAll<HTMLElement>('th.cc')) {
    const hv = th.querySelector<HTMLElement>('.hv'), name = th.querySelector<HTMLElement>(':scope>button:last-child'); if (!hv || !name || hv === name) continue;
    const c = getComputedStyle(th), g = getComputedStyle(hv);
    name.style.maxWidth = Math.floor(th.getBoundingClientRect().width - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight) - hv.offsetWidth - parseFloat(g.marginLeft) - parseFloat(g.marginRight)) + 'px';
  }
  return uneven;
}
