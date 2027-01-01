/* The answer of the calculator (EXEC UD1087 stage 1; the mockup the user took on 2026-12-30): its sentence, the parts of the question as buttons, and the table with the row that holds the answer marked. A part pressed opens what may stand in its place;
   the choice asks the same again with that part alone changed, and no model. A file beside the page's one script (cards-load.ts). The figures and the words are the service's (measure-words.ts); nothing is worked out here. */
import type { Reply } from './api.ts';
import { arrow, opener, turn, under } from './inside.ts';
import { tableM, type Pack, type TableM } from './measure-words.ts';
import { esc, face, svg } from './view.ts';
/** what the page tells of single days: a condition only the table keeps, for its newest 21 (the calculator tells the others), and what a thing means; here, for few answers are of it */
export { allDays, daysSentence, daysTable } from './view.ts';

export type Measured = Extract<Reply, { kind: 'measure' }>; export type Part = Measured['parts'][number]; export type Choice = Part['menu'][number];
/** rows seen before "Show all" */
export const SEEN = 5;
const DOWN = '<svg class="cv" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3.5 5L6 7.5 8.5 5"/></svg>', TICK = svg('M3.5 8.5l3 3 6-7');
export interface Look { logo: (t: string) => string | null; /** every row of its table is shown */ all?: boolean; /** the number a row carries on the chart above, by its key */ pins?: ReadonlyMap<string, number> }
/** the parts of the question, each with what stands behind it */
export const parts = (r: Pick<Measured, 'parts'>, logo: Look['logo']): string => `<div class="un"><span>Understood as</span>${r.parts.map((p, k) => { const t = p.b ? `<b>${esc(p.text)}</b>` : p.k === 'against' && p.t ? `against ${face(p.t, logo(p.t))}${esc(p.t)}` : `${p.t ? face(p.t, logo(p.t)) : ''}${esc(p.text)}`; return p.menu.length ? `<button type="button" class="uc prt" data-ms="part" data-k="${k}" aria-haspopup="menu" aria-expanded="false">${t}${DOWN}</button>` : `<span class="uc prt">${t}</span>` }).join('')}</div>`;
/** its table: one line a row, equal gaps, the answer's row marked */
export function table(m: TableM, o: Look, most = SEEN, /** the answer it is of, whose rows open */ r?: { pack: Pack }): string {
  const cv = r ? arrow(m) : '', xs = o.all ? m.rows : m.rows.slice(0, most); return `<div class="ms0"><div class="ms-w${o.all && m.rows.length > 12 ? ' tall' : ''}"><table class="ms"><thead><tr>${m.heads.map(h => `<th>${o.logo(h) || /^[A-Z]{4}$/.test(h) ? `<span class="ms-s">${face(h, o.logo(h))}<b>${esc(h)}</b></span>` : esc(h)}</th>`).join('')}</tr></thead><tbody>${xs.map(y => `<tr${y.hi ? ' class="hi"' : ''} data-key="${esc(y.key)}"${r ? opener(r, y.open) : ''}>${y.cells.map((c, k) => `<td${c.tone ? ` class="${c.tone}"` : ''}>${k ? '' : cv}${!k && o.pins ? `<i class="kp${o.pins.has(y.key) ? '' : ' no'}">${o.pins.get(y.key) ?? 0}</i>` : ''}${!k && y.t ? `<span class="ms-s">${face(y.t, o.logo(y.t))}<b>${esc(c.t)}</b></span>` : c.bar === undefined ? esc(c.t) : `<span class="ms-b"><u><i style="width:${Math.max(1.5, Math.round(1000 * c.bar) / 10)}%"></i></u>${esc(c.t)}</span>`}</td>`).join('')}</tr>${r ? under(r, m, r.pack, y.open) : ''}`).join('')}</tbody></table></div>${m.rows.length > most ? `<div class="ms-f"><button type="button" class="btn sm" data-ms="rows" aria-expanded="${!!o.all}">${o.all ? 'Show less' : `Show all ${m.all}`}</button></div>` : ''}</div>`;
}
/** what stands under the sentence */
export function html(r: Measured, o0: Look): string { const D = r.beside, o = D?.marks && (D.marks.length > 1 || D.remarks) && !r.pack.moved ? { ...o0, pins: new Map(D.marks.map(q => [q.key, q.n])) } : o0, m = tableM(r.pack, r.names ?? [], o.all ? Infinity : SEEN), notes = [m?.note, ...r.notes].filter(Boolean); return `${parts(r, o.logo)}${m ? table(m, o, SEEN, r) : ''}${notes.length ? `<div class="dt0">${notes.map(t => esc(t)).join(' ')}</div>` : ''}` }
/** the columns stand apart by equal gaps, and the table fills its box: in a narrow one the bars give way first; one still too wide moves sideways */
export function spread(e: ParentNode): void {
  for (const t of e.querySelectorAll<HTMLTableElement>('table.ms')) {
    const box = t.parentElement!.clientWidth, n = t.rows[0]?.cells.length ?? 0, R = [...t.rows].filter(r => r.cells.length === n); if (!box || n < 2) continue; const wide = (c: HTMLElement) => { const r = document.createRange(); r.selectNodeContents(c); return r.getBoundingClientRect().width }, gapOf = () => (box - 24 - Array.from({ length: n }, (_, k) => Math.ceil(Math.max(...R.map(r => wide(r.cells[k]))))).reduce((p, q) => p + q, 0)) / (n - 1);
    t.style.removeProperty('--b'); let gap = gapOf(); if (gap < 16 && t.querySelector('.ms-b')) { t.style.setProperty('--b', `${Math.max(28, 64 - Math.ceil((16 - gap) * (n - 1)))}px`); gap = gapOf() } for (const r of R) [...r.cells].forEach((c, k) => { c.style.paddingLeft = `${k ? Math.max(10, gap) : 12}px`; c.style.paddingRight = k === n - 1 ? '12px' : '0' });
  }
}

let shut: ((back?: boolean) => void) | null = null;
/** what may stand in a part's place; the one chosen is given to `put` */
export function menu(at: HTMLElement, p: Part, logo: Look['logo'], put: (c: Choice) => void): void {
  const was = shut && at.getAttribute('aria-expanded') === 'true'; shut?.(); if (was) return; const d = document.createElement('div'); d.className = 'ms-m'; d.setAttribute('role', 'menu'); d.innerHTML = `${p.menu.map((c, k) => `<button type="button" role="menuitemradio" aria-checked="${!!c.on}" data-k="${k}"><span>${c.t ? face(c.t, logo(c.t)) : ''}${esc(c.text)}</span>${c.on ? TICK : ''}</button>`).join('')}<small>Updates instantly. No AI, no cost.</small>`; document.body.append(d); at.setAttribute('aria-expanded', 'true'); at.classList.add('op');
  const place = () => { const b = at.getBoundingClientRect(), h = d.offsetHeight, up = b.bottom + h + 12 > innerHeight && b.top > h + 12; d.style.left = `${Math.max(8, Math.min(b.left, innerWidth - d.offsetWidth - 8))}px`; d.style.top = `${up ? b.top - h - 4 : Math.min(b.bottom + 4, Math.max(8, innerHeight - h - 8))}px` }, xs = [...d.querySelectorAll('button')], out = (e: Event) => { if (!d.contains(e.target as Node) && !at.contains(e.target as Node)) shut?.() };
  const key = (e: KeyboardEvent) => { const k = xs.indexOf(document.activeElement as HTMLButtonElement); if (e.key === 'Escape') { e.stopPropagation(); shut?.(true) } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); xs[(k + (e.key === 'ArrowDown' ? 1 : xs.length - 1)) % xs.length].focus() } else if (e.key === 'Tab') shut?.() }, gone = () => shut?.();
  d.addEventListener('click', e => { const b = (e.target as Element).closest<HTMLElement>('[data-k]'); if (!b) return; const c = p.menu[Number(b.dataset.k)]; shut?.(true); if (!c.on) put(c) }); document.addEventListener('pointerdown', out, true); document.addEventListener('keydown', key, true); addEventListener('resize', gone); document.addEventListener('scroll', gone, true);
  shut = back => { shut = null; d.remove(); at.setAttribute('aria-expanded', 'false'); at.classList.remove('op'); document.removeEventListener('pointerdown', out, true); document.removeEventListener('keydown', key, true); removeEventListener('resize', gone); document.removeEventListener('scroll', gone, true); if (back) at.focus({ preventScroll: true }) }; place(); (xs.find(b => b.getAttribute('aria-checked') === 'true') ?? xs[0])?.focus({ preventScroll: true });
}
/** the request with one part changed */
export const changedTo = (r: Pick<Measured, 'ask' | 'measure'>, c: Choice): Pick<Measured, 'ask' | 'measure'> => ({ ask: { ...r.ask, ...(c.c ? { conds: c.c } : {}) }, measure: { ...r.measure, ...c.m } as Measured['measure'] });
/** a press on an answer: a part, or every row */
export function press(e: Event, box: HTMLElement, r: Measured, logo: Look['logo'], o: { put: (x: ReturnType<typeof changedTo>, k: number) => void; get: (x: any) => Promise<unknown>; draw: () => void; rows: () => void }): boolean {
  const b = (e.target as Element).closest<HTMLElement>('[data-ms]'); if (!b || !box.contains(b)) return false; if (b.dataset.ms === 'rows') o.rows(); else if (b.dataset.ms === 'open') { if (getSelection()?.toString().trim()) return true /* its text was chosen, for a question */; const k = b.dataset.o!, at = () => box.querySelector<HTMLElement>(`[data-o="${k}"]`), had = b.contains(document.activeElement); void turn(r, k, o.get, () => { const y = box.querySelector('.ms-w')?.scrollTop ?? 0, mine = had || !!at()?.contains(document.activeElement); o.draw(); const w = box.querySelector('.ms-w'); if (w) w.scrollTop = y; if (mine) at()?.focus({ preventScroll: true }) }) } else { const k = Number(b.dataset.k); menu(b, r.parts[k], logo, c => o.put(changedTo(r, c), k)) } return true;
}
/* a row in focus opens with the keyboard as with the pointer */
if (typeof document !== 'undefined') document.addEventListener('keydown', e => { const t = e.target as HTMLElement; if ((e.key === 'Enter' || e.key === ' ') && t.matches?.('tr[data-ms="open"]')) { e.preventDefault(); t.click() } });
