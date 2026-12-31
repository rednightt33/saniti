/* The tables of the Trades tab: sortable heads, evened columns, a row chosen by a click, Enter or the arrows (UI_TABLES_LAYOUT; Pattern Scan's). */
import { evenTable, type Side } from '../../shared/table-fit.ts';
import { cmpValue, orderRows, sortClick, sortMark, sortNote, type SortKey } from '../../shared/table-sort.ts';

export const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
export interface Col<T> { k: string; h: string; side: Side; /** a word, not a figure: A to Z first */ text?: boolean; cell: (r: T) => string; v: (r: T) => unknown; /** left out under this width, and where the figures are longer than the room: the widest first */ hide?: number }
/** missing values last, whichever way the column is sorted */
export function sorted<T>(list: readonly T[], keys: readonly SortKey[], value: (r: T, k: string) => unknown, tie?: (a: T, b: T) => number): T[] {
  return orderRows(list, keys, (a, b, key) => { const p = value(a, key.k), q = value(b, key.k); return p == null || q == null ? (p == null ? 1 : 0) - (q == null ? 1 : 0) : cmpValue({ [key.k]: p }, { [key.k]: q }, key) }, tie);
}
export function wireHeads(el: HTMLElement, text: (k: string) => boolean, keys: () => SortKey[], set: (k: SortKey[]) => void) {
  el.querySelectorAll<HTMLElement>('th[data-k]').forEach(th => { const go = () => { const k = th.dataset.k!; set(sortClick(keys(), k, text(k))); el.querySelector<HTMLElement>(`th[data-k="${k}"]`)?.focus({ preventScroll: true }) }; th.onclick = go; th.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go() } } });
}
export function wireRows(el: HTMLElement, pick: (id: string) => void) {
  el.querySelectorAll<HTMLElement>('tbody tr[data-id]').forEach(tr => { const go = () => { if (!tr.classList.contains('on')) pick(tr.dataset.id!) }; tr.onclick = go; tr.onfocus = () => { if (document.documentElement.dataset.modality === 'keyboard') go() } });
}
export const markRow = (el: HTMLElement, id: string) => el.querySelectorAll<HTMLElement>('tbody tr[data-id]').forEach(t => { const on = t.dataset.id === id; t.classList.toggle('on', on); t.setAttribute('aria-selected', String(on)) });
/** draws the table and answers the note on its order ('' when it is the default) */
export function table<T extends { id: string | number }>(el: HTMLElement, all: Col<T>[], list: readonly T[], on: string, sort: { get: () => SortKey[]; set: (k: SortKey[]) => void }, pick: ((id: string) => void) | null, /** what the table's own cells need before its columns are measured */ fit?: (el: HTMLElement) => void, given = Infinity): string {
  const W = el.clientWidth, cols = all.filter(c => !c.hide || W >= c.hide && c.hide < given), keys = sort.get().filter(k => cols.some(c => c.k === k.k)), L = sorted(list, keys, (r, k) => cols.find(c => c.k === k)!.v(r));
  el.innerHTML = `<table><thead><tr>${cols.map(c => `<th class="${c.side}${keys.some(k => k.k === c.k) ? ' on' : ''}" data-k="${c.k}" tabindex="0"><span class="thb">${c.h}</span><span class="ar arr">${sortMark(keys, c.k)}</span></th>`).join('')}</tr></thead><tbody>${L.map(r => `<tr data-id="${r.id}" ${pick ? `tabindex="0" aria-selected="${String(r.id) === on}"` : ''} class="${String(r.id) === on ? 'on' : ''}">${cols.map(c => `<td class="${c.side}">${c.cell(r)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  fit?.(el); const t = el.querySelector('table')!, next = Math.max(0, ...cols.map(c => c.hide ?? 0)); el.classList.toggle('nodir', all.some(c => c.k === 'dir') && !cols.some(c => c.k === 'dir'));
  evenTable(t, W, { sides: cols.map(c => c.side), lead: 16, tail: 22, headMin: 14, solid: 'svg,.slg,.trk,.pill,.sd,.dirc' });
  if (t.offsetWidth > W + 1 && next) return table(el, all, list, on, sort, pick, fit, next);        // a price of eleven digits takes the room of a column
  wireHeads(el, k => !!cols.find(c => c.k === k)?.text, sort.get, sort.set); if (pick) wireRows(el, pick);
  return sortNote(keys, k => cols.find(c => c.k === k)!.h);
}
