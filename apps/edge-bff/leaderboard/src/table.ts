/* EXEC-LEADERBOARD: the page's tables (the cards' sp-net, sp-cons, the non-regular rows, the per-stock premiums, and every
   expand window's table): the design system's .tbl (36 px rows, sticky header, right-aligned tabular numbers, selected
   row tr.on), a multi-column sort by the header (click, Enter or Space: first descending for numbers, ascending for text,
   again reverses, a third time removes; up to three keys, LB-I56), a search, and the rows windowed (PAGE_PERFORMANCE rule
   4: the rows in view and a margin are drawn, the scroll height and the column widths kept; a selection or a sort never
   replaces the table element, rule 3). */
import { esc } from './fmt.ts';
import { matches, multiSort, sortClick, vRange, type SortKey } from './model.ts';
import { S } from './state.ts';
import { W } from './words.ts';

export interface Col<R> { k: string; label: string; l?: boolean; text?: boolean; tip?: string; w: number; get(r: R): number | string | null | undefined; html(r: R): string }
export interface TableSpec<R> {
  id: string; cols: Col<R>[]; rows: R[];
  /** the stock of a row (selection and search) and its name */
  key(r: R): string; name?(r: R): string;
  rowH: number; empty: string;
  /** the sort when none is chosen (the table's own order) */
  base?: SortKey[];
  /** the table's own selection (a window's own pick) or the page's */
  sel?: () => string | null; pick?: (t: string) => void;
}
export interface TableView { update(rows?: unknown[]): void; select(): void; el: HTMLElement }
const TABLES = new Map<HTMLElement, TableView>();
/** the selection moved: every drawn table marks its row (the table itself stays) */
export const tablesSelect = () => { for (const [el, v] of [...TABLES]) { if (!el.isConnected) TABLES.delete(el); else v.select() } };

export function drawTable<R>(host: HTMLElement, o: TableSpec<R>, onPick: (t: string) => void): TableView {
  const width = o.cols.reduce((s, c) => s + c.w, 0);
  host.innerHTML = `<div class="tnote" hidden></div><div class="tw" tabindex="-1"><table class="tbl lbt" style="min-width:${width}px"><colgroup>${o.cols.map(c => `<col style="width:${c.w}px">`).join('')}</colgroup><thead><tr>${o.cols.map(c =>
    `<th class="sort${c.l ? ' l' : ''}" data-k="${c.k}" tabindex="0" role="columnheader" aria-sort="none"${c.tip ? ` title="${esc(c.tip)}"` : ''}>${esc(c.label)}<span class="ar"></span></th>`).join('')}</tr></thead><tbody></tbody></table><div class="tempty" hidden></div></div>`;
  const tw = host.querySelector('.tw') as HTMLElement, tb = host.querySelector('tbody') as HTMLElement, note = host.querySelector('.tnote') as HTMLElement, empty = host.querySelector('.tempty') as HTMLElement;
  let rows = o.rows, shown: R[] = [], drawn: [number, number] = [0, 0];
  const keys = () => S.sorts.get(o.id) ?? [];
  const selT = () => (o.sel ? o.sel() : S.sel);
  const get = (r: R, k: string) => o.cols.find(c => c.k === k)?.get(r);
  function order() {
    const q = S.q.get(o.id) ?? '';
    const f = q ? rows.filter(r => matches(q, o.key(r), o.name?.(r))) : rows;
    const ks = keys(); shown = ks.length ? multiSort(f, ks, get) : o.base ? multiSort(f, o.base, get) : f;
    empty.hidden = shown.length > 0; empty.textContent = q ? W.noMatch(q) : o.empty;
    // the header's marks and the note of a sort by two keys or more (LB-I56, D-18: the note names the current query)
    host.querySelectorAll('th').forEach(th => {
      const i = ks.findIndex(x => x.k === th.dataset.k), on = i >= 0;
      th.classList.toggle('on', on); th.setAttribute('aria-sort', on ? (ks[i].dir > 0 ? 'ascending' : 'descending') : 'none');
      (th.querySelector('.ar') as HTMLElement).textContent = on ? (ks[i].dir > 0 ? ' ▲' : ' ▼') + (ks.length > 1 ? String(i + 1) : '') : '';
    });
    note.hidden = ks.length < 2;
    if (ks.length > 1) note.innerHTML = `${esc(W.sortedBy(ks.map(x => `${o.cols.find(c => c.k === x.k)?.label ?? x.k} ${x.dir > 0 ? '↑' : '↓'}`).join(', then ')))} · <button type="button" class="lnk" data-clr>${esc(W.clearSort)}</button>`;
  }
  function paint(force = false) {
    const [a, b] = vRange(tw.scrollTop, tw.clientHeight || 600, o.rowH, shown.length);
    if (!force && a >= drawn[0] && b <= drawn[1] && drawn[1] > drawn[0]) return;
    const A = Math.max(0, a - 10), B = Math.min(shown.length, b + 10), sel = selT();
    drawn = [A, B];
    tb.innerHTML = `<tr class="sp" style="height:${A * o.rowH}px" aria-hidden="true"></tr>${shown.slice(A, B).map(r => { const t = o.key(r); return `<tr data-t="${esc(t)}" tabindex="0" style="height:${o.rowH}px"${t === sel ? ' class="on" aria-selected="true"' : ''}>${o.cols.map(c => c.html(r)).join('')}</tr>` }).join('')}<tr class="sp" style="height:${(shown.length - B) * o.rowH}px" aria-hidden="true"></tr>`;
  }
  const view: TableView = {
    el: host,
    update(next) { if (next) rows = next as R[]; order(); drawn = [0, 0]; paint(true) },
    select() { const t = selT(); tb.querySelectorAll('tr[data-t]').forEach(tr => { const on = (tr as HTMLElement).dataset.t === t; tr.classList.toggle('on', on); if (on) tr.setAttribute('aria-selected', 'true'); else tr.removeAttribute('aria-selected') }) },
  };
  tw.addEventListener('scroll', () => paint(), { passive: true });
  const sortBy = (th: HTMLElement) => { const c = o.cols.find(x => x.k === th.dataset.k); if (!c) return; S.sorts.set(o.id, sortClick(keys(), c.k, !!c.text)); order(); drawn = [0, 0]; paint(true) };
  host.addEventListener('click', e => {
    const t = e.target as HTMLElement;
    if (t.closest('[data-clr]')) { S.sorts.delete(o.id); order(); paint(true); return }
    const th = t.closest('th[data-k]') as HTMLElement | null; if (th) { sortBy(th); return }
    const tr = t.closest('tr[data-t]') as HTMLElement | null; if (tr) (o.pick ?? onPick)(tr.dataset.t as string);
  });
  host.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const t = e.target as HTMLElement, th = t.closest('th[data-k]') as HTMLElement | null;
    if (th) { e.preventDefault(); sortBy(th); (host.querySelector(`th[data-k="${th.dataset.k}"]`) as HTMLElement)?.focus(); return }
    const tr = t.closest('tr[data-t]') as HTMLElement | null;
    if (tr) { e.preventDefault(); const k = tr.dataset.t as string; (o.pick ?? onPick)(k); (tb.querySelector(`tr[data-t="${CSS.escape(k)}"]`) as HTMLElement)?.focus() }
  });
  order(); paint(true);
  TABLES.set(host, view);
  return view;
}
