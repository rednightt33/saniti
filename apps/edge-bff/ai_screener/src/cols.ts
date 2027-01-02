/* The Columns menu under an answer (UD1033, the user 2026-12-29: "Bangun dengan menu A"): the Screener's own menu, one list in groups under a search of every indicator with a figure. No model is asked: a tick asks the same screen again with that
   column beside it. A column the table shows by itself is ticked and can be taken away. */
import { rankSearch, searchCache } from '../../shared/indicator-search.ts';
import type { ColTold, Figure, Own } from '../../shared/screen-columns.ts';
import type { Adds, Col } from './api.ts';
import { esc, svg } from './view.ts';

type Pick = { own: Own } | Figure;
export interface ColMenu { groups: { g: string; xs: { t: string; w?: string; c: Pick }[] }[]; more: { n: string; s: string; y: string[]; sub: string; c: Pick }[]; /** what the "+" beside the chips offers (add.ts) */ adds?: Adds }
/** the most columns there are ticks for, as the service takes them (screen.ts MAX_FIGURES) */
export const MOST = 12;
const keyOf = (c: Pick | Col): string => 'own' in c ? c.own : JSON.stringify([c.i, c.f, c.p, c.br || '', c.tf ?? 'daily', c.sh ?? 0, c.dates ?? null]);
/** the columns with one turned on or off. `by`: those the table shows by itself */
export function turned(cols: readonly Col[], c: Pick | Col, on: boolean, by: ReadonlySet<string>): Col[] {
  const k = keyOf(c), rest = cols.filter(x => keyOf(x) !== k); return on ? 'own' in c && by.has(k) ? rest : [...rest, 'own' in c ? { own: c.own } : c as Col] : 'own' in c && by.has(k) ? [...rest, { own: c.own, off: 1 }] : rest;
}
/** what is ticked: the table's own that were not taken away, and those added */
export const ticked = (cols: readonly Col[], by: ReadonlySet<string>): Set<string> => { const off = new Set(cols.filter(c => 'off' in c && c.off).map(keyOf)); return new Set([...[...by].filter(k => !off.has(k)), ...cols.map(keyOf).filter(k => !off.has(k))]) };
interface Of { menu: () => Promise<ColMenu>; /** the button it belongs to, wherever that stands after the answer is drawn again */ at: () => HTMLElement | null; /** the columns now, with the names of those the menu has not */ cols: () => { cols: readonly Col[]; told: readonly ColTold[]; by: ReadonlySet<string> }; put: (cols: Col[]) => Promise<void> }
let shut: (() => void) | null = null;
export function openCols(o: Of): void {
  if (shut) return shut(); let menu: ColMenu | null = null, q = '', gone = false; const d = document.createElement('div'); d.className = 'cp0'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Columns'); d.innerHTML = '<div class="cp-l"><p>Loading…</p></div>'; document.body.append(d);
  const words = searchCache((x: ColMenu['more'][number]) => ({ name: x.n, short: x.s, id: x.n, outputs: [], synonyms: x.y, groups: [x.sub], text: [] })), row = (c: Pick | Col, t: string, w: string, on: boolean, full: boolean, more = '') => `<label${w ? ` title="${esc(w)}"` : ''}><input type="checkbox" data-k="${esc(keyOf(c))}"${on ? ' checked' : full ? ' disabled' : ''}><span>${esc(t)}</span>${more ? `<i>${esc(more)}</i>` : ''}</label>`;
  const all = new Map<string, Pick | Col>(), place = () => { const b = o.at()?.getBoundingClientRect(); if (!b) return; const l = d.querySelector<HTMLElement>('.cp-l')!; l.style.height = ''; d.style.maxHeight = '' /* its whole height is measured, not the one it was given while it loaded */; const up = b.top - 12, down = innerHeight - b.bottom - 12, h = Math.min(d.scrollHeight, 560), above = down < h && up > down; d.style.maxHeight = `${Math.max(180, Math.min(560, above ? up : down))}px`;
    // the list ends on a whole row
    if (l.scrollHeight > l.clientHeight + 1) { const top = l.getBoundingClientRect().top - l.scrollTop, ends = [...l.querySelectorAll('label')].map(x => x.getBoundingClientRect().bottom - top).filter(y => y <= l.clientHeight); if (ends.length) l.style.height = `${Math.max(...ends)}px` }
    d.style.left = `${Math.max(8, Math.min(b.right - d.offsetWidth, innerWidth - d.offsetWidth - 8))}px`; d.style.top = `${above ? Math.max(8, b.top - d.offsetHeight - 6) : b.bottom + 6}px` };
  const draw = () => { if (!menu) return; const { cols, told, by } = o.cols(), on = ticked(cols, by), full = on.size >= MOST, l0 = d.querySelector('.cp-l'), y = l0?.scrollTop ?? 0, f = document.activeElement as HTMLElement | null, fk = d.contains(f) ? f!.dataset.k : undefined, inQ = f?.id === 'cpq'; all.clear(); const keep = <T extends Pick | Col>(c: T) => { all.set(keyOf(c), c); return c };
    const known = new Set(menu.groups.flatMap(g => g.xs.map(x => keyOf(x.c)))), own = cols.filter(c => !('own' in c) && !known.has(keyOf(c)));
    const list = q.trim() ? rankSearch(menu.more, q, words).slice(0, 20).map(x => row(keep(x.c), x.n, '', on.has(keyOf(x.c)), full, x.sub)).join('') || '<p>No indicator matches the search.</p>'
      : `${own.length ? `<h4>Also added</h4>${own.map(c => row(keep(c), told.find(t => t.id === c.id)?.text ?? '', '', true, full)).join('')}` : ''}${menu.groups.map(g => `<h4>${esc(g.g)}</h4>${g.xs.map(x => row(keep(x.c), x.t, x.w ?? '', on.has(keyOf(x.c)), full)).join('')}`).join('')}`;
    d.innerHTML = `<div class="cp-q">${svg('M7 11.5a4.5 4.5 0 100-9 4.5 4.5 0 000 9M10.4 10.4L14 14')}<input type="text" id="cpq" autocomplete="off" spellcheck="false" placeholder="Search ${menu.more.length} indicators" aria-label="Search indicators" value="${esc(q)}"></div><div class="cp-l">${list}</div><div class="cp-f"><span>${on.size} of ${MOST} columns</span><button type="button" class="btn ghost sm"${cols.length ? '' : ' disabled'}>Usual columns</button></div>`;
    place(); d.querySelector('.cp-l')!.scrollTop = y; const back = inQ ? d.querySelector<HTMLInputElement>('#cpq') : fk ? [...d.querySelectorAll<HTMLElement>('[data-k]')].find(x => x.dataset.k === fk) : null; back?.focus({ preventScroll: true }); if (inQ) (back as HTMLInputElement).setSelectionRange(q.length, q.length) };
  const put = (cols: Col[]) => { void o.put(cols).then(() => { if (!gone) draw() }) };
  d.addEventListener('input', e => { const t = e.target as HTMLInputElement; if (t.id === 'cpq') { q = t.value; draw() } }); d.addEventListener('change', e => { const t = e.target as HTMLInputElement, c = all.get(t.dataset.k ?? ''); if (!c) return; const { cols, by } = o.cols(); if (q.trim() && t.checked) { q = ''; d.querySelector<HTMLInputElement>('#cpq')?.focus() } put(turned(cols, c, t.checked, by)) }); d.addEventListener('click', e => { if ((e.target as Element).closest('.cp-f button')) put([]) });
  const out = (e: Event) => { const t = e.target as Element; if (!d.contains(t) && !t.closest('[data-a="cols"]')) shut?.() }, esc1 = (e: KeyboardEvent) => { if (e.key !== 'Escape') return; e.stopPropagation(); shut?.(); o.at()?.focus({ preventScroll: true }) }, moved = (e: Event) => { if (!d.contains(e.target as Node)) place() };
  document.addEventListener('pointerdown', out, true); document.addEventListener('keydown', esc1, true); addEventListener('resize', place); document.addEventListener('scroll', moved, true); o.at()?.setAttribute('aria-expanded', 'true');
  shut = () => { shut = null; gone = true; d.remove(); document.removeEventListener('pointerdown', out, true); document.removeEventListener('keydown', esc1, true); removeEventListener('resize', place); document.removeEventListener('scroll', moved, true); o.at()?.setAttribute('aria-expanded', 'false') }; place();
  o.menu().then(m => { if (gone) return; menu = m; draw(); if (!matchMedia('(pointer:coarse)').matches) d.querySelector<HTMLInputElement>('#cpq')!.focus({ preventScroll: true }) /* a phone's keyboard would cover the list */ }, () => { if (!gone) d.querySelector('.cp-l')!.innerHTML = '<p>The columns could not be loaded. Close this and try again.</p>' });
}
