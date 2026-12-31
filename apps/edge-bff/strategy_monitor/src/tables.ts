/* The tables of the Trades tab: sortable heads, evened columns, a row chosen by a click, Enter or the arrows (UI_TABLES_LAYOUT; Pattern Scan's). */
import { evenTable, type Side } from '../../shared/table-fit.ts';
import { cmpValue, orderRows, sortClick, sortMark, sortNote, type SortKey } from '../../shared/table-sort.ts';

export const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
export interface Col<T> { k: string; h: string; side: Side; /** a word, not a figure: A to Z first */ text?: boolean; cell: (r: T, gone: ReadonlySet<string>) => string; v: (r: T) => unknown }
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
/** how many of its `drops` a table let go the last time it was drawn, in a box this wide with so many rows: it begins there, and tries the whole again when either changed */
const fits = new WeakMap<HTMLElement, { W: number; n: number; k: number }>();
/** draws the table and answers the note on its order ('' when it is the default). `drops`: the columns that give way, the first of them first, until the table stands whole in its box whatever its figures are; a cell is told which are
    `gone` and may say it itself. A name in it that is no column is a part of a cell */
export function table<T extends { id: string | number }>(el: HTMLElement, all: Col<T>[], list: readonly T[], on: string, sort: { get: () => SortKey[]; set: (k: SortKey[]) => void }, pick: ((id: string) => void) | null, drops: readonly string[] = []): string {
  const W = el.clientWidth, had = fits.get(el), from = had && had.W === W && had.n === list.length ? had.k : 0; let note = '', k = from;
  for (; k <= drops.length; k++) { note = drawn(el, all, new Set(drops.slice(0, k)), list, on, sort, pick, W); if (el.querySelector('table')!.offsetWidth <= W + .5) break }
  fits.set(el, { W, n: list.length, k: Math.min(k, drops.length) }); return note;
}
function drawn<T extends { id: string | number }>(el: HTMLElement, all: Col<T>[], gone: ReadonlySet<string>, list: readonly T[], on: string, sort: { get: () => SortKey[]; set: (k: SortKey[]) => void }, pick: ((id: string) => void) | null, W: number): string {
  const cols = all.filter(c => !gone.has(c.k)), keys = sort.get().filter(k => cols.some(c => c.k === k.k)), L = sorted(list, keys, (r, k) => cols.find(c => c.k === k)!.v(r));
  el.innerHTML = `<table><thead><tr>${cols.map(c => `<th class="${c.side}${keys.some(k => k.k === c.k) ? ' on' : ''}" data-k="${c.k}" tabindex="0"><span class="thb">${c.h}</span><span class="ar arr">${sortMark(keys, c.k)}</span></th>`).join('')}</tr></thead><tbody>${L.map(r => `<tr data-id="${r.id}" ${pick ? `tabindex="0" aria-selected="${String(r.id) === on}"` : ''} class="${String(r.id) === on ? 'on' : ''}">${cols.map(c => `<td class="${c.side}">${c.cell(r, gone)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  evenTable(el.querySelector('table')!, W, { sides: cols.map(c => c.side), lead: 16, tail: 22, headMin: 14, solid: 'svg,.slg,.trk,.pill,.sd,.dirc' });
  wireHeads(el, k => !!cols.find(c => c.k === k)?.text, sort.get, sort.set); if (pick) wireRows(el, pick);
  return sortNote(keys, k => cols.find(c => c.k === k)!.h);
}
