/* A long answer whole, in EDGE's one expand window (UD947, the user 2026-12-27: "Ini kalau kayak gini show all 207. Dibuka mampus. Scroll ke bawah.", then "opsi ini"
   with the picture of the window): what was asked and its conditions stay above, a search and the heads that sort work on the rows, and only the rows in view are drawn
   (PAGE_PERFORMANCE.md rule 4). The conversation behind it keeps its first rows, so the next question is not hundreds of rows away. */
import { openExpandWindow } from '../../shared/expand-window.ts';
import { fitList } from '../../shared/table-fit.ts';
import { int } from '../../shared/fmt.ts';
import type { Lay } from './view.ts';

/** how wide the text of a cell is, whatever its box */
const inner = (c: HTMLElement) => { const g = document.createRange(); g.selectNodeContents(c.querySelector('.hs>span') ?? c); return g.getBoundingClientRect().width };
/* equal gaps between the columns (UI_TABLES_LAYOUT.md T1); a head stands over the middle of its figures, which keep one right edge among themselves (the user 2026-12-27:
   "Supaya middle atau align center"): what is narrower of the two gets half of the difference at its right */
const gaps = (t: HTMLTableElement, big: boolean, side: number, least = big ? 15 : 8, /** a table that is no wider than it needs: the most room between two columns */ most = 0) => { const edge = side || (big ? 16 : 12) /* room for a head's sort mark */, seen = (r: HTMLTableRowElement) => [...r.cells].filter(c => !c.hidden), rows = [...t.rows].filter(r => r.cells.length > 1 && !r.classList.contains('gx')), cols = seen(rows[0]).length, wrap = t.parentElement!; t.style.width = most ? 'max-content' /* as wide as its words, whatever room there is: a name of no width lay under the first figure */ : 'auto'; for (const r of rows) seen(r).forEach((c, i) => { c.style.paddingLeft = i ? '0' : (side || 12) + 'px'; c.style.paddingRight = '0' });
  const half = seen(rows[0]).map((c, i) => { if (!i || /\b[lr]\b/.test(c.className)) return [0, 0]; const h = inner(c), n = Math.max(0, ...rows.slice(1).map(r => inner(seen(r)[i]))); return [Math.max(0, n - h) / 2, Math.max(0, h - n) / 2] });
  const w = seen(rows[0]).map(c => c.getBoundingClientRect().width), room = (wrap.clientWidth - edge - w.reduce((a, b) => a + b, 0)) / Math.max(1, cols - 1), gap = most ? Math.min(most, Math.max(least, room)) : Math.max(least, room); rows.forEach((r, k) => seen(r).forEach((c, i) => { if (i) c.style.paddingLeft = gap + 'px'; c.style.paddingRight = (i === cols - 1 ? edge : 0) + half[i][k ? 1 : 0] + 'px' })); t.style.width = !most ? '100%' : room >= least && room <= most ? '100%' : 'max-content'; return room >= least };
/** a card as wide as its own head, which is wider than its table: the columns share what is left, and the lines of the rows reach both edges */
const fill = (t: HTMLTableElement) => { const cols = [...t.rows[0].cells].filter(c => !c.hidden).length, left = t.closest('.rt.fit') && cols > 1 ? t.parentElement!.clientWidth - t.getBoundingClientRect().width : 0; if (left < 1) return; for (const r of t.rows) if (r.cells.length > 1) [...r.cells].filter(c => !c.hidden).forEach((c, i) => { if (i) c.style.paddingLeft = parseFloat(c.style.paddingLeft) + left / (cols - 1) + 'px' }); t.style.width = '100%' };
/** a table wider than its box leaves out the columns it can spare, one by one. `side`: the room at both ends, where it is not a card's */
/** a long head in two lines ("Peaks and / bottoms"), where a narrow table has no room for it in one */
const two = (t: HTMLTableElement, on: boolean) => t.querySelectorAll<HTMLElement>('thead th:not([hidden]) .hs>span').forEach(s => { s.style.cssText = ''; const w = on ? s.offsetWidth : 0; if (w > 84 && /\S\s+\S/.test(s.textContent!)) s.style.cssText = `display:inline-block;white-space:normal;width:${Math.ceil(w / 2) + 16}px` });
/* a heatmap is a plain sheet: its columns are as wide as one another by the page's own rule (page.css .hm), and none is left out */
export const even = (e: HTMLElement, big: boolean, side = 0) => e.querySelectorAll<HTMLTableElement>('.rt table').forEach(t => { if (t.querySelector('.fx0')) { /* every column stays and so does the logo: what has no room is a swipe away (UD1013) */ const whole = gaps(t, big, side, big ? 18 : 16, 34) || !big && gaps(t, big, side, 8, 34) /* closer together, where that makes it whole */ || !gaps(t, big, side, 16, 34) && false, box = t.closest<HTMLElement>('.rt')!; t.classList.toggle('sc', !whole); if (!side) { box.classList.toggle('fit', whole && t.style.width !== '100%'); fill(t) } return } const sheet = !!t.querySelector('.ht'); t.classList.toggle('hm', sheet); if (sheet) { for (const c of t.querySelectorAll<HTMLElement>('th,td')) c.style.paddingLeft = c.style.paddingRight = ''; const n = t.rows[0].cells.length, g = document.createRange(), wide = (x: Element) => { g.selectNodeContents(x); return g.getBoundingClientRect().width }, need = Math.max(0, ...[...t.querySelectorAll('.ht, thead .fg:not(.tot) .hs > span')].map(wide)) /* the cells have their own colour and a line between them */, tot = t.rows[0].cells[n - 1].classList.contains('tot') ? 78 : need; t.style.minWidth = `${Math.max(!big && n > 6 ? 168 + (n - 2) * 58 : 0, t.rows[0].cells[0].getBoundingClientRect().width + (n - 2) * need + tot)}px` /* more columns than there is room for scroll sideways, the first one stays (page.css): at 800 pixels 21 days read "+323+283+251" (ERRORS M1648) */; return } t.querySelectorAll<HTMLElement>('[data-o]').forEach(c => { c.hidden = false }); t.classList.remove('nl', 'sc', 'st'); two(t, false); for (const o of [0, 1, 2, 3]) { if (o) t.querySelectorAll<HTMLElement>(`[data-o="${o}"]`).forEach(c => { c.hidden = true }); if (gaps(t, big, side)) return } /* closer together, then the long heads in two lines; what still has no room is a swipe away under a first column that stays: the logo is never left out (the user 2026-12-29: "jangan kau lupa logo"). The window of all rows, which scrolls down, leaves it out last of all */ if (gaps(t, big, side, 4)) return; two(t, true); if (gaps(t, big, side) || gaps(t, big, side, 4)) return; if (side) { t.classList.add('nl'); if (!gaps(t, big, side)) gaps(t, big, side, 4) } else { gaps(t, big, side, 12, 34) /* as wide as its words: a code has no width of its own (.rs1), and lay under the first figure */; t.classList.add('sc', 'st') } });

/** two tables one under the other stand on one set of columns (UI_TABLES_LAYOUT.md T1): the second takes the first one's */
export function align(e: HTMLElement): void {
  const [a, b] = [...e.querySelectorAll<HTMLTableElement>('.rt table')]; if (!a || !b) return; const from = [...a.rows].filter(r => r.cells.length > 1), w = [...from[0].cells].map(c => c.getBoundingClientRect().width);
  b.classList.toggle('nl', a.classList.contains('nl')); b.style.tableLayout = 'fixed'; [...b.rows].forEach((r, k) => [...r.cells].forEach((c, i) => { const m = from[k ? 1 : 0].cells[i]; c.hidden = m.hidden; c.style.width = w[i] + 'px'; c.style.paddingLeft = m.style.paddingLeft; c.style.paddingRight = m.style.paddingRight }));
}

const FIND = '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5L14 14"/></svg>', MORE = 8;
export interface Whole { /** a new order: the heads and the rows, and the head it came from keeps the focus */ order: (k: string) => void; wide: () => boolean }
/** `lay`: the rows found, in their order; `of`: what a row is, one and more */
export function openList(v: { title: string; sub: string; chips: (wide: boolean) => string; of: [string, string]; find: boolean; foot: string; lay: (q: string, wide: boolean) => Lay; closed: () => void }): Whole {
  const w = openExpandWindow({ title: v.title, sub: v.sub, cls: 'lw', width: 1080, height: 760, keepEsc: 'input:not(:placeholder-shown)', onResize: () => draw(), onClose: v.closed }), wide = () => w.body.clientWidth > 700;
  if (v.find) w.tools.innerHTML = `<label class="hy-s">${FIND}<input type="search" placeholder="Find a stock" aria-label="Find a stock in this list" autocomplete="off"></label>`;
  w.body.innerHTML = `<div class="lw-c"></div><div class="rt" tabindex="-1"><div class="rt-w"><table><thead></thead><tbody></tbody></table></div><p class="lw-0" hidden></p></div><div class="lw-f"><span role="status"></span><span class="lw-s"></span><span class="grow"></span>${v.foot}</div>`;
  const q = w.tools.querySelector('input'), at = <T extends HTMLElement>(s: string) => w.body.querySelector<T>(s)!, box = at('.rt'), t = at<HTMLTableElement>('table'), head = at('thead'), tb = at('tbody'), none = at('.lw-0'), total = (l => l.n - (l.in ?? 0))(v.lay('', true)); let l: Lay, rh = 0, own = 0, from = 0, to = 0, laid = 0;
  /** a row takes the widths of the heads: what was measured is kept, so nothing moves while the list scrolls */
  const dress = (r: Element) => { const s = tb.querySelector<HTMLTableRowElement>('.sz')!; [...(r as HTMLTableRowElement).cells].forEach((c, i) => { c.style.cssText = s.cells[i].style.cssText; c.hidden = s.cells[i].hidden; if (rh) c.style.height = rh + 'px' }) };
  const make = (a: number, b: number): HTMLTableRowElement[] => { const e = document.createElement('tbody'); let h = ''; for (let k = a; k < b; k++) h += l.line(k); e.innerHTML = h; return [...e.rows] };
  /** the rows in view and a few more; those that stay keep their elements, and with them the focus */
  function rows(anew = false): void {
    const h = rh || own || 42, n = l.n, a = Math.max(0, Math.min(n, Math.floor(box.scrollTop / h) - MORE)), b = Math.min(n, Math.ceil((box.scrollTop + Math.min(box.clientHeight, w.body.clientHeight) /* while it is being fitted the list has no height of its own */) / h) + MORE); if (!anew && a === from && b === to && h === laid /* the room of the rows that are not drawn follows their height (ERRORS M1554) */) return; laid = h;
    const up = tb.querySelector<HTMLElement>('.gu')!, down = tb.querySelector<HTMLElement>('.gd')!, had = tb.contains(document.activeElement); let kept = [...tb.querySelectorAll<HTMLElement>('tr[data-k]')];
    if (anew || b <= from || a >= to) { kept.forEach(r => r.remove()); kept = []; from = to = a }
    const put = (x: number, y: number, before: Element) => { for (const [i, r] of make(x, y).entries()) { r.dataset.k = String(x + i); dress(r); before.before(r) } };
    for (const r of kept) if (+r.dataset.k! < a || +r.dataset.k! >= b) r.remove();
    if (a < from) put(a, from, tb.querySelector('tr[data-k]') ?? down); if (b > to) put(Math.max(to, a), b, down);
    from = a; to = b; up.style.height = a * h + 'px'; down.style.height = (n - b) * h + 'px'; up.hidden = !a; down.hidden = b >= n; if (had && !tb.contains(document.activeElement)) box.focus({ preventScroll: true });
  }
  /** whole rows in the room the window gives them (UI_TABLES_LAYOUT.md T2) */
  const fit = () => fitList(box, { rows: 'tr[data-t]', total: l.n + (l.first ? 1 : 0), setRow: h => { rh = h ?? 0; tb.querySelectorAll('tr[data-t]').forEach(dress); if (!h) own = tb.querySelector('tr[data-k]')?.getBoundingClientRect().height ?? 42; rows() } });
  function found(): void {
    const n = l.n, s = q?.value.trim(); at('[role=status]').textContent = `${s ? `${int(n)} of ${int(total)}` : int(total)} ${v.of[total === 1 ? 0 : 1]}`; none.hidden = n > 0; none.textContent = `No stock of this list has “${s}” in its code or name.`;
    at('.lw-s').innerHTML = l.note ? `<span class="sn0">${l.note}</span><button type="button" class="btn ghost sm" data-a="unsort">Clear sort</button>` : '';
  }
  /** everything, measured again: when it opens, on another size, on another order */
  function draw(): void {
    const big = wide(); l = v.lay(q?.value.trim().toLowerCase() ?? '', big); at('.lw-c').innerHTML = v.chips(big); head.innerHTML = l.head; t.style.tableLayout = ''; rh = 0;
    tb.innerHTML = `<tr class="gu" aria-hidden="true" hidden><td></td></tr>${l.first}<tr class="gd" aria-hidden="true" hidden><td></td></tr>${l.size()}`; from = to = 0;
    for (const [i, r] of make(0, Math.min(l.n, 20)).entries()) { r.dataset.k = String(i); tb.querySelector('.gd')!.before(r); to = i + 1 }
    even(w.body, big, big ? 24 : 16); const ths = [...head.querySelectorAll('th')], ws = ths.map(c => c.getBoundingClientRect().width); ths.forEach((c, i) => { c.style.width = ws[i] + 'px' }); t.style.tableLayout = 'fixed'; found(); fit(); rows();
  }
  q?.addEventListener('input', () => { l = v.lay(q.value.trim().toLowerCase(), wide()); box.scrollTop = 0; rows(true); found(); fit() });
  box.addEventListener('scroll', () => rows(), { passive: true });
  draw();
  return { wide, order: k => { const at = k[0] === '+' /* a row opened or closed: the list stays where it is */; if (!at) box.scrollTop = 0; draw(); (at ? tb.querySelector<HTMLElement>(`[data-t="${CSS.escape(k)}"]`) : k ? head.querySelector<HTMLElement>(`[data-s="${CSS.escape(k)}"]`) : head.querySelector<HTMLElement>('.hs'))?.focus({ preventScroll: true }) } };
}
/** the title of the window: how many, of what */
export const titleOf = (n: number, of: [string, string]) => `${int(n)} ${of[n === 1 ? 0 : 1]}`;
